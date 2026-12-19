# 样式覆盖关系速查（css-map）

> 2026-12-17 建立。目的是回答两个高频问题：**「这个样式到底在哪改」**和**「为什么我改了没生效」**。
> 全站样式不是一整个大文件，而是 14 个分片拼出来的；理清「加载顺序 + 真源 vs 覆盖层」是维护的前提。

---

## 1. 产物与加载顺序

浏览器最终拿到三份 CSS，顺序写在 `scripts/inject-xp-css.js:29-38`（`head_end` 注入）：

1. `/vendor/xp-css/XP.css` —— 第三方 XP.css v0.3.0（`@layer xp-css`，自带按钮/窗口原生类名）
2. `/css/xp-custom.css` —— **本站设计系统主体**，由 `scripts/build-css.js` 把 `source/_css/*.css` 按文件名升序拼成（00 → 13）
3. `/css/xp-icons.css?v=…` —— 图标背景图，由 `scripts/lib/icon-css.js` 生成，放最后覆盖主题 iconfont 字形

关键点：

- 本站分片**没有 `@layer`**，所以级联时无条件压过 `@layer xp-css` 里的 XP.css 原生规则。
- `xp-custom.css` 内「后出现的选择器覆盖前面」——**分片编号 = 优先级**，这就是 11 / 12 / 13 号覆盖层能压住 04 / 06 / 07 的原因。
- 想撤销某一层改动，通常删掉对应分片末尾那一节即可，不必动真源。

拼装规则（`scripts/build-css.js:26-40`）：文件名必须是「两位数字-英文名.css」，排序即顺序；分片放 `source/_css/`（Hexo 视 `_` 开头目录为内部资源，不会复制进 `public/`，只有拼出来的那一份发布）。新增样式优先追加到对应分片末尾，确实开新章才加更大编号。

---

## 2. 14 个分片职责表（按加载顺序）

| 编号 | 文件 | 职责 | 性质 |
| --- | --- | --- | --- |
| 00 | `00-fonts.css` | 字体 @font-face 自托管、图标集合说明 | 字体真源 |
| 01 | `01-tokens.css` | 设计令牌（颜色/字号/边框/阴影/渐变） | **令牌真源** |
| 02 | `02-base.css` | 基础与桌面、无障碍 | 基础 |
| 03 | `03-window.css` | XP 窗口 `.xp-window`、XP 按钮 `.xp-btn`、404 弹窗 | **通用组件真源** |
| 04 | `04-home.css` | 便当格、首页各组件外观（简介/小纸条/最近/文章/统计/标签云/导航/致谢…） | **首页组件真源** |
| 05 | `05-works.css` | 作品页卡片/筛选/标签 | 作品页 |
| 06 | `06-apps.css` | 游戏/工具/关于首页化卡片基础样式 | 应用页基础 |
| 07 | `07-post.css` | 文章/列表页 `.xp-shell` 外壳与侧栏、时间线、上一篇下一篇、点赞 | **内容页真源** |
| 08 | `08-taskbar.css` | 任务栏与开始菜单 | 任务栏 |
| 09 | `09-motion.css` | 动画、便当格宽度兜底、响应式(640/900/1200)、打印、恢复条 | 动画/响应式 |
| 10 | `10-xp-compat.css` | XP.css 兼容层 | 兼容 |
| 11 | `11-home-overrides.css` | 首页 bento 定位 + **首页视觉权重**（高光/压暗） | **首页覆盖层** |
| 12 | `12-app-overrides.css` | 游戏/工具页两栏并排、WIP 占位说明、窄屏防溢出、占位卡图标降调 | **应用页覆盖层** |
| 13 | `13-player.css` | MP4 播放器视觉精修（LCD 屏/唱片/进度条/按钮） | **播放器覆盖层** |

---

## 3. 真源 vs 覆盖层（最常踩的坑）

