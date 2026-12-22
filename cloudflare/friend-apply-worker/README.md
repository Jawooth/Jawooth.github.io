# 友链申请后端（Cloudflare Worker）部署说明

给静态站加一个真正的「友链申请」提交端点。访客在 `/links/` 填表 → POST 到本 Worker →
存进 KV → 可选邮件通知你 → **你审核后手工写进 `source/_data/friends.yml`**（友链不自动上线，防垃圾）。

和现有 Twikoo 评论后端**共用 `comment.jawooth.de5.net` 域名**，但用更具体的路由
`/friend-apply/*` 区分；Cloudflare「路由最具体者优先」，所以不会抢 Twikoo 的评论请求。

---

## 一、准备工作（你在 Cloudflare 面板 + 本机做）

### 1. 建 KV 命名空间
Cloudflare 面板 → **Workers & Pages → KV → Create namespace**，建两个（生产 + 预览）：
- `friend-apply-kv`
- `friend-apply-kv-preview`

记下各自的 **Namespace ID**。

### 2. 装 wrangler 并登录
```bash
cd cloudflare/friend-apply-worker
npm install -g wrangler
npx wrangler login        # 浏览器授权你的 Cloudflare 账户
```

### 3. 回填配置
编辑 `wrangler.toml`：
- 把 `[[kv_namespaces]]` 的 `id` / `preview_id` 换成第 1 步的 Namespace ID；
- 把 `[[routes]]` 的 `zone_id` 换成 `jawooth.de5.net` 这个 zone 的 ID
  （Cloudflare 面板 → 该站点 → 右侧 Overview 底部可见）；
- 确认 `ALLOWED_ORIGINS` 含你的站点正式域名（默认已填 `https://jawooth.de5.net`）。

### 4. 设置密钥（不写进文件，避免泄露）
```bash
npx wrangler secret put ADMIN_TOKEN       # 必填：拉审核列表用的令牌，自己设一个长随机串
npx wrangler secret put RESEND_API_KEY    # 可选：Resend 邮件通知 API key（不配就跳过发信）
npx wrangler secret put NOTIFY_EMAIL      # 可选：通知收件邮箱（与上一条一起配才生效）
```
> 邮件通知是可选的：不配 Resend 也能正常收申请，只是没有邮件提醒，
> 需要你主动去 `/friend-apply/list` 看。想省事又没 Resend 账号，可跳过这三条里的后两条。

### 5. 本地调试（可选，先验证再上线）
```bash
npx wrangler dev
# 另开终端测：
curl -X POST http://127.0.0.1:8787/friend-apply \
  -H 'Content-Type: application/json' \
  -d '{"name":"测试站","url":"https://example.com","desc":"测试"}'
# 应返回 {"ok":true,"id":"..."}
curl http://127.0.0.1:8787/friend-apply/health
```

### 6. 部署
```bash
npx wrangler deploy
```
部署成功后，路由 `comment.jawooth.de5.net/friend-apply/*` 就指向本 Worker。

### 7. 打开站点表单
编辑仓库根目录 `_config.minimalism.yml` 末尾：
```yaml
friend_apply:
  endpoint: https://comment.jawooth.de5.net/friend-apply
```
然后正常重建发布（双击「1 开始使用.cmd」→ 2 本地看 / 3 发布，或 push 走 CI）。
**这一步很重要**：不填 endpoint，表单会自动退回 mailto 模式。

---

## 二、审核流程（你日常要做的事）

### 看申请列表
浏览器直接打开会有 401（列表接口只认 `X-Admin-Token` 请求头，不再接受网址里的 `?token=`，避免令牌留在浏览器历史、日志和聊天记录里）。
在终端里带请求头查看（把 `<你的ADMIN_TOKEN>` 换成你设的令牌；令牌只存在 Cloudflare 的 secret 里，不要写进文件或网址）：
```bash
curl -H "X-Admin-Token: <你的ADMIN_TOKEN>" https://comment.jawooth.de5.net/friend-apply/list
```
返回 JSON，按时间倒序列出所有申请（`status` 目前都是 `pending`）。

### 通过一条
1. 在列表里核对 `name` / `url` / `icon` / `desc`；
2. 手工把条目加进 `source/_data/friends.yml` 的 `friends:` 列表：
   ```yaml
   friends:
     - name: 对方站名
       url: https://对方网址
       icon: https://对方图标        # 或留空用首字母兜底
       desc: 一句话简介
   ```
3. 重建发布，对方就出现在友链页了。

### 拒绝 / 清理
KV 里每条申请键是 `apply:<uuid>`。暂时没做「一键删除」端点；要清理可在
Cloudflare 面板 KV 里删对应键，或以后加个 `/friend-apply/reject` 端点（按需）。
申请有 60 秒冷却、每 IP 每天 5 条上限、蜜罐字段反垃圾，正常不会被灌爆。

---

## 三、端到端自检清单

