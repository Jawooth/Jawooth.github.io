/**
 * 友链申请后端（Cloudflare Worker）
 * ------------------------------------------------------------------
 * 背景：本站是纯静态站（GitHub Pages），友链申请原先只能 mailto。
 * 这个 Worker 给站点加一个真正的 POST 端点，把申请写进 KV，站主审核后
 * 再手工写进 source/_data/friends.yml（友链不能自动上线，必须人工审核）。
 *
 * 部署形态（2026-12-21 定稿）：
 *   和 Twikoo 后端共用同一个自定义域名 comment.jawooth.de5.net，
 *   但用**更具体的路由**挂到本 Worker：
 *     comment.jawooth.de5.net/friend-apply/*  →  本 Worker
 *     comment.jawooth.de5.net/*              →  Twikoo Worker（原样不动）
 *   Cloudflare 的路由规则是「最具体者优先」，所以两者不会互相抢请求。
 *
 * 端点：
 *   OPTIONS /friend-apply          预检（CORS）
 *   POST    /friend-apply          提交申请
 *   GET     /friend-apply/health   健康检查（无需鉴权）
 *   GET     /friend-apply/list     管理员拉取申请列表（需 X-Admin-Token）
 *
 * 存储（KV namespace FRIEND_APPLY_KV）：
 *   apply:<uuid>          → 申请记录 JSON（status: pending）
 *   rl:<ipHash>:<date>    → 当天提交次数（TTL 24h，限流用）
 *   rlc:<ipHash>          → 短冷却锁（TTL 60s，防连点）
 *
 * 密钥（wrangler secret put …）：
 *   ADMIN_TOKEN     拉列表用的管理员令牌（必填，否则 list 端点不可用）
 *   RESEND_API_KEY  Resend 邮件通知 key（可选，不配就跳过发信）
 *   NOTIFY_EMAIL    通知收件邮箱（可选，与 RESEND_API_KEY 一起配才生效）
 */

const MAX_BODY_BYTES = 8 * 1024;      // 8KB 足够，挡住乱塞大 body
const MAX_PER_DAY = 5;                // 同一 IP 每天最多 5 条，可用 vars 覆盖
const COOLDOWN_SECONDS = 60;          // 同一 IP 两次提交最小间隔

function json(data, status, extraHeaders) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign(
      { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      extraHeaders || {}
    ),
  });
}

/** 允许的来源：站点正式域名 + 本地预览域名（从 vars 读，逗号分隔）。 */
function corsHeaders(env, request) {
  const allowed = String(env.ALLOWED_ORIGINS || env.SITE_ORIGIN || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get('Origin') || '';
  if (!allowed.length) {
    return { 'Access-Control-Allow-Origin': 'null', 'Vary': 'Origin' };
  }
  const allow = allowed.indexOf(origin) >= 0 ? origin : allowed[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Token',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

/** IP 哈希：不把访客 IP 明文写进 KV，兼顾隐私与限流。 */
async function ipHash(request) {
  const ip = request.headers.get('CF-Connecting-IP')
    || request.headers.get('X-Forwarded-For') || 'unknown';
  const salt = 'friend-apply-2026';
  const bytes = new TextEncoder().encode(salt + '|' + ip);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

function todayStamp() {
  return new Date().toISOString().slice(0, 10).replace(/-/g, '');
}

function isHttpUrl(s) {
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch (_) { return false; }
}

/** 校验 + 清洗提交字段，返回 { ok, value, error }。 */
function validate(body) {
  const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
  const name = str(body.name, 40);
  const url = str(body.url, 300);
  const icon = str(body.icon, 300);
  const desc = str(body.desc, 200);
  const contact = str(body.contact, 120);
  const website = str(body.website, 200); // 蜜罐：真人看不到，机器人会填

  if (!name) return { ok: false, error: '站名不能为空' };
  if (!url) return { ok: false, error: '网址不能为空' };
  if (!isHttpUrl(url)) return { ok: false, error: '网址必须以 http:// 或 https:// 开头' };
  if (icon && !isHttpUrl(icon) && !/^\/[\w\-./]+$/.test(icon)) {
    return { ok: false, error: '图标地址不合法（填 http(s) 链接或站内路径）' };
  }
  if (contact && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)) {
    return { ok: false, error: '联系邮箱格式不对' };
  }
  return {
    ok: true,
    value: { name, url, icon, desc, contact, website },
  };
}

/** 邮件通知（可选）：走 Resend HTTP API，失败不影响申请入库。 */
async function sendNotify(env, record) {
  if (!env.RESEND_API_KEY || !env.NOTIFY_EMAIL) return;
  const text = [
    '收到一条新的友链申请：',
    '',
    '站名：' + record.name,
    '网址：' + record.url,
    '图标：' + (record.icon || '(留空)'),
    '简介：' + (record.desc || '(未填)'),
    '联系：' + (record.contact || '(未填)'),
    '时间：' + record.createdAt,
    '',
    '审核后请到 /friend-apply/list 查看，手工写入 friends.yml。',
  ].join('\n');
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.MAIL_FROM || 'Friend Apply <onboarding@resend.dev>',
        to: [env.NOTIFY_EMAIL],
        subject: '【友链申请】' + record.name,
        text,
      }),
    });
    if (!res.ok) console.error('Resend notify failed:', res.status);
  } catch (_) { /* 通知失败不阻断提交 */ }
}

