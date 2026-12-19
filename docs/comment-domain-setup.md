# 评论后端自定义域名迁移操作清单

> 目标：把 Twikoo 评论后端从被国内 DNS 污染的 `twikoo.jawooth.workers.dev`
> 换成 `comment.jawooth.de5.net`，彻底解决国内评论加载失败。
>
> 本清单里的步骤 **1–4 需要你在网页面板手动操作**（本机 Cloudflare token 只有
> `zone:read` 权限，无法建 zone；NS 变更也只能在 DNSHE 面板做）。
> 步骤 5 由 AI 一键收尾（验证 + 改 envId + 构建 + 发布）。

## 背景（已诊断确认，2026-12-19）

- `jawooth.de5.net` 是 DNSHE 免费子域，根域 `de5.net` 的 NS 现在是 `a.ns.dnshe.org` / `b.ns.dnshe.org`。
- 当前唯一在用的子域记录：`jawooth.de5.net → CNAME jawooth.github.io`（博客）。
- `twikoo.jawooth.workers.dev` 国内被严重 DNS 污染：本机解析到 `157.240.2.36`、
  阿里 DoH 解析到 `103.252.115.153`，真实 IP 是 `172.67.192.45` / `104.21.57.199`。
- Cloudflare 账户（2917129582@qq.com）目前没有任何 zone，Twikoo Worker 未绑自定义域名。
- Cloudflare Custom Domain 要求：域名 zone 必须在 Cloudflare 里，且该 hostname 不能有已存在的 CNAME 记录。

## 步骤 1：Cloudflare 加入站点

1. 登录 https://dash.cloudflare.com/
2. 点「加入域 / Add a site」，输入 `de5.net`，选 **Free** 计划。
3. Cloudflare 会扫描现有 DNS 记录（此时应能扫到 `jawooth → jawooth.github.io` 的 CNAME）。
4. 扫描完会给你 **2 个 NS 地址**（类似 `xxx.ns.cloudflare.com` / `yyy.ns.cloudflare.com`）——**复制下来**，步骤 2 要用。

## 步骤 2：DNSHE 改 NS

1. 登录 https://my.dnshe.com/clientarea.php
2. 进入「管理域名 / domain_hub」，找到 `de5.net`。
3. 找「修改 NS / Nameservers」入口，把原来的 `a.ns.dnshe.org`、`b.ns.dnshe.org`
   **替换成步骤 1 Cloudflare 给你的 2 个 NS**。
4. 保存。生效时间通常几分钟到 24–48 小时。
   - 在 DNSHE 的解析记录里，`jawooth → jawooth.github.io` 这条 **不用删**（但 NS 一改，权威解析就交给 Cloudflare 了，真正生效以 Cloudflare 里的记录为准）。

## 步骤 3：等 NS 生效 + 确认博客记录

在 Cloudflare 里等 `de5.net` 状态变成 **Active**。然后确认：

1. Cloudflare → `de5.net` → DNS → 记录里必须有：
   - 类型 `CNAME`，名称 `jawooth`，目标 `jawooth.github.io`（代理状态：仅 DNS / 灰云，**不要橙云**，因为 GitHub Pages 不走 Cloudflare 代理）。
2. 如果这个 CNAME 不在（NS 迁移后的记录以 Cloudflare 为准），手动加一条。

> ⚠️ 这一步最关键：漏掉 `jawooth` 的 CNAME 会让博客 `jawooth.de5.net` 打不开。

## 步骤 4：给 Twikoo Worker 加自定义域名

1. Cloudflare → Workers & Pages → 选中 `twikoo` Worker。
2. Settings → Domains & Routes → Add → **Custom Domain**。
3. 输入 `comment.jawooth.de5.net`，确认添加。
4. Cloudflare 会自动创建 DNS 记录并签发证书（这一步它自己搞定，不用你手动加 CNAME）。

等待证书签发完成（几分钟）。

## 步骤 5：告诉 AI 收尾

你完成步骤 1–4 后，回来对我说一句「NS 和自定义域名弄好了」。

我会自动执行：
1. 验证 `comment.jawooth.de5.net` 解析到 Cloudflare IP（不再被污染）；
2. 验证 `https://comment.jawooth.de5.net/` 返回 Twikoo 自检响应；
3. 把 `_config.minimalism.yml:88` 的 envId 改成 `https://comment.jawooth.de5.net`；
4. `npm run build` + `verify-site.py`；
5. commit + push master，确认 CI 部署成功。

## 回滚

任何一步出问题，把 `_config.minimalism.yml:88` 的 envId 改回
`https://twikoo.jawooth.workers.dev`，build + push 即可恢复原状（评论数据都在 D1 数据库里，不受影响）。
