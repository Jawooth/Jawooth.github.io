/* global hexo */
/**
 * 内容渲染层：把「数字 / 列表 / 标签云 / 待办 / 卡片」统一交给构建期生成。
 *
 * 背景：首页原先手写死了文章数、作品列表、标签云和待办，导致
 * 「示例文章改日期 → 首页链接 404」「标签云里 7 个标签根本不存在」这类漂移。
 * 现在页面里只写 {% xp_xxx %}，数据一律来自 site.posts / site.tags 与 source/_data/*.yml。
 *
 * 可用标签：
 *   {% xp_num <键> %}                    单个统计数字，键见下面 num() 里的 switch
 *   {% xp_stat_rows %}                   首页「小站数据」
 *   {% xp_recent_posts 4 [exclude=分类]} 最近更新列表（exclude= 可排掉某个分类）
 *   {% xp_recent_works 3 %}              最近作品横栏
 *   {% xp_tag_cloud %}                   标签云（按文章数缩放成药丸）
 *   {% xp_todo N %}                      待办清单（N=显示前 N 条；填 0=显示全部；省略时默认 4 条）
 *   {% xp_apps %}                        游戏/工具卡片（含分组标题条）
 *   {% xp_work_gallery %}                作品页：按时间倒序混排 + 标签筛选
 *
 * 另外还有若干 hexo.extend.helper.register 注册的辅助函数（xp_quotes / xp_music /
 * xp_profile_icons / xp_bullet / xp_num_of / xp_widget_* 等），供模板直接调用；
 * 完整清单以本文件里的 registerTag / helper.register 调用为准。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
/* 播放器的「外观」与「行为」放在单独文件里，见 scripts/xp-player.js */
const playerView = require('./xp-player');
/* 复用「常量脚本外链化」机制（generator 虚拟路由 + ?v= 版本号），hexo 传入 */
const { routeJs, withJsVer } = require('./lib/route-js');
/* 图标库：首页的社交图标行也用这一套（见下文 PROFILE_ICONS） */
const { GLYPHS: PIX_GLYPHS } = require('./xp-icons');

const WORK_CATEGORY = '作品';
const PILL_CLASSES = [
  'tag-pixel', 'tag-char', 'tag-landscape', 'tag-sketch', 'tag-illust',
  'tag-guide', 'tag-essay', 'tag-game', 'tag-clannad', 'tag-life'
];
/* 基础工具：HTML 转义与内联数据序列化，实现在 scripts/lib/util.js */
const { esc, json } = require('./lib/util');

const href = (p) => {
  if (!p) return '/';
  return encodeURI(p.charAt(0) === '/' ? p : '/' + p);
};

const oneLine = (html) => html.replace(/\n\s*/g, '');

function q2a(q) {
  if (!q) return [];
  if (Array.isArray(q)) return q.slice();
  if (typeof q.toArray === 'function') return q.toArray().slice();
  return Array.from(q);
}

/* 读图片真实像素尺寸（只读文件头，不依赖任何图像库）。    2026-10-17 起用于给 <img> 行 width/height，减少图片加载造成的布局跳动。    拿到就返图 [宽  高]，读不到（文件不存在 / 格式没覆盖）就按误差最小的方图返回。
*/
function imageSize(src, fbW, fbH) {
  const fallback = [fbW || 1, fbH || fbW || 1];
  try {
    const rel = String(src || '').replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    const f = path.join(hexo.base_dir, 'source', decodeURIComponent(rel));
    const b = fs.readFileSync(f);
    if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) {
      return [b.readUInt32BE(16), b.readUInt32BE(20)];
    }
    if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i += 1; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
          return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
        }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch (e) { /* 读不到就用兜底值 */ }
  return fallback;
}

/* 数据文件缓存：一次构建里 todo/profile/apps/quotes/music/decor 会被
   十几一 tag/helper 反复读取（例如首页 num('todo_*') 一次就说 3 道 todo.yml），
   不缓存的话每个调用点都重读磁目 + 重解果 YAML。这里按文件名缓存解析结果，
   generateBefore 时清掉（watch 模式下数据文件改动后重新生成时能拿到新值）。    works 的缓存（worksCache，L487）是本模式的先例。
*/
const dataCache = {};
hexo.on('generateBefore', () => { for (const k in dataCache) delete dataCache[k]; });

function dataFile(name) {
  if (name in dataCache) return dataCache[name];
  const file = path.join(hexo.base_dir, 'source', '_data', name + '.yml');
  try {
    return (dataCache[name] = yaml.load(fs.readFileSync(file, 'utf8')) || []);
  } catch (err) {
    hexo.log.warn('[xp-content] 读取 %s 失败：%s', file, err.message);
    return (dataCache[name] = []);
  }
}

/* ---------------------------------------------------------------- 数据查询 */
/*
 * 这里刻意不使用 hexo.locals.get('posts') / get('tags')。  *
 * 原因：Hexo 的 locals 是惰性求值 + 缓存的，而 source/_posts 的 Category/Tag
 * 虚拟字段（hexo/dist/models/{category,tag}.js 的 `posts` virtual 会调用  * ctx.locals.get('posts')）会在 load 阶段、文章还没全部入库时就把 'posts' 缓存下来。  * 与此同时，source 下的页面文件在 load 阶段就会被渲染（早于 _runGenerators 的  * invalidate），于是页面读到的是那份"只加载了一部分"的快照 —— 表现为首页统计  * 数字和列表只显示一部分文章（例如 4 篇文章显示成 2 篇）。  *
 * 直接查模型：始终反映当前数据库中完整的已发布文章。  */
const isDraftEnabled = () => hexo.config.render_drafts || (hexo.env.args && hexo.env.args.draft);

function allPosts() {
  const query = {};
  if (!hexo.config.future) query.date = { $lte: Date.now() };
  if (!isDraftEnabled()) query.published = true;
  return q2a(hexo.database.model('Post').find(query, { lean: false })).sort((a, b) => b.date - a.date);
}

/* 这个标签「能让访客看到」的文章数 —— 即公开文章数，加密文章不算。
   ── 为什么不能用 tag.length ──
   tag.length 数的是 PostTag 关联条数，而 source/ 下的页面（首页的标签云、
   /tags/ 索引、/works/ 的标签云）在 load 阶段就渲染完了，早于下面那个
   before_generate filter 清关联的时机 —— 同一份数据在同一个构建里会得到两个
   数字（标签云写 3 篇、点进 /tags/碎碎念/ 只有 2 篇）。所以要一个两种时机都
   成立的判据：只数公开文章。清关联之后剩下的本来全是公开文章，结果一致。
   ── 返回 0 的含义 ──
   这个标签没有任何公开文章在用（可能全是加密文章，也可能关联已被清空），
   调用方应当整体隐藏它。 */
function tagPublicCount(tag) {
  const PostTag = hexo.database.model('PostTag');
  const Post = hexo.database.model('Post');
  const ids = q2a(PostTag.find({ tag_id: tag._id })).map((r) => r.post_id);
  if (!ids.length) return 0;
  /* 用数据库直查而不是 tag.posts：后者走 ctx.locals.get('posts')，而 locals 在某些
     时机是「只加载了一部分文章」的快照（本文件顶部有一整段解释这个坑），会把还有
     公开文章的标签误判成 0，标签凭空消失。 */
  return q2a(Post.find({ _id: { $in: ids } })).filter((p) => !p.password).length;
}

