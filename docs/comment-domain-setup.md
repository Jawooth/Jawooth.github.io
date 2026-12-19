# 评论后端自定义域名迁移操作清单

> 目标：把 Twikoo 评论后端从被国内 DNS 污染的 `twikoo.jawooth.workers.dev`
> 换成 `comment.jawooth.de5.net`，彻底解决国内评论加载失败。
>
> 本清单里的步骤需要你在网页面板手动操作（本机 Cloudflare token 只有 `zone:read`
> 权限，无法建/删 zone；NS 变更也只能在 DNSHE 面板做）。
> 最后一步由 AI 收尾（验证 + 改 envId + 构建 + 发布）。

## ⚠️ 方案变更（2026-12-19 22:00）：改用「子域委派」，不动博客域名

**原方案（整域迁移 `jawooth.de5.net` 到 Cloudflare）已废弃。**

废弃原因：在 DNSHE 给 `jawooth.de5.net` 加 NS 记录时报错：

```
RRset jawooth.de5.net. IN NS: Conflicts with pre-existing RRset
Provider nameserver verification failed
```

根因是 DNS 基本规则：**同一个名字不能既有 CNAME 又有 NS**。
`jawooth.de5.net` 已经有一条 `CNAME jawooth.github.io`（博客），所以无法在它上面
加 NS 做委派；要整域迁移就必须先删 CNAME、切 NS、再到 Cloudflare 重建 CNAME，
博客会中断，且 `RRset` 冲突容易卡住。

**新方案：只把 `comment.jawooth.de5.net` 这一个子域委派给 Cloudflare**
（`jawooth.de5.net` 的 CNAME 和 DNSHE 解析完全不动 → 博客零中断）。
Cloudflare Workers Custom Domain 要求域名 zone 在 Cloudflare，
`comment.jawooth.de5.net` 作为独立 zone 完全满足这个要求。

## 当前状态（2026-12-19 实测）

- Cloudflare 里已加站点 `jawooth.de5.net`（pending，NS=`alan.ns.cloudflare.com`/`mina.ns.cloudflare.com`）
  —— **这个 zone 不需要了**，请在面板删除（Dashboard → 该站点 → Settings → 移除站点），
  或留着不管也行，但不要继续用它做迁移。
- DNSHE：`jawooth.de5.net` 解析里只有一条 `CNAME jawooth.github.io`，保持不变。
- `twikoo.jawooth.workers.dev` 国内被严重污染：本机解析到 `157.240.2.36`、阿里 DoH
  解析到 `103.252.115.153`，真实 IP 是 `172.67.192.45` / `104.21.57.199`。

## 步骤 1：Cloudflare 新建 comment 子域站点

1. https://dash.cloudflare.com/ →「加入域 / Add a site」→ 输入 `comment.jawooth.de5.net`
   → 选 **Free** 计划。
2. 扫描记录（应该是空的）→ 完成后记下 Cloudflare 分配的 **2 个 NS 地址**
   （类似 `xxx.ns.cloudflare.com` / `yyy.ns.cloudflare.com`）。
3. 这个 zone 会处于 pending 状态，正常——等步骤 2 的 NS 委派生效后自动变 Active。

## 步骤 2：DNSHE 加 NS 委派记录（⚠️ 顺序不能反）

1. 登录 https://my.dnshe.com/clientarea.php → 管理域名 → `jawooth.de5.net` → DNS 解析记录。
2. **新增一条 NS 记录**：
   - 名称 / 主机记录填：`comment`（即委派 `comment.jawooth.de5.net` 这个子域，
     **不是**给 `jawooth.de5.net` 本身加 NS）
   - 值 / 目标填：步骤 1 Cloudflare 给你的 2 个 NS（`xxx.ns.cloudflare.com`、`yyy.ns.cloudflare.com`）
3. 保存。DNSHE 可能会做 "Provider nameserver verification"——因为步骤 1 已经先在
   Cloudflare 建好 zone，这个验证应该能通过（可能需要等几分钟）。
4. **不要删除/修改** `jawooth.de5.net → CNAME jawooth.github.io` 这条记录。

> ⚠️ 顺序关键：必须先在 Cloudflare 建好 `comment.jawooth.de5.net` zone（步骤 1），
> 再去 DNSHE 加 NS 记录（步骤 2），否则 DNSHE 的 NS 验证会因为目标 NS 还没有 zone 而失败
> （这正是刚才 `Provider nameserver verification failed` 的原因之一）。

## 步骤 3：等 zone 变 Active + 给 Twikoo 加 Custom Domain

1. 等 Cloudflare 里 `comment.jawooth.de5.net` 状态变成 **Active**（几分钟～48h）。
2. Cloudflare → Workers & Pages → `twikoo` Worker → Settings → Domains & Routes
   → Add → **Custom Domain** → 输入 `comment.jawooth.de5.net` → 添加。
3. Cloudflare 自动创建 DNS 记录并签发证书（不用手动加 CNAME）。等证书签发完成。

## 步骤 4：告诉 AI 收尾

完成步骤 1–3 后，回来对我说一句「域名配好了」。

我会自动执行：
1. 验证 `comment.jawooth.de5.net` 解析到 Cloudflare IP（不再被污染）；
2. 验证 `https://comment.jawooth.de5.net/` 返回 Twikoo 自检响应；
3. 把 `_config.minimalism.yml:88` 的 envId 改成 `https://comment.jawooth.de5.net`；
4. `npm run build` + `verify-site.py`；
5. commit + push master，确认 CI 部署成功。

## 回滚

任何一步出问题：
- 评论域名：把 `_config.minimalism.yml:88` 的 envId 改回
  `https://twikoo.jawooth.workers.dev`，build + push 即可（评论数据都在 D1 数据库，不受影响）。
- 子域委派：在 DNSHE 删除 `comment` 那条 NS 记录即可，对博客零影响。
