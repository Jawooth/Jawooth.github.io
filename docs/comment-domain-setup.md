# 评论后端自定义域名迁移操作清单

> 目标：把 Twikoo 评论后端从被国内 DNS 污染的 `twikoo.jawooth.workers.dev`
> 换成 `comment.jawooth.de5.net`，彻底解决国内评论加载失败。
>
> 面板操作只能你来做（本机 Cloudflare token 仅 `zone:read`，无法增删 zone；
> NS 变更只能在 DNSHE 面板做）。最后一步由 AI 收尾。

## ⚠️ 两次尝试的复盘 + 最终方案（2026-12-19 22:15）

| 尝试 | 做法 | 结果 | 原因 |
|---|---|---|---|
| ① | DNSHE 里 **新增 NS 解析记录** 指向 Cloudflare | 失败：`RRset Conflicts with pre-existing RRset` | `jawooth.de5.net` 已有 CNAME，同一名字不能同时有 CNAME 和 NS |
| ② | Cloudflare 把 `comment.jawooth.de5.net` 当 **独立 zone** 加入 | 失败：`please provide root domain not subdomain` | 账户里已有父 zone `jawooth.de5.net`，Cloudflare 的 subdomain setup 仅 Enterprise 可用（Free 不支持） |

**最终方案 = 完成整域迁移（回到①的正确做法）**：
- 保留 Cloudflare 里已建的 `jawooth.de5.net` zone（pending）。
- `comment.jawooth.de5.net` **不需要独立 zone**——它是 `jawooth.de5.net` zone 下的子域，
  Twikoo 的 Custom Domain 直接加在这个 zone 里即可（Cloudflare 会自动建 DNS 记录和证书）。
- DNSHE 侧要做的是**修改域名的 NS 委派**（换掉 DNSHE 默认的 `a/b.ns.dnshe.org`），
  **不是**在解析记录里"新增 NS 记录"。这是两次失败的关键区别。

## 当前状态（实测）

- Cloudflare：zone `jawooth.de5.net` **pending**，NS = `alan.ns.cloudflare.com` / `mina.ns.cloudflare.com`
  （以面板显示为准）；扫描到 CNAME `jawooth.de5.net → jawooth.github.io`，当前为**橙云**。
- DNSHE：`jawooth.de5.net` 解析里只有 `CNAME jawooth.github.io`；NS 仍是 DNSHE 默认。
- `twikoo.jawooth.workers.dev` 国内被污染（本机 `157.240.2.36`、阿里 DoH `103.252.115.153`，
  真实 IP `172.67.192.45`/`104.21.57.199`）。

## 步骤 1：DNSHE 修改 jawooth.de5.net 的域名 NS（⚠️ 关键，用对入口）

1. 登录 https://my.dnshe.com/clientarea.php → 管理域名 → `jawooth.de5.net`。
2. 找**域名级别的 NS 管理入口**（通常在"域名信息 / Nameservers / 修改 NS / 使用第三方 DNS"
   之类的标签页，**不在"DNS 解析记录"里新增记录**）。DNSHE 官方说明支持"将域名托管至第三方 DNS"。
3. 把 NS 从 DNSHE 默认值改成 Cloudflare 分配的：
   `alan.ns.cloudflare.com`、`mina.ns.cloudflare.com`（以面板实际显示为准）。
4. 保存。**这一步会让博客短暂中断**（权威 DNS 从 DNSHE 切到 Cloudflare），
   所以立刻做步骤 2。

> ❌ 不要在"解析记录"里"新增 NS 记录"——那就是①的 `RRset` 冲突报错。
> ✅ 要用"修改域名 NS / 交由第三方 DNS 托管"功能。

**如果找不到"修改 NS"入口**：先别改，回来告诉我，我给你换方案，别贸然断掉博客解析。

## 步骤 2：Cloudflare 确认博客 CNAME + 改灰云

1. 等 `jawooth.de5.net` 在 Cloudflare 状态变 **Active**（几分钟～48h）。
2. Cloudflare → `jawooth.de5.net` → DNS → 确认有记录：
   - 类型 `CNAME`，名称 `@`（或 `jawooth.de5.net`），目标 `jawooth.github.io`
   - 代理状态改成 **仅 DNS / 灰云**（⚠️ 不要橙云——GitHub Pages 走 Cloudflare 橙云会报 526）
3. 确认 `https://jawooth.de5.net` 能正常打开博客。

> ⚠️ 漏掉这条 CNAME 会让博客打不开。NS 切换后一切以 Cloudflare 记录为准。

## 步骤 3：给 Twikoo 加 Custom Domain

1. Cloudflare → Workers & Pages → `twikoo` Worker → Settings → Domains & Routes
   → Add → **Custom Domain** → 输入 `comment.jawooth.de5.net` → 添加。
2. Cloudflare 在该 zone 内自动建 DNS 记录并签发证书。等证书签发完成。

## 步骤 4：告诉 AI 收尾

完成步骤 1–3 后，回来对我说一句「域名配好了」。

我会自动执行：
1. 验证 `comment.jawooth.de5.net` 解析到 Cloudflare IP（不再被污染）；
2. 验证 `https://comment.jawooth.de5.net/` 返回 Twikoo 自检响应；
3. 把 `_config.minimalism.yml:88` 的 envId 改成 `https://comment.jawooth.de5.net`；
4. `npm run build` + `verify-site.py`；
5. commit + push master，确认 CI 部署成功。

## 回滚

- 评论：把 `_config.minimalism.yml:88` 的 envId 改回
  `https://twikoo.jawooth.workers.dev`，build + push（评论数据在 D1 数据库，不受影响）。
- 域名：DNSHE 把 `jawooth.de5.net` 的 NS 改回默认，并确认 `jawooth.de5.net → CNAME jawooth.github.io` 记录还在。