| 你想改的东西 | 去这里改（真源） | 别在别处改的原因 |
| --- | --- | --- |
| 颜色/字号/边框/阴影令牌 | `01-tokens.css` | 覆盖层都走令牌，改一处深浅模式自动跟随 |
| 窗口/按钮通用外观 | `03-window.css` | 全站共用，首页和文章页都吃它 |
| 首页便当格组件外观 | `04-home.css` | 定位与层级在 11，别混 |
| 首页格子「摆在哪/多大」 | `11-home-overrides.css` | 后拼接天然覆盖 04 |
| 首页「谁主谁次」的高光/压暗 | `11-home-overrides.css` §「首页视觉权重」 | 用叠半透明黑压暗，勿另写浅色渐变（会把白字对比度压到 ~2.8:1） |
| 播放器视觉 | `13-player.css` | 最后加载，压过之前所有层 |
| 文章/列表页外壳 | `07-post.css` | 标题栏高光也加在这里（与 11 主窗同笔法） |
| 游戏/工具页 | `06-apps.css` 基础 + `12-app-overrides.css` 覆盖 | 两页结构相同，共用一组 `.app-*` 类 |
| 响应式断点/动画/打印 | `09-motion.css` | 统一在此，别散落到各分片 |

⚠ **层级关系实例**：文章页标题栏高光写在 `07-post.css`（`.content-container.xp-shell .xp-window-title`），与 `11-home-overrides.css` 首页三主窗的高光是同一笔法 `box-shadow: inset 0 2px 0 rgba(255,255,255,0.35)`；首页辅助窗则叠 `linear-gradient(rgba(0,0,0,0.2),rgba(0,0,0,0.2))` 压暗。三处保持一致，深浅模式都靠令牌跟随。

---

## 4. 断点表（响应式统一口径）

| 断点 | 出现位置 | 作用 |
| --- | --- | --- |
| `min-width: 1500px` | `02-base.css:90` | 超宽屏桌面微调 |
| `min-width: 1201px` | `12-app-overrides.css:114` | 游戏/工具两栏并排（>1200px） |
| `max-width: 1200px` | `09-motion.css:100` | 中屏通用 |
| `min-width: 1100px` | `04-home.css:577` | 首页布局切换点 |
| `min-width: 901px` / `max-width: 900px` | `09-motion.css:27,89,104`、`04-home.css:1257,295`、`11-home-overrides.css:103` | 桌面/窄屏分界（900 是主分界） |
| `min-width: 860px` | `03-window.css:269` | 404 插图显隐 |
| `min-width: 641px` / `max-width: 640px` | `11-home-overrides.css:60`、`04-home.css:644`、`07-post.css:738,794`、`08-taskbar.css:77,386` 等 | 手机与桌面分界（640 是另一主分界） |
| `prefers-reduced-motion: reduce` | `09-motion.css:93` 等多处 | 关闭动画 |
| `@media print` | `09-motion.css:245` | 打印隐藏任务栏/恢复条等 |

⚠ 历史坑：`05-works.css:153-168` 曾把 `@media (min-width: 641px) and (max-width: 1240px)` 嵌在 `max-width: 640px` 内部，条件永假；已修正为同级规则（见该文件注释）。窄屏 390/1201px 曾多次溢出，改布局务必在两档实测。

---

## 5. `!important` 清单（共 16 处，改前先读注释）

| 文件 | 行 | 用途 |
| --- | --- | --- |
| `03-window.css` | 168,188 | 最小化窗口强制高度 |
| `04-home.css` | 336,358 | 首页便当格间距覆盖主题 |
| `10-xp-compat.css` | 76 | 兼容层隐藏标签 |
| `09-motion.css` | 95,129,255-257,260,264 | reduced-motion、窄屏整行、打印 |
| `07-post.css` | 527-529 | 点赞图标显隐切换 |
| `08-taskbar.css` | 183 | 托盘按钮 `[hidden]` |

---

## 6. 维护速查（一句话路由）

- 颜色 / 字号 → `01-tokens.css`
- 窗口 / 按钮 → `03-window.css`
- 首页组件长什么样 → `04-home.css`
- 首页格子排布与视觉权重 → `11-home-overrides.css`
- 播放器 → `13-player.css`
- 作品页 → `05-works.css`
- 文章 / 列表 / 归档 → `07-post.css`
- 游戏 / 工具页 → `06-apps.css` + `12-app-overrides.css`
- 动画 / 响应式 / 打印 → `09-motion.css`
- 任务栏 → `08-taskbar.css`

验证：改完分片后 `npm run build` 会把它们重新拼进 `/css/xp-custom.css`；`py -3 tools/check/verify-site.py` 做站点自检。分片本身保持可读，**不要在分片里手压 CSS**，压缩在 `scripts/minify-css.js` 统一做。
