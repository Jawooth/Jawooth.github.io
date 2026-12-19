# 评论后端自定义域名迁移操作清单

> 目标：Twikoo 评论后端从被污染的 `twikoo.jawooth.workers.dev`
> 换成 `comment.jawooth.de5.net`，解决国内评论加载失败。
> 面板操作只能你来做；最后一步由 AI 收尾。

## 最终方案 v2（2026-12-19 22:40 定稿，不再改动）

### 为什么之前全失败（根因，已实测）

| 尝试 | 报错 | 真正原因 |
|---|---|---|
| DNSHE 给 `jawooth.de5.net` 加 NS（主机 @） | `Conflicts with pre-existing RRset` | `@` 上已有 `CNAME → jawooth.github.io`，CNAME 与 NS 不能共存 |
| Cloudflare 加 `comment.jawooth.de5.net` 为独立 zone | `provide the root domain, not subdomain` | **`de5.net` 在 Public Suffix List 中**，Cloudflare 视 `jawooth.de5.net` 为注册域，`comment.jawooth.de5.net` 是它的子域；subdomain setup 仅 Enterprise 可用 |
| 删掉父 zone 后再加 `comment.jawooth.de5.net` | **仍然报同样错** | 已实测账户 zone 数=0 —— 与父 zone 是否存在无关，是 PSL 层级判定的问题 |

结论：**不能给 `comment` 建独立 zone**。正确做法是把 `jawooth.de5.net` 整体托管到 Cloudflare，
在它的 zone 里同时放博客记录和评论子域（子域不需要单独 zone）。

### 步骤

1. **Cloudflare 加站点 `jawooth.de5.net`**（注册域，Free 可用；若已加过跳过），
   记下分配的 **2 个 NS**。
2. **DNSHE → 管理 `jawooth.de5.net`**：
   - **先删除**现有 `CNAME jawooth.github.io` 记录（否则 NS 加不上）；
   - **再添加 NS 记录**：名称 `@`（即 `jawooth.de5.net`），值为第 1 步的 2 个 Cloudflare NS。
3. 等 Cloudflare 里 `jawooth.de5.net` 状态变 **Active**。
4. **Cloudflare DNS 里恢复博客记录**（关键，别漏）：
   - `jawooth.de5.net` → `CNAME jawooth.github.io`（灰云 / DNS only），
     或用 4 条 A 记录 `185.199.108/109/110/111.153`；
   - 这样博客地址与 IP 都不变，访客基本无感。
5. **Twikoo Worker 绑自定义域名**：
   Workers & Pages → `twikoo` → Settings → Domains & Routes → Add → Custom Domain
   → 填 `comment.jawooth.de5.net`，Cloudflare 自动建 DNS 记录并签证书。
6. 回来说一句 **「域名配好了」**，我自动收尾：跑验证脚本 → 改
   `_config.minimalism.yml:88` 的 envId 为 `https://comment.jawooth.de5.net`
   → build + verify + commit + push → 确认 CI 上线。

### 风险与回滚

- NS 切换有短暂生效窗口；建议**先在 Cloudflare 配好博客 CNAME 再切 NS**，可近似零中断。
- 评论回滚：envId 改回 `https://twikoo.jawooth.workers.dev`，数据在 D1 不受影响。
- 域名回滚：DNSHE 把 NS 改回 `a/b.ns.dnshe.org`，并恢复 `CNAME jawooth.github.io`。
- 备选（若你有**非 de5.net 的其它真实域名**）：直接用它的子域（如 `comment.你的域名`）
  加 Cloudflare，完全不用碰博客。de5.net 这种公共后缀下的免费子域才有上述层级麻烦。

## 当前状态（实测 2026-12-19 22:40）

- Cloudflare 账户 `2917129582@qq.com` 下 zone 数 = 0（pending 的父 zone 已不在）。
- `workers.dev` 整段国内污染（本机/阿里 DoH 均返回随机境外 IP）→ 必须换自定义域名。
- DNSHE：`jawooth.de5.net` 仅一条 `CNAME jawooth.github.io`，NS 仍 `a/b.ns.dnshe.org`。
- 博客、评论后端均在线，未做任何破坏性改动。
