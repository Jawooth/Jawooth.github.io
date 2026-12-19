# 评论后端自定义域名迁移操作清单

> 目标：把 Twikoo 评论后端从被国内 DNS 污染的 `twikoo.jawooth.workers.dev`
> 换成 `comment.jawooth.de5.net`，彻底解决国内评论加载失败。
>
> 本清单里的步骤 **1–4 需要你在网页面板手动操作**（本机 Cloudflare token 只有
> `zone:read` 权限，无法建 zone；NS 变更也只能在 DNSHE 面板做）。
> 步骤 5 由 AI 一键收尾（验证 + 改 envId + 构建 + 发布）。

## 现状（2026-12-19 21:50 实测）

- **Cloudflare**：已加入站点 `jawooth.de5.net`（状态 **pending**），分配 NS：
  `alan.ns.cloudflare.com` / `mina.ns.cloudflare.com`（以面板显示为准）。
- **DNSHE**：`jawooth.de5.net` 目前 NS 仍指向 DNSHE，解析记录只有
  `jawooth.de5.net → CNAME jawooth.github.io`（橙云是 Cloudflare 扫描时带的状态）。
- 根域 `de5.net` 的 NS 是 `a.ns.dnshe.org` / `b.ns.dnshe.org`（不要动它）。
- `twikoo.jawooth.workers.dev` 国内被严重 DNS 污染：本机解析到 `157.240.2.36`、
  阿里 DoH 解析到 `103.252.115.153`，真实 IP 是 `172.67.192.45` / `104.21.57.199`。
- DNSHE 官方确认「支持修改 NS，可将域名托管至第三方 DNS」，所以子域 `jawooth.de5.net`
  可以改 NS 到 Cloudflare。
- Cloudflare Custom Domain 要求：域名 zone 必须在 Cloudflare、且该 hostname 不能有已存在的 CNAME。

## 步骤 1：Cloudflare 加入站点 ✅ 已完成

站点 `jawooth.de5.net` 已加入、状态 pending，NS 已分配（见上）。无需再做。

## 步骤 2：DNSHE 把 jawooth.de5.net 的 NS 改到 Cloudflare ⚠️ 关键

1. 登录 https://my.dnshe.com/clientarea.php
2. 「管理域名 / domain_hub」→ 找到 **`jawooth.de5.net`**（不是 `de5.net`）。
3. 找「修改 NS / Nameservers」入口，把原来的 DNSHE 默认 NS
   **替换成 Cloudflare 分配的 2 个**：`alan.ns.cloudflare.com`、`mina.ns.cloudflare.com`
   （以你面板实际显示为准）。
4. 保存。**这一步会让博客短暂中断**（权威 DNS 从 DNSHE 切到 Cloudflare，
   DNSHE 里那条 `jawooth.de5.net → jawooth.github.io` 记录随之失效），务必紧接着做步骤 3。

## 步骤 3：NS 生效后在 Cloudflare 重建博客记录 ⚠️ 别漏

等 `jawooth.de5.net` 在 Cloudflare 状态变成 **Active**（几分钟～48h），然后：

1. Cloudflare → `jawooth.de5.net` → DNS → 添加记录：
   - 类型 `CNAME`，名称 **`@`**（因为 zone 本身是 jawooth.de5.net），
     目标 `jawooth.github.io`，代理状态 **仅 DNS / 灰云**（⚠️ 不要橙云，避免 GitHub Pages 526 报错）。
2. 确认 `https://jawooth.de5.net` 能正常打开博客。

> ⚠️ 这一步最关键：漏掉这条 CNAME 会让博客打不开。NS 迁移后一切以 Cloudflare 记录为准。

## 步骤 4：给 Twikoo Worker 加自定义域名

1. Cloudflare → Workers & Pages → 选中 `twikoo` Worker。
2. Settings → Domains & Routes → Add → **Custom Domain**。
3. 输入 `comment.jawooth.de5.net`，确认添加。
4. Cloudflare 会自动创建 DNS 记录并签发证书（不用手动加 CNAME）。

等证书签发完成（几分钟）。

## 步骤 5：告诉 AI 收尾

完成步骤 2–4 后，回来对我说一句「域名配好了」。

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
- NS 迁移失败：在 DNSHE 把 `jawooth.de5.net` 的 NS 改回 DNSHE 默认值，
  并确认 `jawooth.de5.net → CNAME jawooth.github.io` 记录还在。
