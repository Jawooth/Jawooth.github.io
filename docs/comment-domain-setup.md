# 评论后端自定义域名迁移操作清单

> 目标：Twikoo 评论后端从被污染的 `twikoo.jawooth.workers.dev`
> 换成 `comment.jawooth.de5.net`，解决国内评论加载失败。
> 面板操作只能你来做；最后一步由 AI 收尾。

## 最终方案（2026-12-19 22:25 定稿，不再改动）

三次尝试的报错已经把唯一可行路径钉死：

| 尝试 | 报错 | 结论 |
|---|---|---|
| DNSHE 里给 `jawooth.de5.net` 加 NS（在 @ 主机） | `RRset jawooth.de5.net. IN NS: Conflicts with pre-existing RRset` | NS 加在了** apex（@）**，和那里的 CNAME 冲突；应加在 `comment` 子域上 |
| Cloudflare 加 `comment.jawooth.de5.net` 为独立 zone | `provide the root domain, not subdomain` | 账户里已有父 zone `jawooth.de5.net`（pending），Cloudflare 把它当子域 setup（仅 Enterprise）拒绝 |

**最终做法（博客零中断）：**

1. **删掉 Cloudflare 里那个 pending 的 `jawooth.de5.net` zone**
   —— 它是刚才失败尝试留下的，状态 pending，删掉不影响线上博客。
   这样 Cloudflare 里就没有父 zone 了，`comment.jawooth.de5.net` 才能作为独立 zone 加入。
2. **Cloudflare 重新加站点 `comment.jawooth.de5.net`**（Free），拿到它的 2 个 NS。
3. **DNSHE 加 NS 记录，主机填 `comment`**（不是 @！）——
   `comment.jawooth.de5.net. IN NS` 与 apex 的 CNAME 不冲突，这就是①报错的解法。
   博客的 `jawooth.de5.net → CNAME jawooth.github.io` **完全不用动**。
4. 等 zone Active → Twikoo Worker 加 Custom Domain `comment.jawooth.de5.net`。

## 当前状态（实测）

- Cloudflare zone `jawooth.de5.net`：id `611577830f76ffb42209dcf35014ce90`，
  状态 **pending**，NS = `alan.ns.cloudflare.com` / `mina.ns.cloudflare.com`。← **步骤1 要删掉它**
- DNSHE：`jawooth.de5.net` 只有一条 `CNAME jawooth.github.io`，NS 仍是 DNSHE 默认（两次失败均未造成破坏）。
- `twikoo.jawooth.workers.dev` 国内被污染（本机 `157.240.2.36`、阿里 DoH `103.252.115.153`，真实 `172.67.192.45`/`104.21.57.199`）。

## 步骤 1：删除 Cloudflare 的 jawooth.de5.net zone

Dashboard → 选 `jawooth.de5.net` → **Settings → 移除站点 / Remove site**。
（状态 pending，删除不影响线上博客的 DNSHE 解析。）

## 步骤 2：Cloudflare 加入 `comment.jawooth.de5.net`

Add a site → 输入 `comment.jawooth.de5.net` → Free → 完成扫描 → 记下分配的 **2 个 NS**。
zone 会是 pending，正常。

## 步骤 3：DNSHE 加 NS 委派（主机填 `comment`）

管理域名 → `jawooth.de5.net` → DNS 解析记录 → **添加记录**：
- 类型：**NS**
- 名称/主机：**`comment`**（⚠️ 不是 `@`，不是留空——留空就是①的冲突）
- 值：步骤 2 的 2 个 Cloudflare NS
- 保存。DNSHE 会做 Provider nameserver verification——因为步骤 2 已先在 Cloudflare 建好 zone，应能通过。

**不要动** `jawooth.de5.net → CNAME jawooth.github.io`。博客全程不受影响。

## 步骤 4：等 Active + Twikoo 加 Custom Domain

1. 等 Cloudflare 里 `comment.jawooth.de5.net` 状态变 **Active**。
2. Workers & Pages → `twikoo` → Settings → Domains & Routes → Add → Custom Domain
   → 填 `comment.jawooth.de5.net`。证书 Cloudflare 自动签发。

## 步骤 5：告诉 AI 收尾

回来说一句「域名配好了」。我会自动：验证解析与 API → 改 `_config.minimalism.yml:88` 的 envId
为 `https://comment.jawooth.de5.net` → build + verify → commit + push → 确认 CI。

## 回滚

- 评论：envId 改回 `https://twikoo.jawooth.workers.dev`，build + push（数据在 D1，不受影响）。
- 域名：DNSHE 删掉 `comment` 那条 NS 记录即可，博客零影响。