- [ ] `curl https://comment.jawooth.de5.net/friend-apply/health` 返回 `{"ok":true,...}`
- [ ] `/links/` 表单有「联系邮箱」字段（说明 endpoint 生效，不是 mailto 兜底）
- [ ] 填表提交 → 提示「提交成功」，KV 里多一条 `apply:` 记录
- [ ] 带 `X-Admin-Token` 请求头访问 `/friend-apply/list` 能看到刚提交的记录
- [ ] 60 秒内重复提交被拒（429）
- [ ] 配了 Resend 的话，提交后收到通知邮件
- [ ] Twikoo 评论功能不受影响（`/` 路由仍归 Twikoo）

---

## 四、故障排查

| 现象 | 原因 / 处理 |
|---|---|
| 表单还是 mailto 模式 | `_config.minimalism.yml` 的 `friend_apply.endpoint` 没填或没重建 |
| 提交报 CORS 错 | `ALLOWED_ORIGINS` 没含你的站点域名，或改了域名没同步 |
| 提交 401/503（list） | `ADMIN_TOKEN` secret 没设，或 token 不对 |
| 提交成功但没邮件 | Resend 两个 secret 没配齐，或发件人域名未验证 |
| 评论挂了 | 路由配错抢了 `/*`；确认本 Worker 路由是 `/friend-apply/*` 而非 `/*` |
| KV 报错 | wrangler.toml 的 namespace id 没回填，或 KV 没建 |

## 五、协议与致谢
本 Worker 代码为本站自写，无第三方依赖；邮件通知走 Resend（如启用，按其服务条款）。
图标库协议说明见站点 `/thanks/` 页。

---

## 六、部署实况（2026-12-21 已完成）

- 账号 `2917129582@qq.com`，Worker 名 `friend-apply`，当前版本路由见下。
- KV：`friend-apply-kv` = `b3c3f1a8f04342d99b8970421e3488cd`（生产）；
  `friend-apply-kv-preview` = `2363e871318a47389b75fe3b65cb0ae9`（预览）。已回填 `wrangler.toml`。
- `ADMIN_TOKEN` 只保存在 Cloudflare Worker 的 secret 里，本地文件（含 `admin-token.txt`）都已清除；
  丢了或怀疑泄露就在面板重新 `npx wrangler secret put ADMIN_TOKEN` 换一个（并重新部署 Worker）。
- 邮件通知**已启用**：走 Resend，发件人用测试地址 `onboarding@resend.dev`（没有验证域名，
  所以只能发给 Resend 账号所有者本人），收件人 = `NOTIFY_EMAIL`（QQ 邮箱，容易进垃圾箱）。
  secret 为 `RESEND_API_KEY` + `NOTIFY_EMAIL`；`MAIL_FROM` 保持 `wrangler.toml` 里的默认注释即可。

### 踩到的坑：`/friend-apply` 裸路径必须单独一条路由

Cloudflare 路由的 `*` **至少吃掉一个字符**，`comment.jawooth.de5.net/friend-apply/*`
匹配不到不带尾斜杠的 `/friend-apply`，那条请求会被 Twikoo 的 `/*` 接走（返回
`{"code":100,...}` 而不是 `{"ok":true,id}`）。所以 `wrangler.toml` 里挂了两条：

```toml
[[routes]]
pattern = "comment.jawooth.de5.net/friend-apply"     # 裸路径，必须单独一条
zone_id = "611577830f76ffb42209dcf35014ce90"

[[routes]]
pattern = "comment.jawooth.de5.net/friend-apply/*"   # 子路径 / health / list
zone_id = "611577830f76ffb42209dcf35014ce90"
```

`zone_id` = `jawooth.de5.net` 的 zone（和 `D:\tools\twikoo` 里 Twikoo Worker 同一个）。

### 自检结果（实测通过）

| 检查 | 结果 |
|---|---|
| `GET /friend-apply/health` | `{"ok":true,"service":"friend-apply"}` |
| `OPTIONS /friend-apply` 预检 | 204 + `Access-Control-Allow-Origin: https://jawooth.de5.net` |
| 正常提交 | 200 `{"ok":true,"id":"..."}`，KV 多一条 `apply:` 记录 |
| 空站名 / `ftp://` 网址 | 400 并返回中文错误 |
| 60 秒内重复提交 | 429 `提交太频繁` |
| 蜜罐 `website` 有值 | 200 `{"ok":true,"id":"ok"}`，不入库 |
| 无 token 拉列表 | 401 `无权访问` |
| `comment.jawooth.de5.net/` | 仍返回 Twikoo 的 `code:100`，评论不受影响 |
| 线上 `/links/` | 已出现「联系邮箱」字段，mailto 兜底消失 |

> 推 GitHub 时本机 Clash 的 7897 端口是死的（所有代理请求 000），`git push` 会报
> `TLS connect error: unexpected eof`。绕行方式：
> `git -c http.proxy= -c https.proxy= -c http.sslBackend=schannel push origin master`
> （不改你的全局 git 配置）。