function allTags() {
  /* 排序规则：先按文章数从多到少，同数量的再按名字排。      第二级排序不能省：hexo.database 里标签的初始顺序取决于各个      处理器异步完成的先后，每次构建都不一样；只按文章数排的话，      同数量的标签每次都换位置 —— 现象就是「没改任何东西，构建出来的      页面却次次不同」，标签云顺序乱跳，diff 也没法看。
     计数用 tagPublicCount 而不是 tag.length，理由见上面那段。 */
  return q2a(hexo.database.model('Tag').find({}, { lean: false }))
    .map((t) => ({ t, n: tagPublicCount(t) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => (b.n - a.n) || String(a.t.name).localeCompare(String(b.t.name), 'zh'))
    .map((x) => x.t);
}

/* allCategories() 2026-11-09 删除：唯一调用方是 /categories/ 总页与首页「分类」
   统计行，两者一起撤掉了。分类数据本身还在（front-matter 的 categories 不动），
   取名字走下面这个 catsOf。重新需要「全部分类」列表时再写回来。 */

const catsOf = (post) => q2a(post.categories).map((c) => c.name);
const tagsOf = (post) => q2a(post.tags).map((t) => t.name);
const fmtDate = (post) => (post.date && post.date.format ? post.date.format('YYYY-MM-DD') : '');

/* 「杂谈列表里不出现的分类」，配在 _config.minimalism.yml 的 index_exclude_categories。    ⚠ 必须和 themes/minimalism/scripts/filters/post-hide.js 里 index 生成器的过滤规则
   同源，否则「共 N 篇」会和实际卡片数对不上（2026-10 就出过一次：列表 2 张、头部写 5 篇）。
*/
function listExcludeCategories() {
  const raw = (hexo.theme.config && hexo.theme.config.index_exclude_categories) || [];
  return (Array.isArray(raw) ? raw : [raw]).map(String);
}

/* 「文字」列表的篇数，  除作品以外的全部篇目，与 /blog/ 头部「共 N 篇」同源）。    2026-10-18 前它的注释写的是「杂谈」，合并成「文字」后语义没变，只是名字换了。
*/
function essayPosts() {
  const exclude = listExcludeCategories();
  if (!exclude.length) return allPosts();
  return allPosts().filter((p) => !catsOf(p).some((c) => exclude.indexOf(c) >= 0));
}

function metaOf(post) {
  const cats = catsOf(post);
  if (cats.length) return cats[cats.length - 1];
  const tags = tagsOf(post);
  return tags.length ? tags[0] : '随笔';
}

const workPosts = () => allPosts().filter((p) => catsOf(p).includes(WORK_CATEGORY));

function workCategories() {
  const seen = [];
  workPosts().forEach((p) => {
    catsOf(p).forEach((name) => {
      if (name !== WORK_CATEGORY && seen.indexOf(name) < 0) seen.push(name);
    });
  });
  return seen;
}

function countByState(state) {
  return dataFile('todo').filter((t) => (t.state || 'todo') === state).length;
}

function num(key) {
  switch (key) {
    case 'posts': return allPosts().length;
    /* 「文章」在首页统计与杂谈列表头部都用它 —— 它指的是**杂谈**，
       不含作品（作品有自己的作品页），所以这里要跟列表一样排掉作品。 */
    case 'essays': return essayPosts().length;
    case 'tags': return allTags().length;
    case 'works': return workPosts().length;
    case 'workcats': return workCategories().length;
    case 'months': return new Set(allPosts().map((p) => p.date.format('YYYY-MM'))).size;
    case 'todo_doing': return countByState('doing');
    case 'todo_todo': return countByState('todo');
    case 'todo_done': return countByState('done');
    case 'apps_game': return dataFile('apps').filter((a) => a.group === 'game').length;
    case 'apps_tool': return dataFile('apps').filter((a) => a.group === 'tool').length;
    case 'friends': return friendList().length;
    default:
      hexo.log.warn('[xp-content] 未知的统计键：%s', key);
      return 0;
  }
}

/* ---------------------------------------------------------------- 片段渲染 */
/* XP.css 风格窗口按钮：用 SVG 图标代替文字符号，更接近原版 */
const WIN_BTN_MIN = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg>';
const WIN_BTN_MAX = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
const WIN_BTN_CLOSE = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>';
const BULLET = '<span class="xp-window-btns" role="group" aria-label="窗口操作">' +
  '<i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化">' + WIN_BTN_MIN + '</i>' +
  '<i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化">' + WIN_BTN_MAX + '</i>' +
  '<i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭">' + WIN_BTN_CLOSE + '</i>' +
  '</span>';

/* 待办三态勾选框：改用点阵图案（icon-todo-done / -doing / -pending），
   颜色烘进方块里，不再面 currentColor 描边。
*/
function todoIcon(state) {
  const done = state === 'done';
  const doing = state === 'doing';
  const art = done ? 'icon-todo-done' : doing ? 'icon-todo-doing' : 'icon-todo-pending';
  const label = done ? '已完成' : doing ? '进行中' : '待做';
  return `<svg class="todo-check${done || doing ? '' : ' pending'}" width="1.15em" height="1.15em" viewBox="0 0 16 16" aria-label="${label}"><use href="#${art}"/></svg>`;
}

function statRows() {
  /* 待办行不再链到独立页面（该页已删除），只作为数字展示；想看清单去杂谈页。 
     ⚠ 标签与链接必须和导航菜单（_config.minimalism.yml 的 menu）对得上，      2026-10-14 站主把导航改名成「绘用 / 文章」之后，这里还写着
     「文章→/blog/、作品→/works/」，等于点「文章」跳到杂谈、名字与页面不符。      现在四行分别对应导航里的 绘画 / 文章 / 杂谈 / 归档口径，标签即页面名。      想再加一行，照下面的格式行 { cls, label, key, href } 即可。
*/
  const rows = [
    { cls: 'doing', label: '绘画', key: 'works', href: '/works/' },
    /* ★ 2026-10-18：「文章」 /guides/) 与「杂谈」 /blog/) 合并成「文字」，
       所以这里也只剩一行，链接到 /blog/。别再拆回两行 —— 菜单里已经没有        /guides/ 这个入口了（它现在只做 301 跳转）。
*/
    { cls: 'done', label: '文字', key: 'essays', href: '/blog/' },
    { cls: 'todo', label: '待办', key: 'todo_todo', href: '/blog/#xp-todo' },
    /* 2026-11-05 站主「小站数据这块有点空」：原来只有三行，261px 高的卡片里
       只用了 87px，下面 130px 全是空白。补两行把同样的口径铺满 ——
       标签 / 归档都是站内已有的索引页，点进去都有东西，不是凑数。
       2026-11-09：分类那一行撤掉，/categories/ 总页同时删除（见 README 14.3）——
       分类轴与分区重复，总页 5 行全是别的页面已有的列表。分类**子页**还在，
       文章页 meta 里的「作品 › 角色设计」照旧可点，删的只是那个索引入口。 */
    { cls: 'info', label: '标签', key: 'tags', href: '/tags/' },
    { cls: 'info', label: '归档', key: 'months', href: '/archives/' }
  ];
  return oneLine(rows.map((r) => (
    `<div class="stat-row"><span class="stat-dot ${r.cls}"></span>` +
    `<span class="stat-label">${r.href ? `<a href="${r.href}">${r.label}</a>` : r.label}</span>` +
    `<strong>${num(r.key)}</strong></div>`
  )).join(''));
}

/* exclude 可以是单个分类名，也可以是数组（首页那个标签写的是 `exclude=作品`（**/
function recentPosts(limit, exclude) {
  const skip = exclude ? (Array.isArray(exclude) ? exclude : [exclude]) : [];
  let list = allPosts();
  if (skip.length) {
    list = list.filter((p) => !catsOf(p).some((c) => skip.indexOf(c) >= 0));
  }
  const items = list.slice(0, limit).map((p) => (
    `<li><a class="article-link" href="${href(p.path)}">` +
    `<span class="article-title">${esc(p.title)}</span>` +
    `<span class="article-meta">${fmtDate(p)} · ${esc(metaOf(p))}</span></a></li>`
  ));
  if (!items.length) return '<p class="xp-empty">还没有文章</p>';
  return oneLine(`<ul class="article-mini-list">${items.join('')}</ul>`);
}

function recentWorks(limit) {
  const posts = workPosts().filter((p) => p.thumbnail).slice(0, limit);
  // 不再给第一张加 .featured：所有卡片大小一致（原来第一张更宽、还带蓝色描边）
  const cards = posts.map((p) => (
    `<a class="recent-work-item" href="${href(p.path)}">` +
    `<img class="recent-work-thumb" src="${esc(p.thumbnail)}" alt="${esc(p.title)}" loading="lazy" decoding="async" width="480" height="360">` +
    `<div class="recent-work-info"><h4 class="recent-work-title">${esc(p.short_title || p.title)}</h4>` +
    `<p class="recent-work-date">${fmtDate(p)} · ${esc(metaOf(p))}</p></div></a>`
  ));
  if (!cards.length) return '<p class="xp-empty">还没有作品</p>';
  cards.push(
    `<a class="recent-work-item more" href="/works/">` +
    `<span class="more-works">查看全部<br><strong>${workPosts().length}</strong> 件作品 →</span></a>`
  );
  return oneLine(`<div class="recent-works-strip">${cards.join('')}</div>`);
}

function tagCloud() {
  const tags = allTags();
  if (!tags.length) return '<p class="xp-empty">还没有标签</p>';
  /* 药丸版（首页、作品页、侧栏「标签云」窗口用的都是这个）：
     字号按文章数缩放 —— 窗口标题写着「标签云」，以前所有药丸都是 16px，
     只靠颜色区分，看着就是普通标签列表，名不副实。
     用对数缩放而不是线性：文章数是 1..N 的长尾分布，线性会让最大标签撑爆、
     其余全挤在最小档。log(count)/log(max) 在 count=1 时正好是 0，
     所以最少的一档仍然是 16px（正文基准），不会小于正文。
     字号写进 --pill-size 自定义属性，实际字号仍由 CSS 决定（.tag-pill 用 var 读它），
     这样以后改整体字号只改 CSS 一处，不必回来改这里。
     （原有一个 cloud 变体：输出 .cloud-tag 方胶囊，全站无调用，2026-11-07 连同样式一起删了。） */
  /* 计数一律用 tagPublicCount：加密文章不算数，光看 tag.length 会在
     load 阶段渲染的页面（首页、/works/）和 generator 产物之间对不上（见该函数注释）。 */
  const counted = tags.map((t) => ({ t, n: tagPublicCount(t) }));
  const maxCount = Math.max.apply(null, counted.map((x) => x.n));
  const sizeOf = (n) => {
    if (maxCount <= 1) return 16;
    const ratio = Math.log(n) / Math.log(maxCount);
    return Math.round(16 + ratio * 6);   // 16px → 22px
  };
  /* 颜色按**标签名**取，而不是按列表下标轮转。
     以前是 PILL_CLASSES[i % 10]：标签一多或文章数一变，排序跟着变（allTags 按数量排），
     同一个标签的颜色会在两次构建之间换来换去，看着像"标签自己换了颜色"。
     改成名字哈希，同一个标签永远同一个颜色（哈希只决定色板槽位，不表示语义）。 */
  const colorOf = (name) => {
    let h = 0;
    const s = String(name);
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return PILL_CLASSES[h % PILL_CLASSES.length];
  };
  const items = counted.map(({ t, n }) => (
    `<a class="tag-pill ${colorOf(t.name)}" style="--pill-size:${sizeOf(n)}px" href="${href(t.path)}" title="${t.name} · ${n} 篇">${esc(t.name)}` +
    `<span class="tag-count">${n}</span></a>`
  ));
  return oneLine(`<div class="tag-cloud">${items.join('')}</div>`);
}

/* limit <= 0 表示"不限条数"（清单现在只出现在杂谈页，默认显示全部） */
function todoMini(limit) {
  const order = { doing: 0, todo: 1, done: 2 };
  const sorted = dataFile('todo').slice().sort((a, b) => {
    const sa = a.state || 'todo';
    const sb = b.state || 'todo';
    return order[sa] - order[sb];
  });
  const list = limit > 0 ? sorted.slice(0, limit) : sorted;
  const items = list.map((t) => {
    const state = t.state || 'todo';
    /* 2026-10-22 站主要求：待办条目也能点进去。        在 todo.yml 里给条目动 url: https://…（或站写 /blog/xxx/）即可变成直达链接；
       没写 url 就还是纯文字，排版不变。外链补 rel="noopener noreferrer" 与小箭头。
*/
    const raw = String(t.url || '').trim();
    const text = esc(t.text);
    const doneCls = state === 'done' ? ' done' : '';
    let inner;
    if (raw) {
      const isOut = /^https?:\/\//i.test(raw) || /^mailto:/i.test(raw);
      inner =
        `<a class="todo-link${doneCls}" href="${esc(isOut ? raw : href(raw))}"` +
        (isOut ? ' target="_blank" rel="noopener noreferrer"' : '') +
        `>${text}${isOut ? '<i class="todo-ext" aria-hidden="true"></i>' : ''}</a>`;
    } else {
      inner = `<span class="${doneCls.trim()}">${text}</span>`;
    }
    return `<li>${todoIcon(state)}${inner}</li>`;
  });
  return oneLine(`<ul class="todo-mini-list">${items.join('')}</ul>`);
}

/* 全量三栏视图（todoFull）已随 /todo/ 页一并删除：
   待办清单现在只出现在杂谈页一处，显示全部条目并按 进行中 → 待做 → 已完成 排序。
*/

/* 「创作中」窗口（2026-11-08）。数据在 source/_data/works.yml 的 wip 数组：
     - title: 作品名（必填）  stage: 阶段说明（可选）  percent: 0-100（可选）
   列表为空 / 缺字段 → 回落到原来的占位（铅笔 + 「正在酝酿中」）。
   占位和真条目共用一扇窗口：有真进度才替换占位，绝不硬凑内容 ——
   这个原则和 index.md「详细属性」窗那次翻车（拿无关链接填空）是同一条。 */
function wipBlock() {
  const works = dataFile('works');
  const raw = works && Array.isArray(works.wip) ? works.wip : [];
  const items = Array.isArray(raw)
    ? raw.filter((x) => x && String(x.title || '').trim())
    : [];
  if (!items.length) {
    return oneLine(
      `<div class="upcoming-content">` +
      `<div class="upcoming-icon"><svg width="32" height="32" viewBox="0 0 16 16" aria-hidden="true"><use href="#icon-pencil"/></svg></div>` +
      `<p>下一幅作品正在酝酿中，敬请期待……</p>` +
      `</div>`
    );
  }
  const rows = items.map((x) => {
    const title = esc(String(x.title).trim());
    const stage = esc(String(x.stage || '').trim());
    const pct = Math.max(0, Math.min(100, parseInt(x.percent, 10) || 0));
    return (
      `<li class="wip-row">` +
      `<div class="wip-head"><span class="wip-title">${title}</span>` +
      (stage ? `<span class="wip-stage">${stage}</span>` : '') +
      (pct ? `<span class="wip-pct">${pct}%</span>` : '') +
      `</div>` +
      (pct
        ? `<div class="wip-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"` +
          ` aria-valuenow="${pct}" aria-label="${title} 完成度">` +
          `<div class="wip-bar-fill" style="width:${pct}%"></div></div>`
        : '') +
      `</li>`
    );
  }).join('');
  return oneLine(`<ul class="wip-list">${rows}</ul>`);
}


/* 小游戏 / 小工具卡片。只看某一组时会 'game' 成 'tool'， 026-10-14，    游戏与工具拆成两个独立页面，各自只显示自己那一组；不传就两组都出）。
*/
/* 卡片的三个输出模式（2026-10-18，站主要求 PC 端两个窗口并排），      xp_apps game             → 小游戏卡片（旧写法，等价了 cards，      xp_apps cards tool       → 只有卡片：由模板自己包进左右两个窗口里      xp_apps pane  game     → 一整块「窗口 + 卡片区」的容器，                            游戏页左栏放 game、工具页左栏改 tool，                            两页右边各放自己的兄弟窗口。
*/
const APP_PANES = {
  game: { key: 'game', label: '小游戏', icon: 'icon-controller', sub: '摸鱼专用区' },
  tool: { key: 'tool', label: '小工具', icon: 'icon-wrench', sub: '小工具区' }
};

/* 查一组卡片的元信息。⚠ 一定要兜底：传进来的 key 可能是 'games'（页面名，    也可能是 'game'（数据分组名），历史上站点里两种写法都出现过。
*/
function appPaneMeta(key) {
  if (APP_PANES[key]) return APP_PANES[key];
  const k = String(key || '').replace(/s$/, '');
  return APP_PANES[k] || { key: 'game', label: '清单', icon: 'icon-controller', sub: '清单化' };
}

function appPaneHead(key) {
  const meta = appPaneMeta(key);
  /* 窗口标题里的图标用 <use href="#icon-…
>：那了 symbol 由页面自己的
     <svg><defs>— 定义（games/index.md、tools/index.md 顶部各有一套），      不在这些页面里调有 tag 的话图标会空 —— 目前只有这两页用它。
*/
  return (
    `<div class="xp-window-title">` +
    `<span class="xp-window-title-text"><svg class="inline-icon" width="1.15em" height="1.15em" aria-hidden="true"><use href="#${meta.icon}"/></svg> ${meta.label}</span>` +
    `<span class="xp-window-btns" role="group" aria-label="窗口操作">` +
    `<i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化">${WIN_BTN_MIN}</i>` +
    `<i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化">${WIN_BTN_MAX}</i>` +
    `<i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭">${WIN_BTN_CLOSE}</i>` +
    `</span></div>`
  );
}

function appsCards(only) {
  const apps = dataFile('apps');
  const all = [
    { key: 'game', label: '小游戏', icon: 'icon-controller' },
    { key: 'tool', label: '小工具', icon: 'icon-wrench' }
  ];
  /* 只传一组时按 页面名或分组名 都认，'games' 和 'game' 都能命中 */
  const want = only ? appPaneMeta(only).key : '';
  const groups = only ? all.filter((g) => g.key === want) : all;
  const out = groups.map((g) => {
    const items = apps.filter((a) => a.group === g.key);
    const cards = items.map((a) => {
      const online = a.status === 'online' && a.url;
      return (
        `<div class="games-item games-card">` +
        `<div class="app-card ${online ? 'is-link' : 'is-planned'}">` +
        /* 卡片图标优先用 apps.yml 每张卡片自己的 icon 字段，没有再落回分组图标。
           （2026-10-31 修复：原来写死 g.icon，apps.yml 里配的 icon-brick/snake/
           puzzle/calc/notepad 全部被无视，games 页 3 张卡全是手柄、tools 页全是扳手。） */
        `<div class="app-icon"><svg width="42" height="42" aria-hidden="true"><use href="#${a.icon || g.icon}"/></svg></div>` +
        `<div class="app-info"><h4 class="app-title">${esc(a.name)}</h4><p class="app-desc">${esc(a.desc)}</p></div>` +
        (online
          ? `<a class="app-link" href="${esc(a.url)}" aria-label="${esc(a.name)}"></a>`
          : '') +
        `</div></div>`
      );
    }).join('');
    /* 分组抬头。        ⚠ 历史：这里原来输出 .xp-section-bar（一条 34px 的蓝色渐变条，和窗口标题栏同款）。          2026-10-18 站主要求 PC 端两个窗口并排后，两个窗口各自都有一条窗口标题栏，          里面再顶一条一模一样的蓝条 = 双蓝条，视觉上重复且压掉卡片区空间。          现在改成轻量的「共 N 个」小标题：不加底色、不加阴影，只做分组说明。          ，xp-section-bar 这个组件 2026-11-07 连同样式一起删了 —— 全站产物 0 命中，没有页面在用。） */
    const bar = (
      `<div class="games-item games-section-title"><div class="pane-subhead">` +
      `<svg width="1.15em" height="1.15em" aria-hidden="true"><use href="#${g.icon}"/></svg>` +
      `<span>${g.label} · 共 ${items.length} 个</span></div></div>`);
    return bar + cards;
  });
  if (!apps.length) return '<div class="games-item"><p class="xp-empty">清单还没有内容</p></div>';
  return oneLine(out.join(''));
}

/* 一整块容器：外层 .xxx-pane 负责在网格里占半行（PC 并排），
   内层 .xp-window 负责 XP 外观，卡片区放进 .xp-window-body。    ⚠ 类名要跟页面上的写法一致：games 页用 .games-pane，tools 页用 .tools-pane
     （见 games/index.md 一 tools/index.md 末尾的内联 <style>）。
*/
function appsPane(key, kind) {
  const meta = appPaneMeta(key);
  const body = appsCards(meta.key || key);
  return oneLine(
    `<div class="${kind}-item ${kind}-pane">` +
    `<div class="xp-window">` +
    appPaneHead(key) +
    `<div class="xp-window-body"><div class="pane-grid">${body}</div></div>` +
    `</div></div>`
  );
}

/* ---------------------------------------------------------------- 作品集（分栏目 + 时间轴 + 筛选） */
/* 栏目与时间轴分期都放在 source/_data/works.yml 里（以前写死在这里，
   注释还写着「想改分期就改这里」—— 那个文件是代码，非程序员改不动）。    下面这份 DEFAULT 只是 works.yml 缺失/写坏时的兜底。 
   为什么要有缓存：下面 eraOrder() 会在排序的比较函数里反复用到分期表，
   每调一次都去读一遍 YAML 会把构建拖慢。所以每次生成开始时读一次并缓存，    generateBefore 时清掉。
*/
const WORK_DEFAULTS = {
  /* 2026-12-17 起不再分「原创 / 同人」栏目；origins 兜底表一并删除。 */
  eras: [
    { label: '远古期', from: '0000-01-01', to: '2024-01-01' },
    { label: '2024 年', from: '2024-01-01', to: '2025-01-01' },
    { label: '2025 年', from: '2025-01-01', to: '2026-01-01' },
    { label: '2026 年上半年', from: '2026-01-01', to: '2026-06-01' },
    { label: '2026 年 6 月至今', from: '2026-06-01', to: null }
  ]
};

let worksCache = null;
hexo.on('generateBefore', () => { worksCache = null; });

function worksConfig() {
  if (worksCache) return worksCache;
  const raw = dataFile('works') || {};
  const cfg = Array.isArray(raw) ? {} : raw;

  const eras = (Array.isArray(cfg.eras) && cfg.eras.length ? cfg.eras : WORK_DEFAULTS.eras)
    .filter((e) => e && e.label)
    .map((e) => ({
      label: String(e.label),
      from: String(e.from || '0000-01-01'),
      to: e.to ? String(e.to) : null
    }));

  worksCache = { eras };
  return worksCache;
}

/* 瀑布流封面尺寸：构建期读图片文件头拿真实宽高，写这 <img width/height>，    图片加载前浏览器就知道占位比例，瀑布流不会塌（CLS）。    实现 = 下面的 imageSize() 加一条「只认站内路径」的前置校验（本函数旧版
   自带一份重复的文件头解析，2026-10-19 收敛到这里；xp-enhance.js 的    readImageSize 是第三份，模块作用域隔离借不到，那边还多支持 GIF）。
*/
function coverSize(src) {
  if (!src || src.charAt(0) !== '/') return null;
  const [w, h] = imageSize(src, 0, 0);
  /* imageSize 失败时返回兜底值（1×1 之类），但封面尺寸要「确有其图」才有用，      读不到就返回 null，卡片少个占位比例而已。
*/
  return (w > 1 || h > 1) ? { width: w, height: h } : null;
}

/* 瀑布流卡片（2026-10-18 站主定稿）：只显示封面（实际比例，不预裁剪）、标题。    简介（front-matter 的 desc:）、标签；点击整卡直接进作品详情页。    旧版的日期 分类/状态角标 分期标 「展开全文」随就地展开一起下约 ——    works-bodies.json 生成器也删了（本文件下方），构建产物随之变瘦。
*/
function workCardHtml(post) {
  const tags = tagsOf(post);
  const thumb = post.thumbnail || post.img || '';
  const title = post.short_title || post.title;
  const desc = String(post.desc || '').trim();
  const size = thumb ? coverSize(thumb) : null;
  const dim = size ? ` width="${size.width}" height="${size.height}"` : '';
  const tagButtons = tags.map((t) => (
    `<button type="button" class="work-tag" data-tag="${esc(t)}" title="只看「 {esc(t)}」">${esc(t)}</button>`
  )).join('');
  return (
    `<article class="work-card" data-tags="${esc(tags.join(' '))}" data-work-viewer="1" data-work-id="${esc(post.path)}">` +
    `<a class="work-thumb" href="${href(post.path)}" aria-label="${esc(title)}">` +
    (thumb ? `<img src="${esc(thumb)}" alt="${esc(title)}" loading="lazy" decoding="async"${dim}>` : '') +
    `</a>` +
    `<div class="work-card-body">` +
    `<h3 class="work-card-title"><a href="${href(post.path)}">${esc(title)}</a>${lockMarkIf(post)}</h3>` +
    (desc ? `<p class="work-card-desc">${esc(desc)}</p>` : '') +
    (tagButtons ? `<div class="work-card-tags">${tagButtons}</div>` : '') +
    `</div>` +
    `</article>`
  );
}

/* 作品查看器的构建期数据（2026-12-18，站主要求点卡片弹窗而非跳转）。
   每篇作品把正文、上/下篇、点赞、评论容器一起打进内联 JSON，
   客户端 XPWindowManager.open() 直接用，无需运行时再 fetch 文章页。 */
function workViewerPayload() {
  const posts = workPosts().slice().sort((a, b) =>
    (new Date(b.date) - new Date(a.date)) || String(b.path).localeCompare(String(a.path)));
  const commentsOn = !!(hexo.theme.config && hexo.theme.config.comment && hexo.theme.config.comment.enable);
  return posts.map((p, i) => {
    const title = p.short_title || p.title;
    const thumb = p.thumbnail || p.img || '';
    const size = thumb ? coverSize(thumb) : null;
    const dim = size ? ` width="${size.width}" height="${size.height}"` : '';
    const prev = posts[i - 1];
    const next = posts[i + 1];
    const navLink = (q, label) => q
      ? `<a href="${href(q.path)}" data-work-id="${esc(q.path)}">${label}：${esc(q.short_title || q.title)}</a>`
      : `<span aria-hidden="true"></span>`;
    /* 评论区真正接 Twikoo：这里只留挂载点，运行时按每篇文章的 path 初始化，
       与文章页共用同一条评论串（见 workViewerScript 的 mountComments）。 */
    const commentArea = commentsOn
      ? '<div class="xp-work-viewer-comment-host" aria-live="polite"></div>'
      : '<p>评论区暂未开启。想留言可去文章页看看，或到友链页申请友链聊聊。</p>';
    const html =
      (thumb ? `<img class="xp-work-viewer-hero" src="${esc(thumb)}" alt="${esc(title)}"${dim}>` : '') +
      '<div class="xp-work-viewer-inner">' +
      `<h2 class="xp-work-viewer-title">${esc(title)}</h2>` +
      `<p class="xp-work-viewer-meta">${esc(fmtDate(p))} · ${esc(metaOf(p))}</p>` +
      `<div class="post-content">${p.content || ''}</div>` +
      `<div class="post-actions">${likeBlock(p)}</div>` +
      '<nav class="xp-work-viewer-nav" aria-label="上一篇 / 下一篇">' +
      navLink(prev, '上一篇') + navLink(next, '下一篇') +
      '</nav>' +
      '<section class="xp-work-viewer-comments">' +
      '<h3 class="xp-work-viewer-comments-title">评论</h3>' + commentArea +
      `<a class="xp-work-viewer-apply" href="${href(p.path)}">在文章页打开</a>` +
      '</section></div>';
    return {
      id: String(p.path),
      url: href(p.path),
      title: String(title),
      html: html
    };
  });
}

function workViewerScript() {
  const cmt = hexo.theme.config && hexo.theme.config.comment;
  const tw = cmt && cmt.enable && cmt.system === 'twikoo' && cmt.config && cmt.config.twikoo;
  const cfg = tw ? {
    envId: tw.envId || '',
    region: tw.region || '',
    mark: tw.mark || '',
    language: tw.language || ''
  } : null;
  let twikooUrl = '/js/twikoo.min.js';
  try {
    const h = hexo.extend.helper.get('js_link');
    if (h) twikooUrl = h.call(hexo, 'twikoo') || twikooUrl;
  } catch (e) { /* 主题 helper 未就绪时用站内默认路径 */ }

  return oneLine(
    `<script>(function(){` +
    `var payload=window.XP_WORK_VIEWER||[];var map={};` +
    `for(var i=0;i<payload.length;i++)map[payload[i].id]=payload[i];` +
    `var CFG=${json(cfg)};` +
    `var TWIKOO_JS=${json(twikooUrl)};` +
    `var tp=null,token=0,seq=0;` +
    `function loadTwikoo(){` +
    `if(window.twikoo&&window.twikoo.init)return Promise.resolve(window.twikoo);` +
    `if(tp)return tp;` +
    `tp=new Promise(function(resolve,reject){` +
    `var s=document.createElement('script');s.src=TWIKOO_JS;` +
    `s.onload=function(){resolve(window.twikoo);};` +
    `s.onerror=function(){tp=null;reject(new Error('twikoo load failed'));};` +
    `document.head.appendChild(s);});` +
    `return tp;}` +
    `function mountComments(d){` +
    `if(!CFG||!CFG.envId)return;` +
    `var host=document.querySelector('.xp-work-viewer-window .xp-work-viewer-comment-host');` +
    `if(!host)return;` +
    `var my=++token;var path=d.url||d.id;` +
    `var el=document.createElement('div');` +
    `el.className='xp-work-viewer-comment';el.id='xpViewerComment-'+(++seq);` +
    `el.textContent='评论加载中…';host.innerHTML='';host.appendChild(el);` +
    `loadTwikoo().then(function(twikoo){` +
    `if(my!==token||!document.body.contains(el))return;` +
    `if(!twikoo||!twikoo.init)return;` +
    `try{var r=twikoo.init({envId:CFG.envId,el:'#'+el.id,region:CFG.region||undefined,` +
    `path:path,lang:CFG.language||undefined});` +
    `if(r&&typeof r.catch==='function')r.catch(function(err){` +
    `el.textContent='评论加载失败：'+(err&&err.message?err.message:'未知错误');});` +
    `}catch(err){el.textContent='评论初始化失败：'+(err&&err.message?err.message:'未知错误');}` +
    `}).catch(function(){` +
    `if(my===token&&document.body.contains(el))el.textContent='评论脚本加载失败，请刷新后重试。';` +
    `});}` +
    `function open(d){if(!d)return;if(!window.XPWindowManager){location.href=d.url;return;}` +
    `window.XPWindowManager.open({id:'work-viewer',title:d.title,icon:'icon-palette',` +
    `html:d.html,width:820,height:700,className:'xp-work-viewer-window'});}` +
    `function show(d){` +
    `if(!d)return;if(!window.XPWindowManager){location.href=d.url;return;}` +
    `var has=window.XPWindowManager.list().some(function(w){return w.id==='work-viewer';});` +
    `if(has){window.XPWindowManager.update('work-viewer',{title:d.title,icon:'icon-palette',html:d.html,width:820,height:700});}` +
    `else{window.XPWindowManager.open({id:'work-viewer',title:d.title,icon:'icon-palette',html:d.html,width:820,height:700,className:'xp-work-viewer-window'});}` +
    `++token;mountComments(d);}` +
    `document.addEventListener('click',function(e){` +
    `var t=e.target;if(!t||!t.closest)return;` +
    `if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;` +
    `var a=t.closest('.work-card a[href]');` +
    `if(a){var card=a.closest('.work-card');if(!card||!card.hasAttribute('data-work-viewer'))return;` +
    `e.preventDefault();show(map[card.getAttribute('data-work-id')]);return;}` +
    `var n=t.closest('.xp-work-viewer-nav a[data-work-id]');` +
    `if(n){e.preventDefault();show(map[n.getAttribute('data-work-id')]);}` +
    `});})();</script>`
  );
}

/* ---------------------------------------------------------------- 工具页 XP 桌面（2026-12-18） */
/* 撤掉「小游戏 / 小工具」分类，整页做成一张 XP 桌面：apps.yml 的每项变成
   一个桌面图标，双击（或键盘 Enter）打开 XP 小窗，复用共用窗口管理器。 */
function desktopAppsHtml() {
  const apps = dataFile('apps') || [];
  if (!apps.length) return oneLine(
    '<div class="xp-window"><div class="xp-window-title">' +
    '<span class="xp-window-title-text">工具</span></div>' +
    '<div class="xp-window-body"><p class="xp-empty">清单还没有内容</p></div></div>');
  const icons = apps.map((a) => {
    const key = String(a.name);
    const icon = a.icon || 'icon-fallback';
    return oneLine(
      `<button type="button" class="xp-desktop-icon" data-app-id="${esc(key)}"` +
      ` data-status="${esc(a.status || 'planned')}" title="${esc(a.desc || a.name)}"` +
      /* 2026-12-21 站主要求：未实装工具不可交互——不进 Tab 焦点、标记为禁用态。 */
      (a.status === 'online' && a.url ? '' : ` aria-disabled="true" tabindex="-1"`) + `>` +
      `<svg aria-hidden="true"><use href="#${esc(icon)}"/></svg>` +
      `<span class="xp-desktop-icon-label">${esc(a.name)}</span></button>`);
  }).join('');
  /* 2026-12-20 站主要求：播放器改成桌面图标，与 apps.yml 的图标并列。
      单击 / 双击 / Enter 都能打开「随心一听」XP 小窗（详见下方脚本）。 */
  const playerIcon = oneLine(
    `<button type="button" class="xp-desktop-icon xp-desktop-icon-player" data-player-open` +
    ` title="随心一听 · 打开播放器">` +
    `<svg aria-hidden="true"><use href="#icon-cd"/></svg>` +
    `<span class="xp-desktop-icon-label">随心一听</span></button>`);
  /* 2026-12-20 站主要求：桌面补两枚系统图标（我的电脑 / 回收站），
     点击行为与播放器图标类似——开一扇介绍性的 XP 小窗。 */
  /* 站主要求③：系统图标（我的电脑 / 回收站）排在最前两位。 */
  const systemIconsOrder = ['computer', 'bin'];
  const systemIcons = [
    { key: 'computer', name: '我的电脑', icon: 'icon-computer', desc: '查看这台 XP 桌面的信息与快捷入口。' },
    { key: 'bin', name: '回收站', icon: 'icon-bin', desc: '删除的图标会暂时放在这里，可以还原。' }
  ].sort((a, b) => systemIconsOrder.indexOf(a.key) - systemIconsOrder.indexOf(b.key)).map((s) => oneLine(
    `<button type="button" class="xp-desktop-icon xp-desktop-icon-system" data-system-id="${esc(s.key)}"` +
    ` title="${esc(s.desc)}">` +
    `<svg aria-hidden="true"><use href="#${esc(s.icon)}"/></svg>` +
    `<span class="xp-desktop-icon-label">${esc(s.name)}</span></button>`)).join('');
  const payload = apps.map((a) => ({
    id: String(a.name),
    name: String(a.name),
    desc: String(a.desc || ''),
    status: String(a.status || 'planned'),
    online: Boolean(a.status === 'online' && a.url),
    icon: String(a.icon || 'icon-fallback')
  }));
  /* 站主要求①（2026-12-21）：「我的电脑」打开后与首页「用户账户」完全相同。
     最忠实的做法是在构建期直接复用首页那套 tag 的渲染函数，生成逐字相同的
     .profile-content 片段（头像 / 标题 / 段落 / 社交图标行，含多邮箱弹窗），
     作为字符串常量注入本页脚本。这样 profile.yml 改一处，两处同步变化。 */
  const avatarSrc = profileValue('avatar');
  const profileCardHtml = oneLine(
    '<div class="profile-content">' +
    `<img id="xp-avatar" class="profile-avatar" src="${esc(avatarSrc)}" alt="${esc(profileNames()[0] || '')} 的头像" width="256" height="256">` +
    '<div class="profile-text">' +
    profileTitleHtml() +
    profileLinesHtml('intro') +
    '<div class="profile-icons">' + profileIconsHtml() + '</div>' +
    '</div></div>'
  );
  const script = oneLine(
    `<script>(function(){` +
    `var apps=window.XP_DESKTOP_APPS||[];var map={};var XP_PROFILE_CARD=${json(profileCardHtml)};` +
    `for(var i=0;i<apps.length;i++)map[apps[i].id]=apps[i];` +
    `var sysIcons={computer:{name:'我的电脑',icon:'icon-computer',desc:'这台 XP 桌面的信息与快捷入口。'},` +
    `bin:{name:'回收站',icon:'icon-bin',desc:'删除的桌面图标会暂时放在这里，可以还原。'}};` +
    /* 站主要求①：「我的电脑」打开首页的「用户账户」——直接注入构建期生成的
       同源账户卡 HTML（含头像/标题/段落/社交图标行），与首页逐字一致。 */
    `function computerBody(){return '<div class="xp-app-window-body xp-computer-card">'+XP_PROFILE_CARD+'</div>';}` +
    `function openSystem(k){var d=sysIcons[k];if(!d||!window.XPWindowManager)return;` +
    `if(k==='computer'){` +
    `window.XPWindowManager.open({id:'app-sys-computer',title:'用户账户',icon:'icon-computer',` +
    `html:computerBody(),width:640,height:460,className:'xp-app-window xp-computer-window'});return;}` +
    `if(k==='bin'){` +
    `var body='<div class="xp-app-window-body xp-bin-window">' +` +
    `'<div class="xp-app-window-icon"><svg width="64" height="64" aria-hidden="true"><use href="#icon-bin"/></svg></div>' +` +
    `'<h3>回收站</h3><p>'+d.desc+'</p>' +` +
    `'<div class="xp-bin-list">' + (binItems.length?binItems.map(function(key){` +
    `var nm=nameFor(key);` +
    `return '<button type="button" class="xp-bin-item" data-restore="'+key+'"><svg width="20" height="20" aria-hidden="true"><use href="'+'#'+iconFor(key)+'"/></svg><span>'+nm+'</span><em>还原</em></button>';` +
    `}).join(''):'<p class="xp-bin-empty">回收站是空的</p>') + '</div>' +` +
    `'</div>';` +
    `var win=window.XPWindowManager.open({id:'app-sys-bin',title:d.name,icon:d.icon,` +
    `html:body,width:420,height:340,className:'xp-app-window'});` +
    `if(win&&win.el){var bl=win.el.querySelectorAll('.xp-bin-item');for(var bi=0;bi<bl.length;bi++){` +
    `(function(el){el.addEventListener('click',function(){` +
    `restoreBin(el.getAttribute('data-restore'));window.XPWindowManager.close('app-sys-bin');` +
    `openSystem('bin');});})(bl[bi]);}}return;}` +
    `var body='<div class="xp-app-window-body"><div class="xp-app-window-icon">' +` +
    `'<svg width="64" height="64" aria-hidden="true"><use href="'+'#'+d.icon+'"/></svg></div>' +` +
    `'<h3>'+d.name+'</h3><p>'+d.desc+'</p>' +` +
    `'</div>';` +
    `window.XPWindowManager.open({id:'app-sys-'+k,title:d.name,icon:d.icon,` +
    `html:body,width:420,height:340,className:'xp-app-window'});}` +
    `var binItems=[];var trashHidden={};var sysHidden={};` +
    /* 站主要求③：删除的图标只能在回收站里还原（不再有左下角 restore chip）。 */
    `function iconFor(key){` +
    `if(key==='player')return 'icon-cd';` +
    `return (sysIcons[key]&&sysIcons[key].icon)||(map[key]&&map[key].icon)||'icon-fallback';}` +
    `function nameFor(key){` +
    `if(key==='player')return '随心一听';` +
    `return sysIcons[key]?sysIcons[key].name:(map[key]?map[key].name:key);}` +
    `function findIcon(key){` +
    `if(key==='player')return document.querySelector('.xp-desktop-icon-player');` +
    `return document.querySelector('[data-app-id="'+key+'"]')||document.querySelector('[data-system-id="'+key+'"]');}` +
    `function restoreBin(key){` +
    `var b=findIcon(key);` +
    `if(b)b.hidden=false; delete trashHidden[key];delete sysHidden[key];` +
    `binItems=binItems.filter(function(x){return x!==key;});` +
    `if(window.xpBeep)window.xpBeep('open');}` +
    `function toBin(key,isSys){` +
    `var b=isSys?document.querySelector('[data-system-id="'+key+'"]'):findIcon(key);` +
    `if(!b)return;` +
    `if(isSys){if(sysHidden[key])return;sysHidden[key]=true;}else{if(trashHidden[key])return;trashHidden[key]=true;}` +
    `b.hidden=true;binItems.push(key);` +
    /* 站主要求④：删除「我的电脑」触发与「关机」一致的报错→蓝屏流程。 */
    `if(isSys&&key==='computer'&&window.XP_SHUTDOWN_EGG){setTimeout(function(){window.XP_SHUTDOWN_EGG();},300);}` +
    `if(window.xpBeep)window.xpBeep('close');}` +
    `function openApp(d){if(!d||!window.XPWindowManager)return;` +
    /* 2026-12-21 站主要求：未实装（planned）工具完全不可交互——不弹「开发中」窗。
       所有打开入口（双击 / Enter / 右键）都走这里统一拦截。 */
    `if(!d.online)return;` +
    `var body='<div class="xp-app-window-body">' +` +
    `'<div class="xp-app-window-icon"><svg width="64" height="64" aria-hidden="true">' +` +
    `'<use href="'+'#'+d.icon+'"/></svg></div>' +` +
    `'<h3>'+d.name+'</h3><p>'+d.desc+'</p>' +` +
    `'</div>';` +
    `window.XPWindowManager.open({id:'app-'+d.id,title:d.name,icon:d.icon,` +
    `html:body,width:420,height:340,className:'xp-app-window'});}` +
    `document.addEventListener('dblclick',function(e){` +
    `var b=e.target.closest?e.target.closest('.xp-desktop-icon'):null;` +
    `if(b)openApp(map[b.getAttribute('data-app-id')]);});` +
    `document.addEventListener('keydown',function(e){` +
    `if(e.key!=='Enter')return;var b=document.activeElement;` +
    `if(!b||!b.classList||!b.classList.contains('xp-desktop-icon'))return;` +
    `var s=b.getAttribute('data-system-id');if(s){openSystem(s);return;}` +
    `if(b.classList.contains('xp-desktop-icon-player')){openPlayer();return;}` +
    `openApp(map[b.getAttribute('data-app-id')]);});` +
    `document.addEventListener('click',function(e){` +
    `var s=e.target.closest?e.target.closest('.xp-desktop-icon-system'):null;` +
    `if(s)openSystem(s.getAttribute('data-system-id'));});` +
    /* 桌面交互增强：拖动排序 + 右键菜单（打开/删除/刷新）。仅在工具页桌面生效。 */
    `var grid=document.querySelector('.xp-desktop-icons');` +
    `var dragEl=null;` +
    `if(grid){` +
    `var allIcons=grid.querySelectorAll('.xp-desktop-icon');` +
    `for(var ai=0;ai<allIcons.length;ai++)allIcons[ai].draggable=true;` +
    `grid.addEventListener('dragstart',function(e){var b=e.target.closest('.xp-desktop-icon');` +
    `if(b){dragEl=b;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain','')}catch(_){}}});` +
    `grid.addEventListener('dragover',function(e){var b=e.target.closest('.xp-desktop-icon');` +
    `if(b&&dragEl&&b!==dragEl){e.preventDefault();var r=b.getBoundingClientRect();` +
    `var before=(e.clientX<r.left+r.width/2);grid.insertBefore(dragEl,before?b:b.nextSibling);}});` +
    `grid.addEventListener('dragend',function(){dragEl=null;});` +
    `var menu=document.createElement('div');menu.className='xp-desktop-menu';menu.hidden=true;document.body.appendChild(menu);` +
    `grid.addEventListener('contextmenu',function(e){var b=e.target.closest('.xp-desktop-icon');` +
    `if(!b)return;e.preventDefault();var key=b.getAttribute('data-app-id');` +
    `var sys=b.getAttribute('data-system-id');` +
    `menu.innerHTML='';` +
    `function item(label,fn){var x=document.createElement('button');x.type='button';x.className='xp-desktop-menu-item';x.textContent=label;` +
    `x.addEventListener('click',function(){fn();menu.hidden=true;});menu.appendChild(x);}` +
    /* 站主要求②：回收站是系统功能，不可删除；我的电脑仍可删除（触发关机）。 */
    `if(sys){item('打开',function(){openSystem(sys);});` +
    `if(sys!=='bin')item('删除',function(){toBin(sys,true);});}` +
    `else if(b.classList.contains('xp-desktop-icon-player')){` +
    `item('打开',function(){openPlayer();});item('删除',function(){toBin('player',false);});}` +
    /* 2026-12-21：未实装工具不提供「打开」（点了没反应是坏体验），但保留桌面管理
       性质的删除/刷新（用户仍可整理桌面图标）。 */
    `else if(key){var d=map[key];if(d&&d.online)item('打开',function(){openApp(d);});item('删除',function(){toBin(key,false);});}` +
    `item('刷新',function(){menu.hidden=true;});menu.hidden=false;` +
    `menu.style.left=Math.min(e.clientX,window.innerWidth-160)+'px';` +
    `menu.style.top=Math.min(e.clientY,window.innerHeight-120)+'px';});` +
    `document.addEventListener('click',function(e){if(menu&&!menu.hidden&&!menu.contains(e.target))menu.hidden=true;});` +
    `}` +
    /* 随心一听弹窗：把隐藏宿主 .xp-music-slot 整个搬进窗口 body，
       同一份 DOM/ID，不复制、不重新 initPlayer（避免重复 APlayer 实例）。
       关闭时搬回隐藏宿主——close 按钮 / 任务栏 chip / Esc 都走 MutationObserver。 */
    `var playerBtn=document.querySelector('.xp-desktop-icon-player');` +
    /* .xp-player-host 在本脚本之后才解析，不能在 parse 期取，改到打开时再查。 */
    `var TIMEOUT_ID='xp-player-popup';` +
    `var playerSlot=null;  /* 记住播放器节点：窗口关闭时整块被 remove，querySelector 找不到已脱离文档的节点 */` +
    `function openPlayer(){` +
    `var playerHost=document.querySelector('.xp-player-host');` +
    `if(!window.XPWindowManager||!playerHost)return;` +
    `var slot=playerHost.querySelector('.xp-music-slot')||playerSlot;` +
    `if(!slot)return;` +
    `playerSlot=slot;` +
    `var body='<div class="xp-ttp" id="xp-ttp-body"></div>';` +
    `var win=window.XPWindowManager.open({id:TIMEOUT_ID,title:'随心一听',icon:'icon-cd',` +
    `html:body,width:560,height:520,className:'xp-player-window'});` +
    `if(!win||!win.el)return;` +
    `var mount=win.el.querySelector('#xp-ttp-body');` +
    `if(mount)mount.appendChild(slot);` +
    `if(window.__XP_RENDER_PLAYLIST__)window.__XP_RENDER_PLAYLIST__();` +
    `}` +
    `function returnPlayer(){` +
    `if(document.querySelector('[data-xp-window-id="'+TIMEOUT_ID+'"]'))return;` +
    `var playerHost=document.querySelector('.xp-player-host');` +
    `if(playerSlot&&playerHost){playerHost.appendChild(playerSlot);playerSlot=null;}` +
    `}` +
    `if(playerBtn){` +
    `playerBtn.addEventListener('click',openPlayer);` +
    `playerBtn.addEventListener('dblclick',function(e){e.stopPropagation();openPlayer();});` +
    `}` +
    `document.addEventListener('keydown',function(e){` +
    `if(e.key==='Enter'&&document.activeElement===playerBtn)openPlayer();});` +
    `var winParent=document.body;` +
    `new MutationObserver(function(){` +
    `if(!document.querySelector('[data-xp-window-id="'+TIMEOUT_ID+'"]'))returnPlayer();` +
    `}).observe(winParent,{childList:true,subtree:true});` +
    /* 便签关闭/恢复统一由 /js/xp-win-actions.js 处理（每页 footer 加载），首页便签同理。 */
    `})();</script>`);
  /* 父级 .app-row 是 flex 容器：裸 <script> 会被当成 flex item 显示出来，
     所以把数据脚注塞进一个隐藏的 <div> 里（display:none 的父元素不参与布局）。 */
  return oneLine(
    `<div class="xp-desktop-data" hidden><script>window.XP_DESKTOP_APPS=${json(payload)};</script></div>` +
    `<div class="xp-desktop-icons">${systemIcons}${icons}${playerIcon}</div>` + script);
}

function workGallery() {
  const posts = workPosts();
  if (!posts.length) return '<p class="xp-empty">这里还没有作品</p>';

  /* 标签统计（用于筛选条）
*/
  const tagCount = {};
  posts.forEach((p) => tagsOf(p).forEach((t) => { tagCount[t] = (tagCount[t] || 0) + 1; }));
  /* 上 allTags() 同一套排序规则：先按作品数，同数再按名字。      第二级不能省 —— 本站 6 个作品标签目前 *数量全是 1**，只按数量排
     等于没排，顺序会退图 Object.keys 的插入序（每次构建都可能变）。
*/
  const tags = Object.keys(tagCount)
    .sort((a, b) => (tagCount[b] - tagCount[a]) || String(a).localeCompare(String(b), 'zh'));

  const pills = tags.map((t) => (
    `<button type="button" class="filter-pill" data-tag="${esc(t)}" aria-pressed="false">${esc(t)} <span class="pill-count">${tagCount[t]}</span></button>`
  )).join('');

  /* 2026-12-17 站主要求取消「原创 / 同人」分区：所有作品按时间倒序一起显示。
     原来一个栏目一个 .work-pane、顶部一条 .work-tabs，现只留一张瀑布流。
     文章的 origin: 字段仍可照写（导入脚本会写），只是不再用来分组或展示。 */
  const sorted = posts.slice()
    .sort((a, b) => (new Date(b.date) - new Date(a.date)) || String(b.path).localeCompare(String(a.path)));

  const toolbar =
    `<div class="work-toolbar">` +
    `<div class="work-filter-bar">` +
    `<span class="filter-label">标签筛选</span>${pills}` +
    `<label class="filter-block"><input type="checkbox" id="work-block-mode"> 屏蔽模式</label>` +
    `<button type="button" class="filter-clear" id="work-filter-clear">清除筛选</button>` +
    `</div>` +
    `<p class="filter-status" id="work-filter-status" role="status" aria-live="polite">共 ${posts.length} 件作品</p>` +
    `</div>`;

  const script = oneLine(
    `<script>(function(){` +
    `var root=document.querySelector('.work-gallery');if(!root)return;` +
    `var cards=root.querySelectorAll('.work-card');` +
    `var pills=root.querySelectorAll('.filter-pill');` +
    `var mode=root.querySelector('#work-block-mode');` +
    `var clearBtn=root.querySelector('#work-filter-clear');` +
    `var status=root.querySelector('#work-filter-status');` +
    `var activeTags=[];` +
    `function apply(){` +
    `var shown=0;var blocked=(mode&&mode.checked);` +
    `for(var i=0;i<cards.length;i++){var c=cards[i];var list=(c.getAttribute('data-tags')||'').split(' ').filter(Boolean);` +
    `var hit=activeTags.length===0?false:activeTags.some(function(t){return list.indexOf(t)>=0;});` +
    `var hide=activeTags.length===0?false:(blocked?hit:!hit);` +
    `c.hidden=hide;if(!hide)shown++;}` +
    `if(status){status.textContent=activeTags.length===0?('共 '+cards.length+' 件作品'):((blocked?'已屏蔽':'只看')+'「'+activeTags.join('、')+'」：'+shown+' 件');}` +
    `}` +
    `for(var i=0;i<pills.length;i++){(function(btn){btn.addEventListener('click',function(){` +
    `var t=btn.getAttribute('data-tag');var idx=activeTags.indexOf(t);` +
    `if(idx>=0){activeTags.splice(idx,1);btn.classList.remove('is-active');btn.setAttribute('aria-pressed','false');}` +
    `else{activeTags.push(t);btn.classList.add('is-active');btn.setAttribute('aria-pressed','true');}` +
    `apply();});})(pills[i]);}` +
    `if(mode){mode.addEventListener('change',apply);}` +
    `if(clearBtn){clearBtn.addEventListener('click',function(){activeTags=[];` +
    `for(var i=0;i<pills.length;i++){pills[i].classList.remove('is-active');pills[i].setAttribute('aria-pressed','false');}` +
    `if(mode){mode.checked=false;}apply();});}` +
    `root.addEventListener('click',function(ev){` +
    `var tagBtn=ev.target.closest?ev.target.closest('.work-tag'):null;` +
    `if(tagBtn){var t=tagBtn.getAttribute('data-tag');` +
    `for(var i=0;i<pills.length;i++){if(pills[i].getAttribute('data-tag')===t){pills[i].click();break;}}return;}` +
    `});` +
    `apply();` +   /* 首次也走一遍：让状态栏数字与实际件数一致 */
    `})();</script>`
  );

  const viewer = oneLine(
    `<script>window.XP_WORK_VIEWER=${json(workViewerPayload())};</script>` + workViewerScript());
  return oneLine(`<div class="work-gallery">${toolbar}<div class="work-grid">${sorted.map(workCardHtml).join('')}</div></div>` + script + viewer);
}

/* ---------------------------------------------------------------- 友链页（/links/） */
/* 数据真源是 source/_data/friends.yml：friends 列表 + ads.right / ads.bottom 广告位。
   设计约定：
     · 图标本地缓存 —— 卡片优先用 source/images/friends/ 下由
       tools/fetch/fetch-friend-icons.py 下载好的文件；没有缓存就渲染「首字母」方块，
       页面运行时不请求任何第三方 favicon 域名。
     · 先不分组 —— friends 列表按 yml 顺序整批出卡片；group 字段先留着不显示。
     · 申请友链区块 —— 读 profile.yml 的网名/头像/简介和 _config.yml 的 url，
       生成一段可直接复制的模板，避免在两个文件里重复写站点信息。
*/
const FRIEND_ICON_EXTS = ['.ico', '.png', '.svg', '.jpg', '.jpeg', '.webp', '.gif'];

/* 与 tools/fetch/fetch-friend-icons.py 的 slugify() 同一算法：
   取主机名小写，非 [a-z0-9] 折成 '-'，去首尾 '-'。 */
function friendSlug(rawUrl) {
  let host = '';
  try { host = new URL(String(rawUrl || '')).hostname.toLowerCase(); } catch (e) { host = ''; }
  const s = host.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return s || 'friend';
}

function friendList() {
  const raw = dataFile('friends');
  const list = raw && !Array.isArray(raw) && Array.isArray(raw.friends) ? raw.friends : [];
  return list.filter((f) => f && f.name && f.url);
}

/* 返回可用的本地图标路径：yml 里显式写了站内路径就直接用（存在才用），
   否则按 slug 在 source/images/friends/ 下找下载脚本缓存下来的文件。 */
function friendIconSrc(friend) {
  const raw = String(friend.icon || '').trim();
  if (raw && raw.charAt(0) === '/' && !/^https?:/i.test(raw)) {
    const f = path.join(hexo.base_dir, 'source', raw.replace(/^\//, ''));
    return fs.existsSync(f) ? raw : '';
  }
  const stem = friendSlug(friend.url);
  for (const ext of FRIEND_ICON_EXTS) {
    const rel = '/images/friends/' + stem + ext;
    const f = path.join(hexo.base_dir, 'source', 'images', 'friends', stem + ext);
    if (fs.existsSync(f)) return rel;
  }
  return '';
}

function friendCardHtml(friend) {
  const name = String(friend.name || '').trim();
  const url = String(friend.url || '').trim();
  const desc = String(friend.desc || '').trim();
  const src = friendIconSrc(friend);
  /* 首字母兜底：中文取第一个字，英文取首字母大写；不请求任何外部域名。 */
  const initial = (name.charAt(0) || '?').toUpperCase();
  const avatar = src
    ? `<img class="friend-avatar-img" src="${esc(src)}" alt="" loading="lazy" decoding="async" width="40" height="40">`
    : `<span class="friend-avatar-letter" aria-hidden="true">${esc(initial)}</span>`;
  return oneLine(
    `<a class="friend-card" href="${esc(url)}" target="_blank" rel="noopener noreferrer">` +
    `<span class="friend-avatar">${avatar}</span>` +
    `<span class="friend-meta"><strong class="friend-name">${esc(name)}</strong>` +
    (desc ? `<span class="friend-desc">${esc(desc)}</span>` : '') +
    `<span class="friend-domain">${esc(url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</span></span>` +
    `</a>`
  );
}

function friendGallery() {
  const list = friendList();
  if (!list.length) {
    return '<p class="xp-empty"><strong>友链位还空着</strong>在 friends.yml 里填几条，就能在这里看到朋友们的站点。</p>';
  }
  return oneLine(`<div class="friend-grid">${list.map(friendCardHtml).join('')}</div>`);
}

/* 申请友链：用 profile.yml + 站点 url 拼一段可复制的模板。
   站名取网名列表的第一个，头像取 profile.avatar，简介取 tagline，地址为站点 url。 */
function friendApplyHtml() {
  const p = dataFile('profile');
  const prof = p && !Array.isArray(p) ? p : {};
  const names = Array.isArray(prof.names) ? prof.names : (prof.name ? [prof.name] : []);
  const siteName = String((names[0] || hexo.config.author || hexo.config.title || 'Jawoo'));
  const siteUrl = String((hexo.config && hexo.config.url) || '').replace(/\/$/, '');
  const avatar = String(prof.avatar || '').trim();
  const desc = String(prof.tagline || prof.bio || '').trim();
  /* 站主要求（2026-12-21）：站内提交接入 Cloudflare Worker 后端。
     endpoint 从主题配置 friend_apply.endpoint 读；没配就退回 mailto，
     保证后端没部署时表单依旧可用。详见 cloudflare/friend-apply-worker/README.md。 */
  const faCfg = (hexo.theme.config && hexo.theme.config.friend_apply) || {};
  const endpoint = String(faCfg.endpoint || '').trim();
  const template = [
    '- name: ' + siteName,
    '  url: ' + siteUrl,
    (avatar ? '  icon: ' + (/^https?:/i.test(avatar) ? avatar : siteUrl + avatar) : '  icon: # 你的站点图标地址'),
    '  desc: ' + (desc || '一句话介绍你的站点')
  ].join('\n');
  /* 站主要求⑥：站内直接提交友链申请。本站是纯静态站（GitHub Pages）无后端，
     所以用「表单 → mailto 打开访客邮件客户端 + 一键复制兜底」实现站内提交体验；
     收件邮箱取 profile.yml contacts.email 第一项（去「主要：」标签前缀），失败兜底 QQ 邮箱。
     < 转义成 \u003c 防止站名里的字符提前闭合 <script>。 */
  let to = '';
  const contacts = prof.contacts || {};
  const emails = contacts.email;
  if (Array.isArray(emails)) to = String(emails[0] || '');
  else if (typeof emails === 'string') to = emails;
  to = String(to).replace(/^\s*[^:：]*[:：]\s*/, '').trim();
  if (!/^[^@\s]+@[^@\s]+$/.test(to)) to = '2917129582@qq.com';
  const applyCfg = JSON.stringify({
    to: to, siteName: siteName, endpoint: endpoint,
  }).replace(/</g, '\\u003c');
  const hasBackend = endpoint && /^https?:\/\//i.test(endpoint);
  return oneLine(
    `<div class="friend-apply">` +
    `<p>想交换友链？填好下面几项，点「发送申请」即可提交给站长审核${hasBackend ? '（图标、联系邮箱可留空）' : '（会打开你的邮件客户端；图标可留空）'}。</p>` +
    `<form class="friend-apply-form" id="friend-apply-form" autocomplete="off">` +
    `<label class="friend-apply-field"><span>站名</span><input name="name" type="text" required maxlength="40" placeholder="你的站点名称"></label>` +
    `<label class="friend-apply-field"><span>网址</span><input name="url" type="url" required maxlength="300" placeholder="https://..."></label>` +
    `<label class="friend-apply-field"><span>图标（可选）</span><input name="icon" type="text" maxlength="300" placeholder="https://.../favicon.ico"></label>` +
    `<label class="friend-apply-field"><span>简介</span><textarea name="desc" rows="2" maxlength="200" placeholder="一句话介绍你的站点"></textarea></label>` +
    (hasBackend
      ? `<label class="friend-apply-field"><span>联系邮箱（可选）</span><input name="contact" type="email" maxlength="120" placeholder="用于审核结果通知"></label>` +
        `<label class="friend-apply-hp" aria-hidden="true"><span>请勿填写</span><input name="website" type="text" tabindex="-1" autocomplete="off"></label>`
      : '') +
    `<div class="friend-apply-actions">` +
    `<button type="button" class="xp-btn xp-btn-small" id="friend-apply-send">发送申请</button>` +
    `<button type="button" class="xp-btn xp-btn-small" id="friend-apply-copy">复制内容</button>` +
    `</div>` +
    `<p class="friend-apply-status" id="friend-apply-status" aria-live="polite"></p>` +
    `</form>` +
    `<details class="friend-apply-raw"><summary>或手动复制这段模板</summary>` +
    `<pre class="friend-template"><code>${esc(template)}</code></pre></details>` +
    `<script>(function(){var C=${applyCfg};var f=document.getElementById('friend-apply-form');if(!f)return;` +
    `var st=document.getElementById('friend-apply-status');function say(m){if(st)st.textContent=m;}` +
    `function val(n){var el=f.elements[n];return el?String(el.value||'').trim():'';}` +
    `function build(){var nm=val('name'),u=val('url'),ic=val('icon'),de=val('desc');` +
    `if(!nm||!u){say('请填写站名和网址');return null;}` +
    `var subject='友链申请 - '+nm;` +
    `var body='站名：'+nm+'\\n网址：'+u+'\\n图标：'+(ic||'(留空)')+'\\n简介：'+(de||'(未填)')+'\\n\\n来自 '+C.siteName+' 的友链页申请表。';` +
    `return {subject:subject,body:body};}` +
    `var send=document.getElementById('friend-apply-send');` +
    `if(send)send.addEventListener('click',function(){var b=build();if(!b)return;` +
    (hasBackend
      ? `send.disabled=true;say('正在提交…');` +
        `fetch(C.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},` +
        `body:JSON.stringify({name:val('name'),url:val('url'),icon:val('icon'),desc:val('desc'),contact:val('contact'),website:val('website')})})` +
        `.then(function(r){return r.json().catch(function(){return {ok:false,error:'服务器返回异常'};}).then(function(j){return {status:r.status,j:j};});})` +
        `.then(function(x){if(x.j.ok){say('提交成功！站长审核后会联系你。');f.reset();}` +
        `else{say('提交失败：'+(x.j.error||('HTTP '+x.status)));}})` +
        `.catch(function(){say('网络异常，提交失败；请用下方模板手动发送。');})` +
        `.finally(function(){send.disabled=false;});`
      : `say('正在打开邮件客户端…');window.location.href='mailto:'+C.to+'?subject='+encodeURIComponent(b.subject)+'&body='+encodeURIComponent(b.body);`) +
    `});` +
    `var cp=document.getElementById('friend-apply-copy');` +
    `if(cp)cp.addEventListener('click',function(){var b=build();if(!b)return;` +
    `var txt=(C.to?'收件人：'+C.to+'\\n':'')+'主题：'+b.subject+'\\n'+b.body;` +
    `if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(function(){say('已复制，粘贴到邮箱即可');},function(){say('复制失败，请手动选择下方文本');});}` +
    `else{say('当前浏览器不支持自动复制，请手动选择下方文本');}});})();</script>` +
    `<p class="friend-apply-note">${hasBackend
      ? '申请会提交到本站后端，仅站长可见；审核通过后才会显示在友链页。'
      : '本站是静态站点、没有后端，申请通过你的邮件客户端发送；站长邮箱也见首页图标行。'}</p>` +
    `</div>`
  );
}

/* 搞笑广告位：读 friends.yml 的 ads.right / ads.bottom，两条广告条即纯装饰整活。
   image 是可选本地图；文案与 href 都来自 yml，站主后期补素材不用改页面。 */
function friendAdsHtml(which) {
  const raw = dataFile('friends');
  const ads = raw && !Array.isArray(raw) && raw.ads ? raw.ads : {};
  const list = Array.isArray(ads[which]) ? ads[which] : [];
  if (!list.length) return '';
  return oneLine('<div class="friend-ads friend-ads-' + esc(which) + '">' + list.map((ad) => {
    if (!ad || !ad.title) return '';
    const badge = ad.badge ? `<span class="friend-ad-badge">${esc(ad.badge)}</span>` : '';
    const image = ad.image ? `<img class="friend-ad-image" src="${esc(ad.image)}" alt="" loading="lazy">` : '';
    const link = ad.href && ad.link_text
      ? `<a class="xp-btn xp-btn-small friend-ad-link" href="${esc(ad.href)}">${esc(ad.link_text)}</a>` : '';
    return `<div class="friend-ad">` + badge +
      `<h4 class="friend-ad-title">${esc(ad.title)}</h4>` + image +
      `<p class="friend-ad-text">${esc(ad.text || '')}</p>` + link + `</div>`;
  }).join('') + '</div>');
}

/* ---------------------------------------------------------------- 搜索索引 */
/* 生成 /search.json，供首页搜索框在浏览器端匹配（替代原来指同 /blog/?q= 的死链） */
/* 正文转纯文本统一起 stripHtml（见文件下方定义），此处不再各写一份：
   原来这里有个局部 strip()，比 stripHtml 少了解码实体那几行，
   结果搜索索引里的文字带着 &amp; 而卡片摘要里是 &，    同一段内容在站内出现两种写法。
*/
hexo.extend.generator.register('xp-search-index', () => {
  const posts = allPosts().map((p) => ({
    title: p.title,
    url: href(p.path),
    date: fmtDate(p),
    meta: metaOf(p),
    /* 加密文章（front matter 写了 password）不进索引正文：
       2026-10-22 安全审查 —— hexo-blog-encrypt 渲染后 p.content 会被换成密码框，
       实测索引里留下的是 message 那句提示语（「密码是本人生日。」）。        正文本身没漏（密文在页面里），但这条通路全靠插件内部实现撑着，        换个版本就可能把摘要甚至明文带进来。宁可搜不到，也不赌它。        标题/日期/分类照常入索引，所以站内搜索仍能搜到这篇文章的标题。
*/
    /* 正文全文入索引：不截断。
       以前 slice(0,600) 会把 600 字之后的正文丢出索引，中文关键词只要不在每篇开头
       就搜不到（实测「素描」只因为出现在某篇标题+开头才命中）。文章都很短（最大 3.5KB），
       全量索引 < 20KB，传输可忽略。stripHtml 已压空白并 trim，不需要再截。
       加密文章（password）仍不进正文，只保留标题/日期/分类（见上）。
    */
    text: p.password ? '' : stripHtml(p.content)
  }));
  return {
    path: 'search.json',
    data: JSON.stringify({ posts })
  };
});

/* ---------------------------------------------------------------- 站内搜索框 */
/* 搜索框的**标记**只有一个真源（这里），驱动脚本外链成 /js/xp-search.js（下面）。
   首页的「搜索 · 关于本站 · 致谢」窗口和侧栏搜索卡都从这里出。
   以前首页那套是写在 index.md 里的表单 + 50 行内联 <script>，别处要用只能整段复制
   —— 2026-11-07 搜索进侧栏时改成共享组件，顺带消掉了那份拷贝。
   id 用序号保证页内唯一（一页多个搜索框也不打架）；驱动只认 data-xp-search。 */
/* id 不用全局计数器：页面渲染是异步的，计数器到几取决于完成顺序，
   每次构建都不一样 —— 产物 diff 会满屏漂移（2026-11-07 双构建验证抓到的）。
   改成按用途定死：侧栏卡是 -widget，markdown 里的标签是 -box。
   一页出现两个同用途搜索框时 id 会撞，但两种入口（about 窗口 / 侧栏）不会同页。 */
function searchBoxHtml(variant) {
  const id = 'xp-search-input-' + (variant || 'box');
  return oneLine(
    `<form class="xp-search-wrap" role="search" data-xp-search>` +
    `<div class="xp-search-box">` +
    `<label class="xp-sr-only" for="${id}">搜索文章</label>` +
    `<input type="search" class="xp-search-input" id="${id}" placeholder="搜索文章…" autocomplete="off">` +
    `<button class="xp-search-btn" type="submit">搜索</button>` +
    `</div>` +
    /* aria-live="polite"：搜索结果一改就朗读一遍，屏幕阅读器用户才知道「搜到了几条」。
       role="status" 是它的等价写法（隐含 aria-live=polite）。 */
    `<div class="xp-search-results" role="status" aria-live="polite" aria-atomic="true"></div>` +
    `</form>`
  );
}
hexo.extend.helper.register('xp_widget_search', () => widget('站内搜索', searchBoxHtml('widget'), 'xp-widget-search'));
registerTag('xp_search_box', () => searchBoxHtml());

/* 驱动脚本：页面里每个 form[data-xp-search] 各接一套输入/提交事件，索引全站共享一份。
   常量脚本，走 routeJs 外链（同 xp-win-actions 的理由：每页 HTML 少 ~2KB，共享缓存）。 */
const SEARCH_DRIVER = `
/* 站内搜索驱动（构建期由 scripts/xp-content.js 生成，勿手改）。
   索引 /search.json 由 xp-search-index 生成器产出；首次输入时才拉取。 */
(function () {
  'use strict';
  var boxes = Array.prototype.slice.call(document.querySelectorAll('form[data-xp-search]'));
  if (!boxes.length) return;
  var posts = null;
  var loading = false;

  function esc(s) {
    return String(s || '').replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function out(box) { return box.querySelector('.xp-search-results'); }

  function render(box, list, keyword) {
    var o = out(box);
    if (!o) return;
    if (!list.length) {
      o.innerHTML = '<p class="xp-search-hint">没有找到与「' + esc(keyword) + '」相关的文章</p>';
      return;
    }
    var html = '<ul>';
    list.slice(0, 6).forEach(function (p) {
      html += '<li><a href="' + esc(p.url) + '">' + esc(p.title) +
        '<span class="res-meta">' + esc(p.date) + ' · ' + esc(p.meta) + '</span></a></li>';
    });
    o.innerHTML = html + '</ul>';
  }

  /* 有输入的框都重搜一遍：索引加载完成的那一刻，所有正等着结果的框一起出结果。
     （单框时代是回调里只重跑触发的那一个；多框之后偷这个懒会丢结果。） */
  function refreshAll() {
    boxes.forEach(function (b) {
      var i = b.querySelector('.xp-search-input');
      if (i && i.value.trim()) search(b);
    });
  }

  function search(box) {
    var input = box.querySelector('.xp-search-input');
    var o = out(box);
    if (!input || !o) return;
    var raw = input.value.trim();
    var kw = raw.toLowerCase();
    if (!kw) { o.innerHTML = ''; return; }
    if (!posts) {
      if (loading) return;
      loading = true;
      o.innerHTML = '<p class="xp-search-hint">正在加载索引…</p>';
      fetch('/search.json')
        .then(function (r) { return r.json(); })
        .then(function (data) { posts = (data && data.posts) || []; loading = false; refreshAll(); })
        .catch(function () { loading = false; refreshAll('fail'); });
      return;
    }
    var hit = posts.filter(function (p) {
      return (p.title && p.title.toLowerCase().indexOf(kw) >= 0) ||
        (p.text && p.text.toLowerCase().indexOf(kw) >= 0) ||
        (p.meta && p.meta.toLowerCase().indexOf(kw) >= 0);
    });
    render(box, hit, raw);
  }

  boxes.forEach(function (box) {
    var input = box.querySelector('.xp-search-input');
    if (!input) return;
    input.addEventListener('input', function () { search(box); });
    box.addEventListener('submit', function (e) { e.preventDefault(); search(box); });
  });
})();
`;
routeJs(hexo, '/js/xp-search.js', () => SEARCH_DRIVER);

/* 哪页有搜索框，哪页才挂驱动（页面上有 data-xp-search 标记才注入 <script>）。
   放 after_render 而不是模板里：aside 模板和各 md 都可能产出搜索框，
   在一处收口，不用每个调用方记得引脚本。 */
hexo.extend.filter.register('after_render:html', (str) => {
  if (!str || str.indexOf('data-xp-search') < 0 || str.indexOf('/js/xp-search.js') >= 0) return str;
  return str.replace('</body>', withJsVer('<script src="/js/xp-search.js" defer></script>', '/js/xp-search.js') + '\n</body>');
});

/* ---------------------------------------------------------------- 播放器与便签 */
/* 曲目表来源，按优先级：    - source/_data/music.yml 的 tracks（手工填的曲目）
   - source/_data/music-tracks.yml（tools/fetch/fetch-netease.py 从网易云歌单生成）    - 都没有、但有 netease_playlist 时才退回网易云官方外链播放器    （纯列表格式的老写法也兼容） */
function musicData() {
  const raw = dataFile('music') || {};
  const gen = dataFile('music-tracks');
  const genTracks = Array.isArray(gen) ? gen : (gen && Array.isArray(gen.tracks) ? gen.tracks : []);
  const ownTracks = Array.isArray(raw) ? raw : (Array.isArray(raw.tracks) ? raw.tracks : []);
  const tracks = ownTracks.length ? ownTracks : genTracks;
  const id = !Array.isArray(raw) && raw.netease_playlist ? String(raw.netease_playlist).trim() : '';
  return { tracks, netease: tracks.length ? null : (id && id !== '0' ? id : null) };
}

/* 播放器界面上的文案（music.yml 可改）
*/
function musicUi() {
  const raw = dataFile('music') || {};
  const cfg = Array.isArray(raw) ? {} : raw;
  return {
    title: String(cfg.player_title || 'XP-MP4'),
    empty: String(cfg.player_empty_text || '未配置曲目')
  };
}

/* 播放器：同时注册成 tag 和 helper。
   2026-11-04 改造：播放器不再是全站右下角浮层，改成页内组件，按落位两种变体：
     · 竖排卡片（默认）—— 首页便当格 .bento-music、列表页/文章页侧栏首卡
     · 横排一条 bar    —— 单栏页底部（{% xp_music bar %} / xp_music('bar')）
   tag 与 helper 输出的 HTML 完全相同；驱动脚本用 window.__XP_MUSIC_INITED__
   做防御性去重（一页只会放一处）。
   ⚠️ 外观和驱动脚本都**不能**过 oneLine()：驱动脚本里有 // 注释与依赖换行的
   语句，压成一行会把注释后面的代码整段吃掉。
*/
function musicBlock(variant) {
  const { tracks, netease } = musicData();
  const ui = musicUi();
  const shell = playerView.markup(ui.title, variant);
  /* 驱动脚本是常量（不随页面/曲目变化），外链成 /js/xp-music-player.js 共享缓存，      每页 HTML 看 ~20KB；曲目数据 window.XP_MUSIC 仍留内联（页级数据）。
*/
  const driver = '<script src="/js/xp-music-player.js" defer></script>';

  /* 模式 B：网易云歌单 —— 用官方外链播放器 iframe，不加载 APlayer */
  if (netease) {
    const src = '//music.163.com/outchain/player?type=0&id=' + encodeURIComponent(netease) + '&auto=0&height=430';
    return oneLine(
      '<script>window.XP_MUSIC = []; window.XP_MUSIC_EMBED = true;' +
        `window.XP_MUSIC_UI = ${json(ui)};</script>` +
      '<div class="xp-music-embed"><iframe src="' + src + '" width="100%" height="100%" frameborder="0" ' +
      'loading="lazy" title="网易云音乐歌单播放器"></iframe></div>'
    ) + '\n' + shell + '\n' + driver;
  }

  /* 模式 A：自己的曲目 —— 只有真的填了曲目才加载 APlayer（省流量）
*/
  const config = `<script>window.XP_MUSIC = ${json(tracks)};</script>`;
  const assets = tracks.length
    ? '<link rel="stylesheet" href="/vendor/aplayer/APlayer.min.css">' +
      '<script src="/vendor/aplayer/APlayer.min.js"></script>'
    : '';
  return assets + config + '\n' + shell + '\n' + driver;
}
hexo.extend.tag.register('xp_music', (args) => musicBlock(args && args[0]));
hexo.extend.helper.register('xp_music', (variant) => musicBlock(variant));
/* 播放器驱动外链文件（内容见 xp-player.js 的 DRIVER；上面 musicBlock 引用它） */
routeJs(hexo, '/js/xp-music-player.js', () => playerView.driver);

/* 歌词数据（2026-11-05）：构建期抓好、输出成同源 JSON，播放器运行时 fetch。
   为什么不内联进每页 HTML：44 首共 ~38KB 歌词，40 个页面各带一份等于多传
   1.5MB，还得跟着每页 HTML 一起过 gzip。外链之后全站只下一次，且被浏览器缓存。
   为什么不运行时直连网易云：music.163.com/api/song/lyric 没有任何 CORS 头，
   也不支持 JSONP，浏览器侧必被拦。
   数据结构：{ v: 1, lyrics: { "<曲目 id>": "<LRC 原文>" } }
   曲目 id 从 music-tracks.yml 的 url 里取（...outer/url?id=123.mp3）。
   数据文件由 tools/fetch/fetch-lyrics.py 生成（34/44 首有歌词，其余是纯音乐）。 */
function lyricsBundle() {
  const raw = dataFile('music-lyrics');
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.lyrics) ? raw.lyrics : []);
  const map = {};
  const tl = {};
  list.forEach((it) => {
    if (!it || !it.id) return;
    const lrc = String(it.lrc || '').trim();
    if (!lrc) return;
    map[String(it.id)] = lrc;
    const tlrc = String(it.tlrc || '').trim();
    if (tlrc) tl[String(it.id)] = tlrc;
  });
  return JSON.stringify({ v: 2, lyrics: map, tlrc: tl });
}
routeJs(hexo, '/js/xp-lyrics.json', () => lyricsBundle());

/* ---------------------------------------------------------------- 视频 */
/* 两条路，页面里都只写一行标签：
     ② 哔哩哔哩（推荐）：{% xp_bilibili BV1xx411c7mD %}
        视频存在 B 站，不占本站体积、不耗本站流量；代价是封面与清晰度受 B 站控制、要联网。      ② 本地文件：{% xp_video /videos/xxx.mp4 [封面图] %}
        把文件放这 source/videos/，会跟着一起发布。⚠ 大文件不要这么干（见 README.md 第 4 节）。 
   为什么做成标签而不是在文章里手写 <iframe>/<video>，      iframe 必须有 *固定宽高比**，否则要么塌成 150px、要么把 XP 窗口撑破，      这堆样板藏在标签里，页面里就只剩一行（也免得改样式时要翻遍文章）。
*/

const BILI_BV_RE = /BV[0-9A-Za-z]{8,}/;

hexo.extend.tag.register('xp_bilibili', (args) => {
  const raw = String(args[0] || '').trim();
  if (!raw) throw new Error('{% xp_bilibili %} 缺参数：要给 BV 号（或整条视频链接）');
  const bv = (raw.match(BILI_BV_RE) || [])[0];
  if (!bv) throw new Error('{% xp_bilibili %} 认不出 BV 号：' + raw);
  /* 到 P 号：可以用第二个参数写，也可以直接从粘过来的链接里的 ?p=2 读出来 */
  const fromUrl = (raw.match(/[?&]p=(\d+)/) || [])[1];
  const page = String(args[1] || fromUrl || '1').replace(/[^\d]/g, '') || '1';
  const src = '//player.bilibili.com/player.html?bvid=' + bv +
    '&page=' + page + '&autoplay=0&danmaku=0&high_quality=1';
  return oneLine(
    '<div class="xp-embed"><iframe src="' + src + '" title="哔哩哔哩视频 ' + bv + '"' +
    ' loading="lazy" scrolling="no" frameborder="0" allowfullscreen="true"' +
    ' referrerpolicy="no-referrer"></iframe></div>'
  );
});

hexo.extend.tag.register('xp_video', (args) => {
  const src = String(args[0] || '').trim();
  if (!src) throw new Error('{% xp_video %} 缺参数：要给视频路径，例如 /videos/clip.mp4');
  const poster = String(args[1] || '').trim();
  const name = src.split('/').pop();
  /* 本地视频**不写死宽高比**：浏览器读到文件头就知道真实尺寸，写死反而会把竖屏视频压手 */
  return oneLine(
    '<figure class="xp-video"><video controls preload="metadata" playsinline src="' + esc(src) + '"' +
    (poster ? ' poster="' + esc(poster) + '"' : '') + '>' +
    '你的浏览器不支持 video 标签，可以 <a href="' + esc(src) + '">直接下载 ' + esc(name) + '</a>。' +
    '</video></figure>'
  );
});

/* 便签句子：从 source/_data/quotes.yml 读取，供首页脚本轮换 */
hexo.extend.tag.register('xp_quotes', () => {
  const raw = dataFile('quotes');
  const isList = Array.isArray(raw);
  const list = isList ? raw : (raw.quotes || []);
  const rotate = isList ? 0 : (Number(raw.rotate_seconds) || 0);

  /* 句子两侧的符号（想改成别的、或整个去掉，都改 quotes.yml）。      注意：只有「键完全没写」才用默认的「」；写成空字符串 '' 就是真的不要符号。
*/
  const ui = isList ? {} : raw;
  const hasUi = (k) => ui && Object.prototype.hasOwnProperty.call(ui, k);
  const left = hasUi('quote_left') ? String(ui.quote_left) : '「';
  const right = hasUi('quote_right') ? String(ui.quote_right) : '」';

  /* 只输出「数据 + 符号配置」。句子本体那件 HTML 在 source/index.md 里      （那是首页的排版位置，由页面决定）；这里把符号交给前端脚本去写。 
     ⚠️ 这里**故意不再输出**便签元素本身（即页面里那个带 sticky-quote 的 <p>）：
     2026-10 踩过 —— 页面里已经有一个，再输出一个就出现**重复 id**，      getElementById 只会拿到靠前的那个，另一个永远不更新；而且两条
     `.bubble-quote::before` 规则特异性相同、后声明者胜，符号会被空串覆盖，
     结果就是「在 quotes.yml 里改 quote_left/quote_right 完全没反应」。
*/
  return `<script>window.XP_QUOTES = ${json({ rotate, list, left, right })};</script>`;
});

/* ---------------------------------------------------------------- 侧栏 / 卡片 / 索引 片段 */
/* 这些 helper 供主题模板（themes/minimalism/layout/*.ejs）调用。    把「组件长什么样」留在模板里、把「数据是什么」留在这里，
   这样站主改样式不用碰 JS，改数据不用碰模板。
*/

const stripHtml = (html) => String(html || '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ')
  .trim();

/* 统一的侧栏卡片外壳（XP 窗口）    第 4 个参数 id 可选：给了就写到最外层 div 上，用于站内锚点直达
   ， 026-10-22：首页账户卡的「待办」要能点进来，锚点指到 /blog/#xp-todo）。
*/
function widget(title, body, extraClass, id) {
  if (!body) return '';
  return oneLine(
    `<div class="xp-window xp-widget ${extraClass || ''}"${id ? ` id="${id}"` : ''}>` +
    `<div class="xp-window-title"><span class="xp-window-title-text">${esc(title)}</span></div>` +
    `<div class="xp-window-body">${body}</div></div>`
  );
}

/* 卡片摘要：优先用 front matter 的 desc，其次取正文第一段。    不要直接截取整篇正文 —— 会把代码块、小节标题（"作品简介 之类）混进来。 
   加密文章（写了 password）多一层：desc 与正文都取不到时，用 abstract。    为什么需要这一层：加密文章在 *构建产物里的正文是空的 *（正文被换成密码框，
   只剩密文），所以 取正文第一段 这条路走不通，卡片会变成空白摘要。    hexo-blog-encrypt 的 abstract 本来就是给这种情况用的。    优先级仍是 desc 优先 —— 站主要求"标题简介照常显示 ，写了 desc 就用它。
*/
function excerptOf(post, len) {
  if (post.desc) {
    const d = String(post.desc).trim();
    return d.length > len ? d.slice(0, len) + '…' : d;
  }
  if (post.password) {
    const abs = post.abstract;
    if (abs) {
      const a = String(abs).trim();
      return a.length > len ? a.slice(0, len) + '…' : a;
    }
  }
  const html = String(post.content || post.excerpt || '');
  const firstP = html.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
  const text = stripHtml(firstP ? firstP[1] : html);
  return text.length > len ? text.slice(0, len) + '…' : text;
}

/* 字数徽标：卡片流与文章页 .post-info 共用。 */
function wordChip(ctx, post) {
  try {
    const wc = hexo.extend.helper.get('wordcount');
    if (!wc) return '';

    /* ⚠ 加密文章不能用 post.content 统计，        hexo-blog-encrypt 在渲染后把 post.content 换成了密码框那几十个字符，        于是「大烧烤」明明一千多字，卡片上却写。  字」（2026-10-14 站主发现的）。        这类文章改从**源文件**统计，得到的才是真实字数。
*/
    let source = post.content;
    if (post.password && post.source) {
      try {
        const raw = fs.readFileSync(path.join(hexo.source_dir, post.source), 'utf8');
        /* 去掉 front matter（开头两行 --- 之间那段），只统计正文 */
        const m = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
        source = m ? raw.slice(m[0].length) : raw;
      } catch (e) { /* 读不到就退回原逻辑，不要让字数统计把构建搞按 */ }
    }

    const n = wc.call(ctx || {}, source);
    if (!n) return '';
    return `<span class="xp-chip">${n} 字</span>`;
  } catch (err) {
    return '';
  }
}

hexo.extend.helper.register('xp_widget_author', function () {
  const cfg = hexo.config;
  const p = profileData();
  const names = profileNames();
  const name = names[0] || p.name || cfg.author || cfg.title;
  const bio = p.bio || cfg.description || '';
  const avatar = p.avatar || '/images/site-avatar.png';
  /* 头像件 2 倍显示尺寸声是 width/height， 2px × 2 = 144），
     让高分屏拿到足够像素；原来写死的 256 与实除 72px 差太远，
     浏览器要多做一次无谓的降采样（2026-10-14 顺手改掉）。
*/
  const body = oneLine(
    `<div class="xp-aside-author">` +
    `<img src="${esc(avatar)}" alt="${esc(name)}" width="144" height="144" loading="lazy" decoding="async">` +
    `<div class="name">${esc(name)}</div>` +
    `<div class="bio">${esc(bio)}</div>` +
    `<div class="links">` +
    `<a class="xp-btn xp-btn-small" href="/#about">关于本站</a>` +
    `<a class="xp-btn xp-btn-small" href="/works/">作品集</a>` +
    `<a class="xp-btn xp-btn-small" href="/blog/">全部文章</a>` +
    `<a class="xp-btn xp-btn-small" href="/thanks/">致谢</a>` +
    `</div></div>`
  );
  return widget('关于我', body);
});

/* 侧栏「最近文章」和首页「最新文章」、杂谈列表是一个口径：都不显示作品。    排除名单直接说 _config.minimalism.yml 的 index_exclude_categories（唯一真源），
   不要在这里写死 '作品' —— 那边改了分类，这边要跟着变才不会出现
   「列表里没有、侧栏里却有」这种对不上的情况。
*/
hexo.extend.helper.register('xp_widget_recent', (n) => widget('最近文章', recentPosts(n || 6, listExcludeCategories())));
hexo.extend.helper.register('xp_widget_tags', () => widget('标签云', tagCloud()));
hexo.extend.helper.register('xp_widget_stats', () => widget('小站数据', statRows()));
/* 待办窗口带 id="xp-todo"：首页账户卡的「待办」数字链接到 /blog/#xp-todo 直接跳到这里。    动 scroll-margin 让吸顶标题栏不盖住窗口标题（样式见 xp-custom.css）。
*/
hexo.extend.helper.register('xp_widget_todo', (n) => widget('争取在死之前做完', todoMini(n == null ? 5 : n), 'xp-widget-todo', 'xp-todo'));
hexo.extend.helper.register('xp_meta', (post) => metaOf(post));
hexo.extend.helper.register('xp_words', function (post) { return wordChip(this, post); });

/* 两侧装饰图（2026-10-13 数据驱动， 026-10-19 起支持随机纵向位置），    说 _data/decor.yml，每项输出一张固定定位的图。张数不限；yml 缺失或列表为空就什么都不输出。    两种定位模式（可按项混用）：
     · 写了 top:  —— 固定模式，原样输出（老用法不变），      · random: true —— 随机模式：构建期只输出图片清单与展示宽度（        距顶距离由运行时 JS（xp-decor-random.js）在**每次刷新**时随机分配。        层级 z-index:0：背景之上、正文窗口之下（站主指定）。    CSS， xp-decor）只管「宽屏才显示、不挡点击」这些通用规则。
*/
hexo.extend.helper.register('xp_decor', () => {
  let items = [];
  try { items = dataFile('decor').items || []; } catch (e) { items = []; }
  if (!Array.isArray(items) || !items.length) return '';
  const imgs = items.filter((it) => it && it.image).map((it) => {
    const side = it.side === 'right' ? 'right' : 'left';
    const random = it.random === true;
    const top = random ? '' :
      (/^\d+(px|%)$/.test(String(it.top || '')) ? String(it.top) : '120px');
    const width = Math.min(Math.max(Number(it.width) || 160, 40), 400);
    /* 2026-10-17：补 width/height 属性（按图片真实宽高），否则图下载完之前浏览器
       不知道它要占多高，宽屏上会出现一次轻微的内容跳动（CLS）。高宽比按实除        文件取，取不到就按 1:1 估，height 只在 CSS 没定高时起作用，不会改变外观。
*/
    const [w0, h0] = imageSize(it.image, width, width);
    const style = random
      ? `${side}: 10px; width: ${width}px;`
      : `${side}: 10px; top: ${esc(top)}; width: ${width}px;`;
    const cls = random ? 'xp-decor xp-decor-rand' : 'xp-decor';
    return `<img class="${cls}" src="${esc(it.image)}" alt="" aria-hidden="true" loading="lazy" decoding="async" width="${w0}" height="${h0}" style="${style}">`;
  });
  /* 有随机项时才注入随机脚本（defer 外链，全站共享缓存；脚本本体在下面 routeJs） */
  const needRand = items.some((it) => it && it.random === true);
  const randScript = needRand ? '<script src="/js/xp-decor-random.js" defer></script>' : '';
  return oneLine(imgs.join('')) + randScript;
});

/* 随机纵向位置脚本， 026-10-19）：给所有 .xp-decor-rand 每次刷新随机分配 top。    规则：把视口高度均分成 N 段（N=随机图张数，两侧分别算），    每张图领一段再在段内取随机点 —— 保证图与图之间不会叠在一起，
   也不会全部挤到同一屏位置。图片高度未知时按宽度估（宽 160 的方图≈高 160）。
*/
routeJs(hexo, '/js/xp-decor-random.js', () => `
(function () {
  if (window.__XP_DECOR_RAND__) return;
  window.__XP_DECOR_RAND__ = true;
  function place() {
    var imgs = document.querySelectorAll('.xp-decor-rand');
    if (!imgs.length) return;
    var vh = window.innerHeight || 800;
    var bySide = { left: [], right: [] };
    imgs.forEach(function (img) {
      var side = img.style.left ? 'left' : 'right';
      bySide[side].push(img);
    });
    Object.keys(bySide).forEach(function (side) {
      var list = bySide[side];
      if (!list.length) return;
      var seg = vh / list.length;               /* 每张图分到一段 */
      list.forEach(function (img, i) {
        var w = parseFloat(img.style.width) || 160;
        var estH = w * ((img.naturalHeight || 1) / (img.naturalWidth || 1)) || w;
        estH = Math.min(estH, seg);             /* 图比段高就按段高算，留出空隙 */
        var lo = i * seg;
        var hi = (i + 1) * seg - estH;
        img.style.top = Math.floor(lo + Math.random() * Math.max(1, hi - lo)) + 'px';
      });
    });
  }
  place();
  window.addEventListener('resize', place);     /* 转屏/拉窗口重排一次 */
})();`);

/* 窗口按钮交互：min 折叠 / max 全宽切换 / close 隐藏（可恢复，    注入到每个页面 footer，给所有 .xp-window-btn 绑定点击事件。    和播放器解耦——只负责窗口操作，不管音乐。    2026-11 外链化：脚本本体是常量（无页面数据），走 routeJs 输出 /js/xp-win-actions.js）    helper 只留一行 <script src>（defer 加载），每页 HTML 看 ~3.5KB。
*/
routeJs(hexo, '/js/xp-win-actions.js', () => `
(function(){
  if (window.__XP_WIN_ACTIONS__) return;
  window.__XP_WIN_ACTIONS__ = true;

  /* 全站窗口统一补齐右上角三按钮， 026-10-13）：
     模板里没写按钮组的窗口（侧栏卡片、各页面窗口等）在这里一次性补上，
     已经有按钮组的窗口跳过。交互不用逐个绑定 —— 走下面的 document 事件委托，      新插入的按钮天然可用，键目 Enter/Space 也一样。
*/
  (function fillWindowButtons() {
    var MIN = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg>';
    var MAX = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
    var CLOSE = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>';
    document.querySelectorAll('.xp-window').forEach(function (win) {
      var title = win.querySelector('.xp-window-title');
      if (!title || title.querySelector('.xp-window-btns')) return;
      var span = document.createElement('span');
      span.className = 'xp-window-btns';
      span.setAttribute('role', 'group');
      span.setAttribute('aria-label', '窗口操作');
      span.innerHTML =
        '<i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化">' + MIN + '</i>' +
        '<i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化">' + MAX + '</i>' +
        '<i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭">' + CLOSE + '</i>';
      title.appendChild(span);
    });
  })();

  /* close 不再一关了之（2026-10-12 审查新增）：XP 原语义是「关闭直到刷新」，
     误点一次窗口就回不来。现在关闭后在左下角（任务栏上方）留一枚「恢复」chip，      点一下窗口就回来；多关几个就叠几枚，全部恢复后条自动消失（CSS :empty 隐藏）。
*/
  function restoreBar() {
    var bar = document.getElementById('xp-restore-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'xp-restore-bar';
      document.body.appendChild(bar);
    }
    return bar;
  }
  function titleOf(win) {
    var t = win.querySelector('.xp-window-title-text, .xp-window-title');
    return (t && t.textContent || '').trim() || '窗口';
  }
  /* 页面级窗口判定（2026-11-08，随任务栏窗口按钮一起加）：
     只有正文外壳（.content-container）和 404 弹窗（.xp-page-fullwidth 里那扇）
     会在任务栏上留「窗口按钮」；首页便当格小窗、侧栏卡不参与 ——
     最小化它们没有意义，还会把任务栏状态搅乱。 */
  function isPageWin(win) {
    return win.classList.contains('content-container') || !!win.closest('.xp-page-fullwidth');
  }
  /* 窗口状态 → 任务栏项：最小化/已关闭时摘掉 .active（读作「没激活」），
     还原时加回。同时同步 aria-pressed / title（2026-12-17：可点击的最小化入口
     要让读屏和悬停提示都知道当前状态）。任务栏那一格的点击入口在
     xp-taskbar.js 的 taskItemToggle()。 */
  function syncPageWin(win) {
    if (!isPageWin(win)) return;
    var item = document.getElementById('xpTaskbarItem');
    if (!item) return;
    var gone = win.hasAttribute('data-xp-closed') || win.classList.contains('is-minimized');
    item.classList.toggle('active', !gone);
    item.setAttribute('aria-pressed', String(!gone));
    var name = item.getAttribute('data-xp-title') || titleOf(win);
    item.setAttribute('title', name + (gone ? ' · 点击还原窗口' : ' · 点击最小化窗口'));
  }

  /* 最小化 / 还原（2026-12-17）：
     · 最小化：先挂 .xp-min-out（CSS 让非标题栏内容 150ms 淡出 + 轻微下沉），
       150ms 动画 + 20ms 余量后挂 .is-minimized；同时记住此刻 scrollY。
     · 还原：立刻摘 .is-minimized 并挂 .xp-min-in（150ms 淡入），170ms 后
       摘 .xp-min-in，再 scrollTo 回最小化前的位置。
     · reduced-motion：跳过动画，直接切状态。
     · 同一窗口动画进行中再点（连点）直接忽略，避免类名打架。 */
  var MIN_ANIM_MS = 170;
  var minScroll = new WeakMap();
  var minTimer = new WeakMap();
  function reducedMotion() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  function minClear(win) {
    var t = minTimer.get(win);
    if (t) { clearTimeout(t); minTimer.delete(win); }
    win.classList.remove('xp-min-out', 'xp-min-in');
  }
  function minDone(win, minimize) {
    minClear(win);
    win.classList.toggle('is-minimized', !!minimize);
    syncPageWin(win);
    if (!minimize) {
      var y = minScroll.get(win);
      minScroll.delete(win);
      if (typeof y === 'number') {
        var apply = function () {
          try {
            if (reducedMotion()) window.scrollTo(0, y);
            else window.scrollTo({ top: y, behavior: 'smooth' });
          } catch (e) { try { window.scrollTo(0, y); } catch (e2) {} }
        };
        window.requestAnimationFrame(function () { window.setTimeout(apply, 0); });
      }
    }
  }
  function minimizeWithAnim(win, wantMin) {
    if (!win) return;
    if (win.classList.contains('xp-min-out') || win.classList.contains('xp-min-in')) return;
    var minimize = (wantMin === undefined) ? !win.classList.contains('is-minimized') : !!wantMin;
    if (win.hasAttribute('data-xp-closed')) return;
    if (minimize) {
      if (!win.classList.contains('is-minimized')) {
        try { minScroll.set(win, window.scrollY || window.pageYOffset || 0); } catch (e) {}
      }
    }
    if (window.xpBeep) window.xpBeep(minimize ? 'close' : 'open');
    if (reducedMotion()) { minDone(win, minimize); return; }
    if (minimize) {
      win.classList.add('xp-min-out');
      /* 动画挂的是子元素（> *:not(.xp-window-title)），animationend 会冒泡但
         e.target 是子元素 —— 直接按时长收尾更可靠（150ms 动画 + 20ms 余量）。 */
      var t = window.setTimeout(function () { minDone(win, true); }, MIN_ANIM_MS);
      minTimer.set(win, t);
    } else {
      win.classList.remove('is-minimized');
      win.classList.add('xp-min-in');
      syncPageWin(win);
      var t2 = window.setTimeout(function () { minDone(win, false); }, MIN_ANIM_MS);
      minTimer.set(win, t2);
    }
  }
  window.xpMinimizeWindow = minimizeWithAnim;

  function closeWindow(win) {
    if (win.hasAttribute('data-xp-closed')) return;
    win.setAttribute('data-xp-closed', '1');
    syncPageWin(win);
    if (window.xpBeep) window.xpBeep('close');
    var chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'xp-restore-chip';
    var name = titleOf(win);
    /* 2026-11-06：原来写的是 '恢复。' + name + '。' —— 窗口标题本身常带标点
       （「参考过设计与思路的项目」），再补句号会变成两句独立的话，读起来像
       两条不同的提示。改成冒号分隔：'恢复：前端库（…）'。 */
    chip.textContent = '恢复：' + name;
    chip.title = name + ' —— 点击恢复窗口';
    chip.setAttribute('aria-label', '恢复窗口 ' + name);
    chip.addEventListener('click', function () {
      win.removeAttribute('data-xp-closed');
      chip.remove();
      syncPageWin(win);
      if (window.xpBeep) window.xpBeep('open');
    });
    restoreBar().appendChild(chip);
  }

  /* 页面外壳也算一个「窗口」（2026-11-02 修复）：
     归档 / 分类 / 标签 / 独立页面这几页的标题栏是 xp-window-title.ejs 画的，
     外面套的是 .content-container，不是 .xp-window。
     以前点最小化/最大化/关闭三个按钮毫无反应（btn.closest('.xp-window') 找不到就 return）。
     现在找不到 .xp-window 时退回外壳，外壳复用同一套状态类，
     配套样式在 source/_css/03-window.css 的「页面外壳的窗口状态」一节。 */
  function windowOf(btn) {
    var win = btn.closest('.xp-window');
    if (win) return win;
    var title = btn.closest('.xp-window-title');
    if (!title) return null;
    var shell = title.parentElement;
    if (!shell || !shell.classList.contains('content-container')) return null;
    return shell;
  }

  function act(btn) {
    /* data-xp-local = 临时浮层（邮箱弹窗、关机错误窗）的豁免标记，        它们自带关闭逻辑，绝不能进「最小化/恢复 chip」这套常驻窗口流程，
       否则关掉浮层后左下角会冒出一个多余的「恢复」按钮（2026-10-14 实测踩过）。
*/
    if (btn.getAttribute('data-xp-local')) return;
    var win = windowOf(btn);
    if (!win) return;
    var a = btn.getAttribute('data-action');
    if (a === 'min') {
      /* 最小化/还原走统一动画实现（2026-12-17）：见上面 minimizeWithAnim()。
         开合音也在里面（静音/配置门禁在 xpBeep 内部）。 */
      minimizeWithAnim(win);
    }
    else if (a === 'max') win.classList.toggle('is-maximized');
    else if (a === 'close') closeWindow(win);
  }
  document.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('.xp-window-btn') : null;
    if (b) { act(b); return; }
    /* 便签关闭：点右下角卷角隐藏整块 .xp-bubble，并在「左下角恢复条」加一枚 chip 可恢复（2026-12-20 站主要求）。
       用事件委托，首页/工具页便签、以及未来动态插入的便签都天然生效；
       不用 .xp-window-btn 类，避免被上面 act() 误当窗口按钮。 */
    var nc = e.target.closest ? e.target.closest('.xp-note-close') : null;
    if (nc) {
      var note = nc.closest('.xp-bubble');
      if (note && !note.hidden) {
        note.hidden = true;
        if (window.xpBeep) window.xpBeep('close');
        var bar = document.getElementById('xp-restore-bar');
        if (!bar) { bar = document.createElement('div'); bar.id = 'xp-restore-bar'; document.body.appendChild(bar); }
        var chip = document.createElement('button');
        chip.type = 'button'; chip.className = 'xp-restore-chip';
        chip.textContent = '恢复：桌面备忘';
        chip.title = '桌面备忘 —— 点击恢复便签';
        chip.setAttribute('aria-label', '恢复便签 桌面备忘');
        chip.addEventListener('click', function () {
          note.hidden = false; chip.remove();
          if (window.xpBeep) window.xpBeep('open');
        });
        bar.appendChild(chip);
      }
    }
  });
  /* 键盘操作：Enter / Space 触发 */
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var b = document.activeElement;
    if (b && b.classList && b.classList.contains('xp-window-btn')) {
      e.preventDefault(); act(b);
    }
  });

  /* 标题栏拖动窗口（2026-11-09，README 14.1 ① P1-5）。
     为什么用 transform 而不是改 left/top：.xp-window 在便当格里是 grid item，
     改 left/top 得先 position:relative，而 .content-container 本来就用 relative
     做定位基准，混在一起会改包含块语义。transform 不参与 layout，拖走的窗口
     在原位留下空洞 —— 这正是「窗口被挪开」该有的样子，双击即可复位。

     四条硬约束：
       1) 拖动期间必须摘掉 .xp-window 的 transition（transform 0.2s），
          否则每一帧都在插值里，越拖越粘，手感像拉橡皮筋。
       2) 水平整窗留在视口内（越界会让页面长出横向滚动条）；纵向只保证标题栏
          不低于视口底 60px —— 拖出画外就再也抓不回来。
       3) 触屏/无悬停设备直接不挂：拖窗会抢走滚动，而窗口在小屏本来就铺满。
       4) 三个窗口按钮区不参与拖动（e.target.closest('.xp-window-btn') 提前 return）。
     不做位置记忆：刷新回原位才像「页面」，记位置像「桌面」，而这里是前者。 */
  (function dragWindows() {
    if (!window.matchMedia || !window.matchMedia('(hover: hover)').matches) return;

    var DEAD_ZONE = 3;   /* 点标题不产生位移的死区 */
    var zTop = 500;
    var active = null, initRect = null;
    var startX = 0, startY = 0, baseX = 0, baseY = 0, moved = false;

    /* 当前位移从 computed transform 里读，不自己记账 —— 双击复位后账会错 */
    function offsetOf(el) {
      var m = getComputedStyle(el).transform;
      if (!m || m === 'none') return { x: 0, y: 0 };
      var p = m.match(/matrix\(([^)]+)\)/);
      if (!p) return { x: 0, y: 0 };
      var v = p[1].split(',');
      return { x: parseFloat(v[4]) || 0, y: parseFloat(v[5]) || 0 };
    }

    function put(el, x, y) {
      el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    }

    function movable(win) {
      return !!win && !win.classList.contains('is-minimized') &&
        !win.classList.contains('is-maximized');
    }

    document.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('.xp-window-btn')) return;
      var title = t.closest('.xp-window-title');
      if (!title) return;
      var win = title.parentElement;
      if (!movable(win)) return;

      var o = offsetOf(win);
      active = win;
      initRect = win.getBoundingClientRect();
      startX = e.clientX; startY = e.clientY;
      baseX = o.x; baseY = o.y;
      moved = false;
      win.style.transition = 'none';
      win.style.zIndex = ++zTop;
      win.classList.add('is-dragging');
      /* 阻止文本选中与图片拖影；标题栏里没有可交互元素，不会误伤 */
      e.preventDefault();
    });

    document.addEventListener('pointermove', function (e) {
      if (!active) return;
      var dx = e.clientX - startX, dy = e.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < DEAD_ZONE) return;
      moved = true;
      var vw = document.documentElement.clientWidth;
      var vh = document.documentElement.clientHeight;
      /* 水平：整窗留在视口内。原以为「允许半个窗口拖出边界」更像桌面，实测不行 ——
         transform 溢出的部分会计入 scrollable area，页面凭空多出一条横向滚动条，
         整个版面能左右晃（1440 下 scrollWidth 从 1423 涨到 1590）。收益是「更真」，
         代价是整页错位。窗口比视口还宽时（窄屏外壳）maxLeft 取 0，锁死不动也不会溢出。
         垂直：只要求标题栏留 60px 在视口内 —— 整窗约束会让 900px 高的页面外壳
         一步都移不动；多出来的高度只是让页面变长，滚一下就能看全。 */
      var maxLeft = Math.max(0, vw - initRect.width);
      var left = Math.min(Math.max(initRect.left + dx, 0), maxLeft);
      var top = Math.min(Math.max(initRect.top + dy, 0), vh - 60);
      put(active, baseX + (left - initRect.left), baseY + (top - initRect.top));
    });

    function release() {
      if (!active) return;
      active.style.transition = '';
      active.classList.remove('is-dragging');
      active = null; initRect = null; moved = false;
    }
    document.addEventListener('pointerup', release);
    document.addEventListener('pointercancel', release);

    /* 双击标题栏复位。顺带把 zIndex 也清掉，否则复位后还压着别的窗口。 */
    document.addEventListener('dblclick', function (e) {
      var t = e.target;
      if (!t || !t.closest || t.closest('.xp-window-btn')) return;
      var title = t.closest('.xp-window-title');
      if (!title) return;
      var win = title.parentElement;
      if (!movable(win)) return;
      win.style.transform = '';
      win.style.zIndex = '';
    });
  })();
})();
`);
hexo.extend.helper.register('xp_window_actions', () =>
  '<script src="/js/xp-win-actions.js" defer></script>');

hexo.extend.helper.register('xp_widget_browse', () => widget('浏览', oneLine(
  `<div class="quick-nav-grid">` +
  `<a class="nav-tile" href="/blog/"><span>全部文章</span></a>` +
  `<a class="nav-tile" href="/archives/"><span>归档</span></a>` +
  `<a class="nav-tile" href="/tags/"><span>标签</span></a>` +
  `<a class="nav-tile" href="/works/"><span>作品</span></a>` +
  `</div>`
)));

/* ---------------------------------------------------------------- 单栏页的站内导航条
   2026-11-08 补（README 14.1 ②）。背景：
   · 全站的导航入口其实只有两处 —— 底部任务栏的「开始」菜单，和侧栏最后一张
     「浏览」卡（xp_widget_browse）。
   · 单栏页（/works/ /tags/ /categories/ /games/ /thanks/）**没有侧栏**，实测页面内
     指向站内主要目的地的链接数是 0，唯一出口是左下角那个 79×28 的「开始」按钮。
     从搜索引擎落到 /works/ 的人，看完作品就走进死胡同。
   · 为什么不做一条「可见的顶部导航」：XP 的 chrome 就是任务栏，顶部导航条是这套
     视觉隐喻里不存在的东西（主题原有那套隐藏顶栏 11-03 才随瘦身删掉，别再请回来）。
   所以补的是「页面内的出口」，不是「第二条主导航」：条目跟任务栏菜单同序
   （首页/绘画/文字/游戏/归档），末尾补一个索引页（标签）。

   当前页用 aria-current="page" 标出来而不是藏掉 —— 藏掉的话「我在哪」就没了；
   这条链在五个页面上的位置固定，一页少一项反而像漏渲染。 */

/* 条目**与开始菜单同源**（_config.minimalism.yml 的 menu）：菜单加减项，这条自动跟，
   不会出现「开始菜单有了、导航条没有」的两张皮。menu 读取必须发生在渲染时（函数，
   不能是模块加载期的常量）—— 那时主题配置才合并好，同 xp-taskbar.js 的 themeMenu()。
   末尾补一个菜单里没有的索引页（标签），站内找东西常用。
   2026-11-09：分类那一条随 /categories/ 总页一起撤了（分类轴与分区重复，
   见 README 14.3）；分类子页仍可由文章 meta 进入，这里不再单列。 */
function browseItems() {
  const menu = (hexo.theme.config && hexo.theme.config.menu) || {};
  const items = Object.keys(menu)
    .map((k) => menu[k])
    .filter((it) => it && it.url && it.name)
    .map((it) => {
      const url = String(it.url);
      return [url.endsWith('/') || url.includes('.') ? url : url + '/', String(it.name)];
    });
  return items.concat([['/tags/', '标签']]);
}

/* 路由 path（'works/index.html'）→ 目录段（'/works/'）。首页没有目录段，回 '/'。
   只认第一段：标签子页 /tags/xx/ 也归到 '/tags/'，那条链本来就是它的上级。 */
function currentSection(p) {
  const m = String(p || '').match(/^([A-Za-z0-9._-]+)\//);
  return m ? '/' + m[1] + '/' : '/';
}

function browseBarHtml(path) {
  /* path 取不到就当作「没有当前项」，宁可少一条 aria-current，也不要瞎标一个错的。 */
  const cur = path ? currentSection(path) : '';
  const links = browseItems().map(([url, name]) => {
    const isCur = url === cur;
    return `<a class="xp-btn xp-btn-small" href="${url}"` +
      (isCur ? ' aria-current="page"' : '') + `>${name}</a>`;
  });
  /* 前面加一个「前往」标签：这排按钮原来是六个光按钮直接飘在壁纸上，没有容器
     也没有说明，读起来像没做完。加一个引导词后它自己就说得清是干什么的
     （2026-11-08 站主截图反馈「裸按钮」）。 */
  return oneLine(
    `<nav class="xp-browse-bar" aria-label="站内导航"><span class="xp-browse-label">前往</span>${links.join('')}</nav>`
  );
}

hexo.extend.helper.register('xp_browse_bar', function () {
  return browseBarHtml(this.path);
});

/* 同一个标记要从 markdown 页面里写（{% xp_browse_bar %}），所以除了 helper 还要
   注册一个 tag。tag 回调的 this 同样是模板 locals（hexo 用 Reflect.apply 把
   context.ctx 当 this），所以 .path 两个入口都拿得到。 */
hexo.extend.tag.register('xp_browse_bar', function () {
  return browseBarHtml(this && this.path);
});

/* 目录：用 Hexo 自带的 toc helper 生成，class 前缀设成 xp-toc 以复用我们的样式 */
hexo.extend.helper.register('xp_widget_toc', function (content) {
  const tocHelper = hexo.extend.helper.get('toc');
  if (!tocHelper || !content) return '';
  let html = '';
  try {
    html = tocHelper.call(this, content, { list_number: false, max_depth: 3, class: 'xp-toc' });
  } catch (err) {
    return '';
  }
  if (!html || html.indexOf('<li') < 0) return '';
  return widget('目录', html, 'xp-widget-toc');
});

/* 「相关文章」helper（按同分类 / 同标签打分）已按站主要求删除：文章底部只留    上一篇 / 下一篇（按时间的相邻两篇，模板里直接用 page.prev / page.next 渲染）。    想要找回这段逻辑，看 git 历史即可。
*/

/* 置顶 / 加密：文字徽标（2026-11-08 站主截图反馈后重做）。
   旧做法是两枚 16px 的小图（IconPark 图钉 + 挂锁）：在 650px 宽的卡片里被
   margin-left:auto 顶到最右端，离标题 500 多像素，孤零零一个红点/黄块，
   既读不出含义也不像"属性"，读者得靠悬停才知道是什么。
   现在改成标签式徽标「置顶」「加密」：紧跟标题文字，和 .xp-chip 同一套观感
   （2px 圆角、1px 描边、--fs-note 字号），一眼能读；颜色仍借用状态色令牌，
   深色模式自动跟着走，不需要第二套规则的硬编码色值。 */
const pinMark = () => '<span class="xp-mark xp-mark-pin" title="置顶">置顶</span>';

const lockMark = () => '<span class="xp-mark xp-mark-lock" title="需要密码">加密</span>';

/* 一篇文章是否加密（hexo-blog-encrypt 认的就是 front matter 的 password，
*/
const isLocked = (post) => Boolean(post && post.password);

/* 弱口令提醒（2026-10-22 安全审查新增）。    为什么需要：加密参数本身很强（hexo-blog-encrypt 用 PBKDF2-HMAC-SHA256 25 万轮 +
   AES-256-GCM，见 node_modules/hexo-blog-encrypt/src/server/crypto.js:8-14），
   但口令空间太小时这一切都白搭 —— 4 位纯数字只有 1 万种组合，    在消费级显卡上是「秒级」量级。    这里**只提醒、不阻断构建**：站主可能就是想给一篇随手文章设一    「别让路过的人随便看见」级别的锁，那 4 位数字完全够用，不该逼他改。
*/
const WEAK_PW_MIN = 8;
function weakPasswordReason(raw) {
  /* password 可以是 { env: '变量名' } 这种从环境变量读的写法（README 5.1），
     真值在构建期才知道，这里不去碰宽 */
  if (raw && typeof raw === 'object') return '';
  const s = String(raw);
  if (s.length >= WEAK_PW_MIN) return '';
  if (/^\d+$/.test(s)) {
    return '纯数字 ' + s.length + ' 位，只有 ' + Math.pow(10, s.length) + ' 种组合';
  }
  return '只有 ' + s.length + ' 位';
}
hexo.extend.filter.register('after_post_render', (data) => {
  if (!data || !data.password) return;
  const reason = weakPasswordReason(data.password);
  if (!reason) return;
  /* 轮数从 _config.yml 的 encrypt.kdf.iterations 读，别写死 ——      写死的后果是改配置后警告里还印着旧数字（2026-10-22 我就先写死了 250000）      把配置提到 600000 之后那句提示仍然说 250000）。
*/
  const cfg = (hexo.config && hexo.config.encrypt) || {};
  const iter = (cfg.kdf && Number(cfg.kdf.iterations)) || 250000;
  hexo.log.warn('[xp-content] 加密文章「%s」的密码偏弱（%s）。' +
    'PBKDF2 有 %d 轮也挡不住爆破，建议 %d 位以上混合字符。仅提醒，不影响构建。',
    data.title || data.source || '?', reason, iter, WEAK_PW_MIN);
});

/* 加密文章的标签不进入任何索引（2026-11-07）
   ── 问题 ──
   hexo-blog-encrypt 只加密 content；tags 属于 front matter，会被原样写进 Tag 模型
   和 PostTag 关联表。于是「大烧烤」正文锁着，标签「争议话题」照样出现在侧栏标签云、
   /tags/ 索引、它自己的 /tags/争议话题/ 页面、atom/rss 的 <category>、以及列表卡片的
   标签行 —— 锁只锁了正文，标签在外面挂着当线索。
   ── 为什么是 before_generate，不是 before_post_render ──
   tags 的写入发生在 processor 阶段（node_modules/hexo/dist/plugins/processor/post.js
   的 doc.setTags，读的是 front matter 解析出的 data.tags），早于 before_post_render；
   在那个钩子上改 data.tags 已经晚了，关联表早建好了。before_generate 时全站文章都已
   入库、关联表也已建好，这时改才有效。hexo 在跑 before_generate **之前**就 invalidate
   了 locals（hexo/dist/hexo/index.js 的 _generate），所以这里读完再 invalidate 一次，
   generator 拿到的就是改后的数据。
   ── 为什么整篇清空，而不是只清「只被加密文章用」的标签 ──
   共享标签（如「碎碎念」）不能整个删掉 —— 还有公开文章在用。只删独有标签的话，就得
   在这里重算「每个标签是否只剩加密文章」，等于在库里另建一份统计，且和 hexo 自己的
   Tag.length 容易走岔。整篇清空的语义更简单也更好讲：**加密文章的标签完全不参与
   索引与计数**。
   ── 代价（有意的）──
   解锁后的文章页也不显示标签了（page.tags 为空）。静态站里标签一旦进了 HTML 就是公开的，
   「解锁后才显示」需要再拉一次接口，不值得。把 password 去掉就会自动恢复 —— 删密码必然
   改动文件，processor 会重新 setTags。 */
hexo.extend.filter.register('before_generate', async () => {
  const posts = q2a(hexo.database.model('Post').find({}, { lean: false }));
  const locked = [];
  for (const post of posts) {
    if (!post.password) continue;
    /* setTags 是异步的（它可能新建 Tag 记录），必须 await —— 不 await 的话
       generator 可能先跑，读到的还是清空前的关联。 */
    await post.setTags([]);
    locked.push(post.title || post.source);
  }
  if (locked.length) {
    hexo.locals.invalidate();
    hexo.log.info('[xp-content] 加密文章的标签不参与索引：%s', locked.join('、'));
  }
});

/* 加密了就返回锁形图标，否则空字符串 —— 让模板里少写一层判断 */
const lockMarkIf = (post) => (isLocked(post) ? lockMark() : '');

/* ---------------------------------------------------------------- 点赞（本地点赞） */
/* 为什么是「本地点赞」而不是真的计数：
   本站是 GitHub Pages 纯静态站，没有服务端也没有数据库 —— 点赞数这类**需要存储的数据**本站自己存不了。
   三种做法里选了这个：
     · 本地点赞（现在这样）：计数只存在**访客自己的浏览器**（localStorage），
       刷新/重开都还在，但不同设备互不相通，站点管理员也看不到总数。
       好处是零成本、零依赖、不收集任何个人信息、不产生 UGC —— 没有合规负担。
     · 第三方托管（Twikoo / Waline / Gitalk）：才能做到「所有人看到同一个数字」，
       但要部署后端、要按 UGC 的要求做内容管理与备案（详见 README 第 5 节）。
     · 纯展示假数字：不推荐，会骗到你自己。
   ⚠ 以后要换成第三方托管，只需改这个函数 + xp-like-driver 里的两个钩子
     （见下面的 window.XPLikeBackend），页面结构不用动。
*/
function likeBlock(post, opts) {
  if (!post || !post.path) return '';
  const o = opts || {};
  /* 加密文章不加点赞：内容都没读，赞了没意义 */
  if (isLocked(post)) return '';
  const key = likeKey(post);
  const size = o.compact ? 14 : 16;
  return oneLine(
    `<button type="button" class="xp-like${o.compact ? ' xp-like-compact' : ''}" ` +
    `data-like-key="${esc(key)}" aria-pressed="false" title="点赞（存在你自己的浏览器里）">` +
    /* 爱心是两张点阵图（灰心 / 红心），面 .is-liked 切换显示，        不再用 currentColor 描边 —— 点阵图颜色是烘死的。
*/
    `<svg class="xp-like-ico xp-like-ico-off" width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><use href="#icon-like-off"/></svg>` +
    `<svg class="xp-like-ico xp-like-ico-on" width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><use href="#icon-like-on"/></svg>` +
    `<span class="xp-like-count" data-like-count>0</span>` +
    /* 文字标签：卡片是紧凑版（只有爱心+数字），文章页才显示「点起 取消赞」几个字 */
    (o.compact ? '' : '<span class="xp-like-label">点赞</span>') +
    `</button>`
  );
}

/* 点赞的存储键：用文章路径，改标题不会丢赞。
   注意：这里只返回「原始路径」，不加 xp_like: 前缀 ——
   前缀由前台 xp-enhance.js 的 XPLikeBackend 统一加（它存的是
   xp_like:<路径> 和 xp_like_mine:<路径>）。
   2026-11-02 修：以前这里已经拼过一次 xp_like:，前台又拼一次，
   实际存成了 xp_like:xp_like:<路径>，和 xp-enhance.js 的注释对不上。 */
function likeKey(post) {
  return String(post.path || '');
}

hexo.extend.helper.register('xp_like', function (post) { return likeBlock(post); });

/* 文章卡片流（杂谈列表页 / 标签页共用）：封面 + 标题 + 两行摘要 + 徽标。
   标题与置顶/加密徽标放在同一个 flex 行里：标题文字进 .xp-post-card-text，
   徽标紧跟其后（不再用 margin-left:auto 顶到卡片最右端）。 */
hexo.extend.helper.register('xp_post_cards', function (posts) {
  const list = q2a(posts);
  if (!list.length) return '<p class="xp-empty">这里还没有文章</p>';
  const cards = list.map((p) => {
    const cover = p.thumbnail || p.img;
    return oneLine(
      `<a class="xp-post-card" href="${href(p.path)}">` +
      (cover ? `<span class="xp-post-card-cover"><img src="${esc(cover)}" alt="${esc(p.title)}" loading="lazy" decoding="async" width="480" height="320"></span>` : '') +
      `<span class="xp-post-card-body">` +
      `<h2 class="xp-post-card-title"><span class="xp-post-card-text">${esc(p.title)}</span>${p.sticky ? pinMark() : ''}${lockMarkIf(p)}</h2>` +
      `<span class="xp-post-card-excerpt">${esc(excerptOf(p, 96))}</span>` +
      `<span class="xp-post-card-meta">` +
      `<span class="xp-chip">${fmtDate(p)}</span>` +
      `<span class="xp-chip primary">${esc(metaOf(p))}</span>` +
      wordChip(this, p) +
      likeBlock(p, { compact: true }) +
      `</span></span></a>`
    );
  });
  return oneLine(`<div class="xp-card-list">${cards.join('')}</div>`);
});

/* 标签索引页（同时注册成 helper 与 markdown 标签）。
   2026-11-09：分类索引撤了（/categories/ 总页删除，见 README 14.3），
   indexGridHtml 只剩标签一个调用者；countOf 参数留着，将来加别的索引页
   不必再改签名。
*/
function indexGridHtml(items, emptyText, countOf) {
  if (!items.length) return `<p class="xp-empty">${emptyText}</p>`;
  /* countOf 可选：标签用 tagPublicCount（加密文章不算数），分类仍用 length。 */
  const count = countOf || ((t) => t.length);
  const cells = items.map((t) => (
    `<a class="xp-index-item" href="${href(t.path)}"><span class="name">${esc(t.name)}</span>` +
    `<span class="count">${count(t)} 篇</span></a>`
  ));
  return oneLine(`<div class="xp-index-grid">${cells.join('')}</div>`);
}

function tagIndexHtml() {
  return indexGridHtml(allTags(), '还没有标签', tagPublicCount);
}

hexo.extend.helper.register('xp_tag_index', () => tagIndexHtml());
registerTag('xp_tag_index', () => tagIndexHtml());

/* ---------------------------------------------------------------- 身份信息（profile.yml，
*/
/* 名字、介绍、按钮、联系方式都从这里读，页面里只放 {% xp_profile — %} 标签。    支持点号路径，例如 {% xp_profile about.title %}。
*/
function profileData() {
  const raw = dataFile('profile');
  return Array.isArray(raw) ? {} : (raw || {});
}

function profileValue(key) {
  return String(key || '').split('.').reduce((acc, k) => (acc == null ? acc : acc[k]), profileData());
}

/* 胶囊：既支持 { key: works, label: 作品 }（数字由站点统计），
   也支按 { value: "∞", label: 灵感 }，以只 about.chips 里那种纯字符一 */
function profileChips(list) {
  if (!Array.isArray(list) || !list.length) return '';
  return oneLine(list.map((c) => {
    if (typeof c === 'string') {
      return `<span class="meta-chip"><strong>${esc(c)}</strong></span>`;
    }
    const value = c.key ? String(num(c.key)) : String(c.value == null ? '' : c.value);
    return `<span class="meta-chip"><strong>${esc(value)}</strong>${c.label ? ' ' + esc(c.label) : ''}</span>`;
  }).join(''));
}

function profileParagraphs(list) {
  if (!Array.isArray(list) || !list.length) return '';
  return oneLine(list.map((t) => `<p>${esc(t)}</p>`).join(''));
}

/* 首页大标题用的网名：profile.yml 的 names 列表（第一个兼作主名）。    没配 names 就退回旧的单一 name / 站点作者。
*/
function profileNames() {
  const p = profileData();
  const raw = p.names;
  let list = [];
  if (Array.isArray(raw)) list = raw.map((x) => String(x == null ? '' : x).trim()).filter(Boolean);
  else if (raw) list = [String(raw).trim()];
  if (list.length) return list;
  const single = p.name || hexo.config.author || hexo.config.title || '';
  return single ? [String(single).trim()] : [];
}

hexo.extend.tag.register('xp_profile', (args) => {
  const key = args[0];
  if (key === 'name') {
    const list = profileNames();
    return list.length ? esc(list[0]) : '';
  }
  const v = profileValue(key);
  return v == null ? '' : esc(v);
});

/* 首页大标题整体：「 网名> 来了！」；多个网名时附带轮换配置（脚本在页面底部统一处理）。
   抽成具名函数是为了让工具页「我的电脑」弹窗能复用同一份渲染（站主要求①：与首页
   用户账户卡完全相同）。tag 注册仍在下面，行为不变。 */
function profileTitleHtml() {
  const list = profileNames();
  const suffix = profileValue('name_suffix') || '来了，';
  const rotate = Number(profileValue('name_rotate_seconds')) || 0;
  const cfg = (list.length > 1 || rotate > 0)
    ? ` data-names="${esc(JSON.stringify(list))}" data-rotate="${rotate}"`
    : '';
  return oneLine(`<span class="username" id="xpName"${cfg}>${esc(list[0] || '')}</span> ${esc(suffix)}`);
}
hexo.extend.tag.register('xp_profile_title', profileTitleHtml);

/* 段落列表：{% xp_profile_lines intro %} 或 {% xp_profile_lines about.paragraphs %} */
function profileLinesHtml(key) {
  const v = profileValue(key);
  const list = Array.isArray(v) ? v : (v ? [v] : []);
  if (key === 'intro') {
    const tagline = profileValue('tagline');
    if (tagline) list.unshift(tagline);
  }
  return profileParagraphs(list);
}
hexo.extend.tag.register('xp_profile_lines', (args) => profileLinesHtml(args[0] || 'intro'));

hexo.extend.tag.register('xp_profile_chips', (args) => profileChips(profileValue(args[0] || 'chips')));

hexo.extend.tag.register('xp_profile_buttons', () => oneLine(
  (profileData().buttons || [])
    .map((b) => `<a class="xp-btn" href="${esc(b.url || '#')}">${esc(b.text || '')}</a>`)
    .join('')
));

/* 首页图标行：全部改用 scripts/xp-icons.js 的点阵图案（方案全 立体浮雕），
   和标题栏 / 任务栏 / 正文里的图标同一套色板、同一种像素厚度。    以前这里放的是 simple-icons 的单色路径（GitHub / B 站 / X / 微博 / Pixiv 的官文    标志轮廓），那些形状的著作权属于各平台，个人博客长期使用有争议风险；现在改成
   自己画的像素化「品牌联想图形」——一眼认得出是哪个平台，但笔触是原创点阵。    svg 字段只留 symbol 名，真正渲染时由 #icon-social-* 引用 sprite。
*/
const PROFILE_ICONS = {
  github: { label: 'GitHub', glyph: 'icon-social-github' },
  email: { label: '邮箱', glyph: 'icon-social-email' },
  bilibili: { label: '哔哩哔哩', glyph: 'icon-social-bilibili' },
  xiaohongshu: { label: '小红书', glyph: 'icon-social-redbook' },
  x: { label: 'X', glyph: 'icon-social-x' },
  weibo: { label: '微博', glyph: 'icon-social-weibo' },
  pixiv: { label: 'Pixiv', glyph: 'icon-social-pixiv' },
  website: { label: '个人站点', glyph: 'icon-social-web' }
};

/* 缺图案要在构建期就炸，别等到线上渲染出一个空方块 */
for (const k of Object.keys(PROFILE_ICONS)) {
  if (!PIX_GLYPHS[PROFILE_ICONS[k].glyph]) {
    throw new Error(`xp-content: xp-icons.js 里没有图案 "${PROFILE_ICONS[k].glyph}"`);
  }
}

/* 邮箱：支持单个字符串，也支持列表。列表项四种写法都认，      - me@example.com                    纯地址
     - 个人：me@example.com              字符串里带标签（全角/半角冒号都行）      - { 个人: me@example.com }          YAML 映射
     - { label: 个人, address: me@x.com } */
function profileEmails() {
  const raw = (profileData().contacts || {}).email;
  const out = [];
  const push = (label, address) => {
    let a = String(address == null ? '' : address).trim();
    let l = String(label || '').trim();
    if (!l && a) {
      const m = a.match(/^([^:：]{1,14})[:：]\s*(.+)$/);
      if (m) { l = m[1].trim(); a = m[2].trim(); }
    }
    if (a) out.push({ label: l, address: a });
  };
  const pushObject = (obj) => {
    const keys = Object.keys(obj);
    if (obj.address) {                       /* { label: 个人, address: xxx } */
      push(obj.label || '', obj.address);
    } else {                                 /* { 个人: xxx, 工作: yyy } */
      keys.forEach((k) => push(k, obj[k]));
    }
  };
  if (Array.isArray(raw)) {
    raw.forEach((it) => {
      if (typeof it === 'string') push('', it);
      else if (it && typeof it === 'object') pushObject(it);
    });
  } else if (raw && typeof raw === 'object') {
    pushObject(raw);
  } else {
    push('', raw);
  }
  return out;
}

/* 只渲染 profile.yml 里填了地址的平台。    邮箱：只有一个地址时，图标直接就是 mailto 链接；         有多个地址时，点击图标弹出一个列出所有地址的小窗（见 xp-enhance.js）。
*/
function profileIconsHtml() {
  const contacts = profileData().contacts || {};
  const emails = profileEmails();
  const html = Object.keys(PROFILE_ICONS).filter((k) => {
    if (k === 'email') return emails.length > 0;
    /* 用 trim 判空：只填了空格也算没填，否则会渲成一一 href=" " 的死链 */
    return Boolean(String(contacts[k] || '').trim());
  }).map((k) => {
    const icon = PROFILE_ICONS[k];
    if (k === 'email') {
      const tip = emails.length > 1 ? `邮箱（共 ${emails.length} 个，点击查看）` : icon.label;
      return `<a class="profile-icon" href="mailto:${esc(emails[0].address)}" id="xpEmailBtn" ` +
        `aria-haspopup="${emails.length > 1 ? 'dialog' : 'false'}" aria-expanded="false" ` +
        `title="${esc(tip)}" aria-label="${esc(icon.label)}"><svg class="profile-icon-pix" viewBox="0 0 16 16" aria-hidden="true"><use href="#${icon.glyph}"></use></svg></a>`;
    }
    return `<a class="profile-icon" href="${esc(contacts[k])}" target="_blank" rel="noopener" ` +
      `title="${icon.label}" aria-label="${icon.label}"><svg class="profile-icon-pix" viewBox="0 0 16 16" aria-hidden="true"><use href="#${icon.glyph}"></use></svg></a>`;
  });

  /* 多个邮箱时附带一个隐藏的小窗 + 弹出逻辑（定位用 fixed，避免被窗口的 overflow 裁掉）
*/
  if (emails.length > 1) {
    const hint = profileValue('about.contact_desc');
    const items = emails.map((e) => (
      `<a class="pop-email" href="mailto:${esc(e.address)}">` +
      (e.label ? `<span class="email-label">${esc(e.label)}</span>` : '') +
      `<span class="email-address">${esc(e.address)}</span></a>`
    ));
    html.push(
      /* 弹窗直接用 *站点标准窗口结构**，
xp-window / .xp-window-title / .xp-window-btn），
         2026-10-14 站主要求与全站统一 —— 原来自绘的细标题标 + 小红叉已废弃。          ⚠ 关闭按钮**不带 data-action**，但带 data-xp-local="1"，            页面里有个通用窗口处理器会拦截所有 .xp-window-btn（做最小化/恢复那套），
           弹窗是临时浮层，不能被它接管 —— data-xp-local 就是给它的豁免标计            （错误弹窗踩过同一个坑，见 xp-taskbar.js）。
*/
      `<div class="profile-email-pop xp-window" id="xpEmailPop" role="dialog" aria-label="邮箱地址" hidden>` +
      `<div class="xp-window-title"><span class="xp-window-title-text">邮箱</span>` +
      `<span class="xp-window-btns"><i class="pop-close xp-window-btn close" data-action="close" data-xp-local="1" role="button" tabindex="0" aria-label="关闭">` +
      `<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg></i></span></div>` +
      `<div class="pop-body">` +
      (hint ? `<p class="pop-hint">${esc(hint)}</p>` : '') +
      items.join('') +
      `</div></div>`
    );
    html.push(oneLine(
      '<script>(function(){' +
      'var b=document.getElementById("xpEmailBtn"),p=document.getElementById("xpEmailPop");' +
      'if(!b||!p)return;' +
      'function place(){var r=b.getBoundingClientRect(),w=p.offsetWidth,h=p.offsetHeight;' +
      'var l=Math.max(8,Math.min(r.left,window.innerWidth-w-8)),t=r.bottom+8;' +
      'if(t+h>window.innerHeight-8)t=Math.max(8,r.top-h-8);' +
      'p.style.left=l+"px";p.style.top=t+"px";}' +
      'function close(){p.hidden=true;b.setAttribute("aria-expanded","false");}' +
      'function open(){p.hidden=false;b.setAttribute("aria-expanded","true");place();}' +
      'b.addEventListener("click",function(e){if(p.hidden){e.preventDefault();open();}else{close();}});' +
      'document.addEventListener("click",function(e){if(p.hidden)return;' +
      'if(b.contains(e.target)||p.contains(e.target))return;close();});' +
      'document.addEventListener("keydown",function(e){if(e.key==="Escape")close();});' +
      'var c=p.querySelector(".pop-close");if(c)c.addEventListener("click",close);' +
      /* 滚动/改窗口大小时跟着按钮走，而不是关掉（避免误触发的 scroll 事件把弹窗吞掉） */
      'window.addEventListener("scroll",function(){if(!p.hidden)place();},{passive:true});' +
      'window.addEventListener("resize",function(){if(!p.hidden)place();});' +
      '})();</script>'
    ));
  }

  return oneLine(html.join(''));
}
hexo.extend.tag.register('xp_profile_icons', profileIconsHtml);

/* ---------------------------------------------------------------- 相关文章（2026-11-05） */
/* 按「共享分类 / 共享标签」打分，取前 N 篇。
   ── 为什么这么打分 ──
   · 分类比标签权威：一篇文归到哪一类是站主主动划分的，标签往往是随手打的，
     所以同一分类 +3 分、同一标签 +2 分。
   · 排序第二关键字是「更新时间更近」，让读者先看到跟当前站内容更同步的文章。
   · 没有任何交集时**不输出**（返回空串），而不是硬推一批无关文章 —— 本站
     一共只有 10 篇，强行凑数会把「陶罐素描」推给「关于平台的迷思」。
   ── 和「上一篇 / 下一篇」的分工 ──
   上/下篇是时间轴上相邻的两篇（写死的线性顺序）；这里是内容上相关但可能
   隔很远的几篇。两者互补，所以放在 .post-nav 之后。 */
function relatedPosts(page, limit) {
  const n = Math.max(1, Math.min(6, parseInt(limit, 10) || 3));
  if (!page || !page.path) return '';

  const tagKey = (t) => String((t && (t.name || t)) || '').trim();
  const catKey = (c) => String((c && (c.name || c)) || '').trim();

  /* 当前页的分类名 / 标签名各做一份 Set，后面 O(1) 查 */
  const myTags = new Set((page.tags ? page.tags.toArray() : []).map(tagKey).filter(Boolean));
  const myCats = new Set((page.categories ? page.categories.toArray() : []).map(catKey).filter(Boolean));

  /* 一篇都没有标签也没有分类时，怎么算都不相关 */
  if (!myTags.size && !myCats.size) return '';

  const scored = [];
  hexo.locals.get('posts').forEach((p) => {
    if (p.path === page.path) return;                 /* 排除自己 */
    if (p.draft) return;
    let score = 0;
    (p.categories ? p.categories.toArray() : []).forEach((c) => {
      if (myCats.has(catKey(c))) score += 3;
    });
    (p.tags ? p.tags.toArray() : []).forEach((t) => {
      if (myTags.has(tagKey(t))) score += 2;
    });
    if (score > 0) scored.push({ post: p, score });
  });

  if (!scored.length) return '';

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return new Date(b.post.date) - new Date(a.post.date);
  });

  const items = scored.slice(0, n).map((it) => {
    const p = it.post;
    /* 加密文章给个锁提示，别让读者点进去才发现要密码。
       ★ 2026-11-08：原来这里用 sprite 里的小金锁（#icon-lock），是列表页那套
         旧图标；同一批改造里「置顶/加密」已经统一成 .xp-mark 文字徽标，
         站主截图指出此处仍是旧图 —— 换成同一枚徽标，全站加密标记只有一种长相。
         徽标放在链接**内部**：点标题和点徽标是同一个动作，不用把点击区切成两块。 */
    const lock = p.password
      ? '<span class="xp-mark xp-mark-lock" title="需要密码">加密</span>'
      : '';
    /* ⚠ 这里不能用模板的 date() 辅助函数：Hexo 把 date 注入 EJS 的 locals，
       但 scripts/ 下的 IIFE 作用域里根本没有它（本文件自己只有 href/esc/json/
       oneLine 四个小工具）。所以用一个最小的本地格式化，只输出 YYYY-MM-DD ——
       相关文章列表里日期只是配菜，不需要站主配的 date_format 那么花。 */
    const d = fmtDay(p.date);
    return oneLine(
      `<li><a class="post-related-link" href="${esc(href(p.path))}">${esc(p.title || '(无标题)')}${lock}</a>` +
      `<span class="post-related-date">${esc(d)}</span></li>`
    );
  });

  return oneLine(
    '<section class="post-related" aria-labelledby="xp-related-title">' +
    '<h2 class="post-related-title" id="xp-related-title">相关文章</h2>' +
    '<ul class="post-related-list">' + items.join('') + '</ul>' +
    '</section>'
  );
}

/* YYYY-MM-DD（本地时区）。日期存在是 moment 对象，不存在就返回空串。 */
function fmtDay(d) {
  if (!d) return '';
  const t = d instanceof Date ? d : new Date(d);
  if (isNaN(t.getTime())) return '';
  const p2 = (n) => (n < 10 ? '0' + n : String(n));
  return t.getFullYear() + '-' + p2(t.getMonth() + 1) + '-' + p2(t.getDate());
}

/* ---------------------------------------------------------------- 注册 */
function registerTag(name, fn) {
  hexo.extend.tag.register(name, function (args) {
    return fn(args || []);
  });
}

registerTag('xp_num', (args) => String(num(args[0])));
registerTag('xp_stat_rows', () => statRows());
registerTag('xp_recent_posts', (args) => {
  const limit = parseInt(args[0], 10) || 4;
  const exclude = String(args[1] || '').replace(/^exclude=/, '');
  return recentPosts(limit, exclude || null);
});
registerTag('xp_recent_works', (args) => recentWorks(parseInt(args[0], 10) || 3));
registerTag('xp_tag_cloud', () => tagCloud());
registerTag('xp_todo', (args) => todoMini(parseInt(args[0], 10) || 4));
/* {% xp_related %} / {% xp_related 4 %} —— 文章页底部「相关文章」（默认 3 篇）。
   ⚠ 只能在文章页用：它要读当前页的 categories / tags，别的页面调会返回空串。 */
hexo.extend.helper.register('xp_related', function (limit) {
  return relatedPosts(this.page, limit);
});
/* {% xp_apps game %} 仍是"只要卡片"（老写法）；{% xp_apps pane game %} 才出一整块窗口 */
registerTag('xp_apps', (args) => {
  const a = (args || []).map((s) => String(s).trim());
  if (a[0] === 'pane') return appsPane(a[1], a[2] === 'tools' ? 'tools' : 'games');
  if (a[0] === 'cards') return appsCards(a[1]);
  return appsCards(a[0]);
});
registerTag('xp_work_gallery', () => workGallery());
/* {% xp_desktop_apps %} —— 工具页：apps.yml 里的应用变成 XP 桌面图标 */
registerTag('xp_desktop_apps', () => desktopAppsHtml());
/* {% xp_wip %} —— 作品页「创作中」窗口的内容（source/_data/works.yml 的 wip）。
   空列表时输出原占位，所以模板里不需要写两套。 */
registerTag('xp_wip', () => wipBlock());
/* 友链页（/links/）：卡片墙 / 申请模板 / 搞笑广告位（right 竖排、bottom 横排）。
   数据都在 source/_data/friends.yml，站主改 yml 即可，不用动页面或脚本。 */
registerTag('xp_friend_gallery', () => friendGallery());
registerTag('xp_friend_apply', () => friendApplyHtml());
registerTag('xp_friend_ads', (args) => friendAdsHtml(String(args[0] || 'right')));

/* 文章页标题栏右侧的装饰按钮（`_ ▣ ×`）——模板里用 xp_bullet() 取。    （这里原来还注册过一一 xp_todo_mini：待办窗口改用 index.ejs 直接谢 xp_widget_todo()
     之后它就没有调用方了，已删。） */
hexo.extend.helper.register('xp_bullet', () => BULLET);
hexo.extend.helper.register('xp_num_of', (key) => num(key));