async function handleSubmit(request, env, ctx) {
  const cors = corsHeaders(env, request);
  if (request.headers.get('Content-Length') &&
      Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) {
    return json({ ok: false, error: '内容太长' }, 413, cors);
  }
  let body;
  try {
    body = await request.json();
  } catch (_) {
    return json({ ok: false, error: '请求格式错误' }, 400, cors);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ ok: false, error: '请求格式错误' }, 400, cors);
  }

  const parsed = validate(body);
  if (!parsed.ok) return json({ ok: false, error: parsed.error }, 400, cors);
  const v = parsed.value;

  // 蜜罐命中：静默返回成功，不入库、不通知（让机器人以为得逞）
  if (v.website) return json({ ok: true, id: 'ok' }, 200, cors);

  const hash = await ipHash(request);

  // 短冷却锁：60 秒内重复提交直接拒
  const lockKey = 'rlc:' + hash;
  if (await env.FRIEND_APPLY_KV.get(lockKey)) {
    return json({ ok: false, error: '提交太频繁，请稍后再试' }, 429, cors);
  }
  await env.FRIEND_APPLY_KV.put(lockKey, '1', { expirationTtl: COOLDOWN_SECONDS });

  // 当天限流
  const dayKey = 'rl:' + hash + ':' + todayStamp();
  const limit = Number(env.MAX_PER_DAY || MAX_PER_DAY) || MAX_PER_DAY;
  const count = Number(await env.FRIEND_APPLY_KV.get(dayKey) || '0') + 1;
  if (count > limit) {
    return json({ ok: false, error: '今天提交次数已达上限，明天再试' }, 429, cors);
  }
  await env.FRIEND_APPLY_KV.put(dayKey, String(count), { expirationTtl: 86400 });

  const id = crypto.randomUUID();
  const record = {
    id,
    name: v.name,
    url: v.url,
    icon: v.icon,
    desc: v.desc,
    contact: v.contact,
    status: 'pending',
    createdAt: new Date().toISOString(),
    ipHash: hash,   // 只存哈希，不存明文 IP
  };
  await env.FRIEND_APPLY_KV.put('apply:' + id, JSON.stringify(record));

  // 发信放后台，不让访客等邮件 API
  if (ctx && ctx.waitUntil) ctx.waitUntil(sendNotify(env, record));
  return json({ ok: true, id }, 200, cors);
}

async function handleList(request, env) {
  const cors = corsHeaders(env, request);
  if (!env.ADMIN_TOKEN) {
    return json({ ok: false, error: '管理员令牌未配置' }, 503, cors);
  }
  const token = request.headers.get('X-Admin-Token') || '';
  if (token !== env.ADMIN_TOKEN) {
    return json({ ok: false, error: '无权访问' }, 401, cors);
  }

  const listed = await env.FRIEND_APPLY_KV.list({ prefix: 'apply:' });
  const records = await Promise.all(
    listed.keys.slice(0, 100).map((k) => env.FRIEND_APPLY_KV.get(k.name))
  );
  const items = records.filter(Boolean).map((s) => {
    try { return JSON.parse(s); } catch (_) { return null; }
  }).filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return json({ ok: true, total: items.length, items }, 200, cors);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env, request) });
    }

    if (path === '/friend-apply' || path === '/friend-apply/') {
      if (request.method === 'POST') return handleSubmit(request, env, ctx);
      return json({ ok: false, error: '仅支持 POST' }, 405, corsHeaders(env, request));
    }
    if (path === '/friend-apply/health') {
      return json({ ok: true, service: 'friend-apply' }, 200, corsHeaders(env, request));
    }
    if (path === '/friend-apply/list') {
      if (request.method === 'GET') return handleList(request, env);
      return json({ ok: false, error: '仅支持 GET' }, 405, corsHeaders(env, request));
    }
    return json({ ok: false, error: 'Not Found' }, 404, corsHeaders(env, request));
  },
};
