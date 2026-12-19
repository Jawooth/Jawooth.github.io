# 经验记录（lessons）

> 本站的经验库，2026-11-09 从旧版 README 第 14 节分出（那一节已随 2026-12-13 重写拆散）。**动某一处之前，先翻对应日期的条目** ——
> 这里记的是「下一次动同一块地方时该知道的事」：结论、坑与判据；详细过程在 git log 与代码注释里。
>
> - 只记结论与坑，倒序排列（新的在上）；做完一轮改动就追加一条，保持「结论 + 判据 + 坑」的写法。
> - 文中的节号（10.5 / 12.2 / 13.3.4 等）指**旧版 README（2026-12-13 重写前）**的章节；
>   重写后篇目已重排，遇到旧节号按标题在 `README.md` 里找对应位置，别按数字硬对。
>   站主已拍板的决策清单现在在 README 第 12 节「已定案，别重新提议」。
> - 测量口径：9 个页面 × 4 个断点（390 / 768 / 1280 / 1600）× 明暗两色，量**浏览器里真实渲染的
>   DOM 与像素**，不读代码猜。体检命令见 README 第 12 节「验收」。

## 变更记录（倒序）

#### 2026-12-14 · 修掉「改了 CSS 却没变化」的真因：xp-custom.css 从来没带版本号

- 现象：站主截图里致谢页的 `source\vendor\` 仍是衬线等宽（Courier New），
  但无缓存浏览器打开同一个产物是点阵 DOS 字体 —— 说明浏览器加载的还是旧 CSS。
- 根因在 `scripts\xp-enhance.js` 的样式表版本号：它用 `fileVersion('css/xp-custom.css')`
  → 读 `source/css/xp-custom.css`，而该文件在 2026-12-13 拆成 `source/_css/` 之后就不存在了，
  `statSync` 抛错 → 返回 null → `<link>` **一直没有 ?v=**。同一处的 XP.css 有源文件，
  所以只有本站这份真源永远吃缓存。这个坑是拆片当天的遗留，当时没验证到。
- 修法：新增 `builtCssVersion()`，对 `source/_css/` 全部 `.css` 分片按「文件名 + 内容」
  做 md5（排序必须与 `build-css.js` 一致），`?v=` 用它。现在产物里是
  `/css/xp-custom.css?v=dc5ebeea`，改任一处分片版本自动变。
- 判据：`Select-String public\thanks\index.html -Pattern 'xp-custom\.css\?v='`。
- 通用教训：**「改了没生效」先查 URL 有没有版本号**，别怀疑选择器写错。

#### 2026-12-14 · 任务栏图标按页面类型认路 + 致谢页 code 字体落回 monospace

- **任务栏图标**：`scripts\xp-taskbar.js` 的 `START_ICONS` 只按 pathname 精确匹配，
  文章（`/:title/`）、作品（`/work-*/`）、将来的游戏详情页都不在表里，一律退成
  `START_ICON_FALLBACK`（灰问号折角文档）。现在加了 `pageIcon(path, page)`：
  先查表 → `/games/` 前缀 → 按 `locals.page` 的分类分流（`作品` → icon-palette，
  其余文章 → icon-post）→ 最后才兜底。图标在**构建期**就渲染进 `#xpTaskbarIcon`；
  运行时的 `setCurrentPage()` 改成「只在 START_ICONS 命中时才覆盖」，否则会把这枚冲成灰问号。
  判据：`public\about-bcy\index.html` 与 `public\blog\index.html` 的 `xpTaskbarIcon`
  字符串全等；作品页与 `/works/` 全等。
- **致谢页 code 字体**：现象是 `source\vendor\` 那两段像默认字体。实测
  `getComputedStyle(code).fontFamily === 'monospace'` —— 不是字体没加载
  （`Perfect DOS VGA 437 Win` 手动 `document.fonts.load()` 后 status=loaded），
  而是**规则漏了范围**：唯一一条行内代码字体规则是 `.xp-shell .post-content code`，
  致谢页走 `layout: xp-page`（`.thanks-page.xp-page-fullwidth`），没有 `.post-content` 这层。
  XP.css 在 `@layer xp-css` 里写的是 `code, code * { font-family: monospace }`，
  unlayered 能压过它，所以补一条裸 `code` 就够（写在 `10-xp-compat.css` 第 ⑥ 节）。
- **踩的坑（重要）**：第一版注释里写了「`pre*/code*` 只管后代」，其中的 `*/` 提前闭合了
  那段 CSS 注释，把紧跟的 `code` 规则整条吞掉 —— 产物文件里字符串明明在，
  但浏览器 `document.styleSheets` 里查不到（852 条规则，缺少那一条），现象是「改了 CSS 没生效」。
  排查手法：遍历 `sheet.cssRules` 找 `.xp-bs-code` 的下一条，若还是 `.xp-bs-foot` 就是被吞了。
  **注释里不要出现 `*` 紧跟 `/`**（中文写「星号斜杠」即可）。
- 静态预览 `py -3 -m http.server 4011 --directory public` 会用缓存：改完 CSS 要么换
  `link.href + '?v=时间戳'` 强刷，要么开新 profile 的无头 Edge 截图。

#### 2026-12-14 · 文章页加宽（正文列 650 → 770）

- 改的是 `source\_css\07-post.css` 的 `.main:has(.xp-shell)`：`max-width: 1000px` → `1120px`。
  算式：1120 − 间距 18 − 侧栏 292 − 边框 4 − 内距 36 = **770px 正文列**，16px 中文约 48 字/行。
- 走同一条规则的还有 /blog/、/archives/、/tags/、/categories/，卡片流一并变宽，已截图确认不空。
- ≤900px 单列那段里 `.xp-shell-main` 仍封顶 720px（45 字），不受影响 —— 那是给「侧栏掉到下方」用的。
- 再往上就是 1240（正文 890 / 约 56 字），2026-11-02 已明确否过一次；要改先问站主。
- 顺带说明字体：正文 16px 而 Fusion Pixel 设计尺寸是 12px（1.333 倍），点阵会被插值出灰边，
  这是 `00-fonts.css` 里写明的取舍，不是字体没加载（`document.fonts.check('16px "Fusion Pixel 12px"')` 为 true）。
  开源 16px 中文点阵几乎没有现成替代（Ark Pixel 的 16px 已废弃且汉字基本没做），暂不动。

#### 2026-12-14 · 播放器「明明有歌词却显示纯音乐」：数据侧没补齐，不是解析 bug

- 判定链：`scripts\xp-player.js` 的 `trackId()` 从 `song.url` 抓 `id=数字`，拿它对 `LYR`
  （构建期产物 `/js/xp-lyrics.json`，**键就是曲目 id**）；对不上就给 `.mp4-screen-content`
  挂 `is-nolyric`，退化成「大封面 + 歌名 + 歌手」。
- 实测根因：`music-tracks.yml` 是 68 首，`music-lyrics.yml` 只有 34 条 —— 歌单扩容后没重跑抓取，
  一半曲目（「神風」「ドクハク」「あなたしか見えないの」「不灭」等）压根没有词条。
  `py -3 tools\fetch\fetch-lyrics.py --missing-only` 一次补到 55/68。
- 剩下 13 首是真的没词：网易云标 `pureMusic=true`（玩具狂奏曲 / コノテニ / 電気雷管）、
  只有署名行（Young and Menace 版权未收录）、以及纯 OST（Title Theme / WII U / 矢張政志 / Forest Mixtape）。
- 别误判成解析问题：`[00:13:93]` 这种用冒号分毫秒的错误格式，`lrcParse` 的 `(?:[.:](\d{1,3}))?`
  是兼容的；`loadLyrics()` 里 `if (!arr.length) continue` 只丢掉「解析完一个字都没有」的条目。
- 结论：**换歌单后必须重跑 fetch-lyrics**，否则新曲一律显示成大封面。

#### 2026-12-14 · 纯音乐态封面放大（卡片 96 → 160，宽屏 200；横条 34 → 40）

- 改的是 `source\_css\04-home.css` 的 `.is-nolyric` 区块：默认 160、`@media (min-width:1100px)` 200、
  `@media (max-width:440px)` 120；横条 `.mp4-screen-h.is-nolyric` 让抬头铺满居中并放到 40。
- 坑 1：别用百分比宽度（`min(160px, 60%)`）—— 外层 `.mp4-cover` 是 `flex: 0 0 auto`，宽度由内容决定，
  百分比会形成循环依赖被解析成 0，封面直接消失（实测 3×3px）。
- 坑 2：横条那条 `flex: 1 1 auto; max-width: none` 必须写在 `.xp-music-slot.is-bar .mp4-lcd-head` **之后**，
  两者特异性都是 (0,3,0)，靠先后定胜负。
- 实测：窄窗口屏 462×236（160 占高 68%）、宽屏侧栏屏 477×466（200 占 43%），均 `overflow=no`。
- **当天返工（详见下一条）**：固定 200px 在「屏高只有 220 上下」的卡片里会溢出，把歌手裁掉。

#### 2026-12-14 · 纯音乐封面改成按屏高算（`clamp(96px, 100% - 56px, 200px)`）

- 现象：站主截图里卡片屏底的歌手被切掉。原因是上一版写死 200px（宽屏档），而侧栏卡片的屏
  只有 220–300px 高 —— 200 封面 + 歌名 + 歌手 > 屏高，`.mp4-screen` 的 `overflow:hidden` 直接裁。
- 正解：`.mp4-screen-v.is-nolyric .mp4-lcd-head { height: 100% }`（屏高是确定值），
  封面 `height: clamp(96px, calc(100% - 56px), 200px)` + `aspect-ratio: 1/1` + `width: auto`，
  56px 是留给歌名 + 歌手 + 间距的；`.mp4-cover-placeholder` 用 100%/100% 填满。
- 为什么这次百分比能解、上次不能：这次百分比的参照是 `.mp4-lcd-head`（`height:100%` 确定）；
  上次参照的是 `.mp4-cover` 自己（`flex:0 0 auto`，宽高都由内容决定）→ 循环依赖算成 0。
- 实测三档（1440 / 1280 / 1600）：屏 304×299 / 264×249 / 259×243，封面 200 / 174 / 168，
  歌手底距屏底还有 26–50px，`overflow=0`；430 窄屏 161/236 同样不裁。
- 调大/调小只改那 56：歌手可能折两行的曲目（多艺人署名）要留更多，别压到 40 以下。

#### 2026-12-14 · 字体再裁一次（补「欸」）

- 歌单补完歌词后 `verify-site.py` 报缺「欸」；`backup\fusion-pixel-…-full.woff2` 与
  `%TEMP%\fusion-fonts\{pixel,bold}` 都还在，重跑 `make-pixel-fonts.py` 后子集 8000 字、
  正文 189 KB / 标题 191 KB，缺字回到 1 个（闝 —— Fusion Pixel 本身没有这个字，改不动）。

#### 2026-12-13 · 自定义光标：评估过，方案留在 docs（未实施）

- 站里没有任何光标素材，`vendor\xp-css\XP.css` 也不含；`C:\Windows\Cursors\*.cur` 是微软版权、
  不能随站点分发，网上「XP 光标复刻」仓库多是 `.cur` 且许可写法不一。结论：要做得自己用
  Pillow 画 32×32 透明 PNG（`py -3` 环境里 Pillow 12.3 可用）。
- CSS 侧两个坑：`cursor: url(...)` 后面**必须**跟关键字（`auto` / `pointer` / `text`），
  否则整条声明作废；规则要包在 `@media (hover: hover) and (pointer: fine)` 里，触屏才不受影响。
- 光标**做不了动画** —— 浏览器会忽略 GIF / APNG 的帧，忙碌光标只能画静态沙漏。
- 方案全文（图片清单、热点坐标、CSS 片段、验证清单）：`docs\自定义光标.md`。

#### 2026-12-13 · 《写作参考》并入 README 与文章模板，网站下线

- 那篇文章（`/writing-reference/`）本来是给自己看的写稿清单，却挂在「随笔」分类下对外可见。
  内容拆成两处维护：**README 第 2 节**（2.2 补了代码块/表格/`#` 规则，新增 2.7「排版约定」）
  和 **`scaffolds/post.md` 的注释**（字段速查 + 四个坑 + 顶格规则 + 指向 2.7）。
- 下线方式是文章 front matter 里加 **`published: false`**（Hexo 内置开关）。文件留在
  `source/_posts/`，但不出页面、不进 `/blog/` 列表、不进分类页标签页；删掉这行再
  `npm run build` 就恢复，网址仍是 `/writing-reference/`。
  2026-12-13 晚按站主要求再挪一步：文件已移到 **`source/_drafts/`**（Hexo 默认不渲染
  草稿），`published: false` 留着当第二道锁 —— 连 `hexo server --draft` 也不放出来。
- ⚠ **`_config.yml` 的 `exclude` 对 `_posts` 里的 `.md` 不生效**（2026-12-13 实测：
  `'_posts/写作参考.md'` 与 `'**/写作参考.md'` 两种写法都照旧生成，而同一份列表里
  `images/decor/README.md`、`vendor/xp-css/README.md` 是有效的）。藏文章只能靠
  `published: false`（或挪进 `_drafts`），别再往 exclude 里加文章试。
  ⚠ 顺带：`exclude` 只用 `hexo generate` 也清不掉旧产物，必须 `npm run build`（含 clean），
  否则 `public/writing-reference/` 会留在原地继续可访问。
- 连带收拾：5 个审计脚本默认把 `/writing-reference/` 当「文章页样品」，全部换成
  `/about-bcy/`（`audit-a11y` / `audit-contrast` / `audit-design` / `audit-type` /
  `probe-icon-dark`）。
  以后再有文章下线，先 `grep -r 旧permalink tools/` 一遍。
- `verify-site.py` 相应改了：读了 `published: false` 的文章直接跳过「网址在产物里找不到」
  这条检查（原先会把下线文章报成 permalink 写错），并在输出里列一句「N 篇未发布」。
- 7 篇随笔的头部注释统一替换成新模板（原来长短不一：321～861 字符，早期几篇只剩半截）。
  注释不参与渲染，但改动仍需重新构建。
- 缺字的原因查清了：剧增的 15 个日文汉字来自**音乐数据**（`music-tracks.yml` 的曲名
  「闇祭」「夢見るお飾りドール」「鳳凰嚶々応唱哀歌」等 + `music-lyrics.yml` 歌词），
  跟新写的文章无关。已重跑 `make-pixel-fonts.py`（源用 2026.11.10 的
  `fusion-pixel-12px-proportional-zh_hans.otf.woff2` + fusion-bold 同名文件），
  缺字 17 → **1**，正文/标题字体各 178 KB → 188 KB。旧字体备份在
  `backup\fonts-2026-12-13\`，全量正文体在 `backup\fusion-pixel-...-full.woff2`。
- 剩下那个「闝」在 Fusion Pixel 的 38213 个字符里根本没有（`嬷嬷` 有、`闝` 没有），
  重跑也补不上，只能改词或接受单字回退。

#### 2026-12-13 · 警告图标改「黄底红叹号」，任务栏 404 也认这张画

- `icon-warn` 从 IconPark 的「灰描边黄三角 + 白感叹号」换成**黄底圆角方块 + 红色感叹号**。
  改在 `scripts/xp-icons.js` 里对 `GLYPHS['icon-warn']` 做**运行时覆盖**（`GLYPHS` 就是
  `tools/icons/smooth-glyphs.js` 那份数据），**不要**去手改 `smooth-glyphs.js`：那是
  `emit-smooth.js` 的产物，重跑就覆盖；而 `node_modules` 里 icon-park 的包是空的，重跑
  本身也会失败（见 2026-xx 那条 emit-\* 事故）。
- 配色取本站色板：`#ffd24a` 黄 + `#ef5b52` 红 + `#6b7480` 描边。实心方块比三角在小尺寸下
  更像「警告牌」：16px 壳里黄面占比更大，深蓝标题栏与浅灰任务栏上都够醒目。
- 任务栏那个灰问号是 `icon-fallback`（`START_ICONS` 里没有 `/404.html` 键时的兜底）。
  在 `scripts/xp-taskbar.js` 的 `START_ICONS` 补 `'/404.html': pixOrThrow('icon-warn')`，
  当前页图标的 pathname 归一化只去 `index.html` 尾，所以键就是 `'/404.html'`。
- 连带影响（有意为之）：`xp-taskbar.js` 运行时报错弹窗也用 `#icon-warn`，跟着一起变；
  开始菜单/首页瓦片走 `theme.config.menu` 的 url，不受这张表新增键影响。
- 验收：`public/js/xp-taskbar.js` 的 `PAGE_ICONS` 里有 `"/404.html"` 键；1440 宽截图里
  标题栏与任务栏两处都是黄底红叹号；`verify-site.py` 全过。
- ⚠ 本地 `hexo server`（4010）不热重载 `scripts/`，改完图标必须重启它，否则截图还是旧的。
  只想看 `public/` 的构建结果时，`py -3 -m http.server 4011 --directory public` 更快。

#### 2026-12-13 · 404 页：正文红图标换成标题栏警告图标

- 内容区左侧那张 44px 的红色 `images/404/error48.png` 删掉（文件 12-14 已从
  `source/images/404/` 一并清除），改成**标题栏左上角**的 16px `#icon-warn` —— 全站图标库现成资产
  （黄三角 + 白色感叹号，定义在 `scripts/xp-icons.js`），与其它窗口标题同一套 `inline-icon`
  结构，不用新增图片、不用登记，`icon-warn` 本来就在 `ICON_ALWAYS` 里必注入。
- `.xp-404-icon-img` 规则随之删除。`.xp-404-dialog` 仍是「正文 + 右侧 1:1 表情包」两段 flex，
  ≤860px 隐藏表情包位（原有规则，窄屏截图里看不到它属正常）。
- 验收：`public/404.html` 里 `<use href="#icon-warn"/>` 与 `<symbol id="icon-warn">` 同时存在；
  `verify-site.py` 仍全部通过。

#### 2026-12-13 · 全站过时内容审计（注释、指引、口径对齐现状）

- **旧路径收尾**：`source/css/xp-custom.css` 已不存在，还有 9 处注释指向它（首页便当格排布、
  404 样式位置、minify 背景、taskbar 头注释、`11-home-overrides.css` 等），全改到 `source/_css/`
  对应分片；`source/vendor/xp-css/` 的 README 与 XP.css 头注释同步。
- **旧单文件行号**（「第 877 行」「第 1466 行」「第 2774 行」）拆分后一律指错，改成按选择器或
  小节描述——以后注释里别再写行号。
- **README 节号**：旧版 §0.1 / §5.1 / §6.1 / §6.3 / §10.3 / §12.2 / §13 / §14 / §15 共 20 余处
  引用，按新篇目改写（点赞→§5、字体与图标→§10、安全→§11、红线→§12、数据→§6、图片→§3）。
  `verify-site.py` 运行时打印的「13.7 节」「13.3.3 阶梯」「5.2 语义表」也换成描述性说法。
- **数据口径**：`works.yml` 末期分期「2026 年 6-10 月」→「2026 年 6 月至今」（`xp-content.js` 的
  `WORK_DEFAULTS` 同步）；`quotes.yml` 的字数口径统一为**实测 69 字**——旧注释自相矛盾，
  既写「90 字以内」又说「最长那句 63 字已顶满」，而当时真正最长的是 69 字。
- **事实纠错**：`works/index.md` 原写「wip 数据在 works-wip.yml」（文件已删，现在在 `works.yml`
  的 `wip:` 段）；`todo.yml` 原写「首页账户卡右下角的待办数字也来自这里」（首页没有待办区域，
  待办只在 /blog/ 侧栏）；`deploy.yml` 原写「首次启用前必须先 git add 字体与装饰图」（早已入库）。
- **注释换行丢失**：`xp-content.js` 的文件头与点赞段有整段被挤成一行（`{% xp_num <键  %}`、
  `* 现在页面里…` 都粘在前一句末尾），按原意重排。
- **注释里的标签会被执行**：`games/index.md` 注释里写着 `{% xp_apps pane … %}`，Hexo 照旧执行，
  等于多生成一份隐藏窗口；已改成纯文字描述。
- **示例别用 Markdown 链接语法**：`verify-site.py` 的文档死链检查抓到 README 里的
  `![](/images/works/图名.jpg)` 示例（字面 `](` 会被当成真链接）。示例改成描述写法。
- 验收：`npm run build` 97 个文件、`verify-site.py` 全部通过（4 项为原有提醒）。

#### 2026-12-13 · 架构整理：CSS 拆分、配置合并、脚本归并、文档重写

- **CSS 从单文件拆成 14 片**（`source/_css/00-fonts.css … 13-player.css`），`scripts/build-css.js`
  按文件名排序拼接成 `/css/xp-custom.css`。判据：拆分前后拼接结果**逐字节一致**，产物 SHA256
  `973de94a…a6b4`（170528 B）不变。**行为变化**：样式从此是构建产物，改分片必须重新生成，
  浏览器刷新看不到（旧版「改 CSS 只需刷新」的经验作废）。
- **分片目录必须 `_` 开头**：Hexo 不复制 `source/_*` 到 public，所以源码不会以 `/css/00-fonts.css`
  之类的形式漏发布。实测 `source/_csstest` 无产物。
- **`verify-site.py` 的审美门禁原本直接读 `source/css/xp-custom.css`**，拆完会 fail「缺少唯一真源」。
  已改成读 `source/_css/*.css` 拼合全文；「组件样式外泄」那条从「排除单个文件」改成「排除整个
  `_css` 目录」，否则自己会把自己报成外泄。
- **主题配置合并成一份**：删掉 `themes/minimalism/_config.yml`，默认值并入根 `_config.minimalism.yml`。
  已验证 Hexo 8 允许主题没有配置文件，`theme_config` 深合并照常；40 个页面 HTML hash 逐页不变
  （唯一变化是加密文章，salt 随机，属正常）。
- **脚本归并**：`_xp-route-js.js` / `_xp-icon-css.js` → `scripts/lib/`；`xp-icon-css.js` 的生成器
  并入 `build-css.js`；重复的 `esc()` / `json()` 收进 `lib/util.js`。`tools/icons/verify.js` 的
  require 路径同步改成 `../../scripts/lib/icon-css.js`。
- **菜单 `[7]→[3]` 直接开文件已整体移除**（12-13 五轮）：站主要求改源码统一走 README 的路径表、
  用记事本或 VS Code 自己打开，菜单不再代开文件。`[7]` 现在只剩「开预览」和「更新歌单」。
  这条留着的价值只有一个：那个子菜单曾经存在，历史记录里的「`[7]`→`[3]` 第 2 项」指的是它。
- **体积**：删 `.edge-audit`（300 MB 临时 Edge profile）、`.screenshots`、两个旧 `backup/` 快照和
  6 个空文章资源目录，仓库 417 MB → 114 MB。`backup/` 从此只留最新一份。
- **文档**：`README.md` 原稿 747 行（含历史决策）先归档为 `docs/操作手册-详细版.md`，后在 12-14
  删除——其内容与 `docs/lessons.md` 大量重复；`README.md` 已是面向新手的操作手册（现 368 行），
  `docs/架构说明.md` 讲六层结构与冗余处理，本文件承接历史决策。两份文档分工写在 README 开头，
  别再互相抄。
- **`xp-breadcrumb.ejs` 归档**（12-13 二轮）：2026-11-30 写的文章页面包屑草稿，从没被 include、
  也没有 `.xp-crumb` 样式（`grep` 全仓 0 命中，产物 0 处，git 里也从未出现过），最终决定**不接入**，
  移到 `tools/_archive/`。理由：文章页的信息栏分类本身可点、侧栏有「浏览」卡，面包屑只是把同样的
  链接换个位置重复；而它把 `/works/`、`/blog/` 写死，接上就多一个「导航改了它不跟」的隐患。
  真要用，`tools/_archive/README.md` 里写了三步。

#### 2026-12-13 · 图片管线修复、3 篇旧作品迁移、菜单脚本加固

- **`picture_snippet` 必须带路径前缀**：图在 `source/images/works/`，文章网址是 `/work-<短名>/`，
  裸相对名的 `xxx-800.webp` 会被浏览器解析成 `/work-xxx/xxx-800.webp` → 404。函数现在有 `base`
  参数（公共目录传 `/images/works/`，图在文章资源夹时留空）。**批量导入脚本以前一直写裸名，
  等于它生成的正文片段从来没对过**——全站 `<picture>` 0 处就是证据。
- **`img:` 统一到 1600**：它只喂 `og:image`（`head.ejs`），爬虫和社交平台取，不占访客流量；
  `--no-large` 时自动退回 `-800.jpg`（旧版 `make-work-images.py` 会照样打印 1600，指向空文件）。
- **短名只认 ASCII**：原来用 `c.isalnum()`，中文也能通过，网址变成 `/work-%E5%B0%8F%E5%B1%8B/`。
- **中文兜底短名的哈希改用完整路径**：只用文件名的话，不同子文件夹里的同名 `01.png` 会撞名，
  后一张被当成「已存在」静默跳过。`collect()` 也改成按完整路径排序，导入顺序不再依赖文件系统。
- **备份落点合并**：`work_images.backup_target()` 一处实现（同名不同内容加 6 位哈希），两个上传
  脚本共用，不会出现「批量会去重、单篇只会跳过」两种行为。
- **3 篇旧作品迁到新管线**：以 `backup/images-original/works/` 的原图为源，重出 `-800` 与 `-thumb`
  （WebP + JPEG），正文 markdown 图换成 `<picture>`，`img:`/`thumbnail:` 指向新文件，删掉三张全尺寸
  `character.jpg / landscape.jpg / sketch.jpg`。三张都用了 `--no-large`：那三份 1600 只作 og:image，
  存着没人看（sketch 那份 460 KB），`img:` 直接指向 `-800.jpg`。`landscape-v1.jpg` 是对比图，保留。
  访客单页下载：素描 268 KB → 94 KB；`source/images` 总量 3.17 MB → 1.69 MB。
- **`optimize-images.py` 归档**：写死 `sketch/landscape/character` 三个短名、只吃 `.jpg`、长边 1200，
  命名与新管线（`-800`/`-1600`/`-thumb`）不一致——旧作品一直挂全尺寸大图就是它的锅。
- **菜单 `[4]` 备份范围补齐**：加 `source\_css`（样式现在是源码分片）与 `_config.yml`、
  `_config.minimalism.yml` 两份配置；备份完只留最新一份（按 `yyyy-MM-dd_HHmm` 匹配，
  `backup/images-original/` 不动）。
- **菜单 `[5]` 撤回要说清未跟踪文件**：`git checkout -- .` 只恢复已跟踪文件，新建的还在。现在先列出
  `??` 项并提示手动删——11 月那批工作成果就是这样丢的（见下一条）。
- **预览启动改轮询端口**：原来固定 `Start-Sleep 6`，冷启动 7~8 秒会误报「启动失败」，机器快时又白等。
- **菜单 `[7]→[3]` 直接开文件：加了又撤（同一天）**。撤的原因：站主要求「改动文件仍按 README
  的路径自己打开」，菜单代开等于多一条要维护的路径表——文件一改名，菜单和 README 两处都得改。
  过程里留下的两条可复用经验：
  ① `Select-String -SimpleMatch` 现算行号（`03-window.css` 的 `xp-404-`、`profile.yml` 的 `tagline`），
  比在文档里写死行号可靠；
  ② Win11 记事本是商店版，`notepad.exe` 只是启动器，`Start-Process -Wait` 可能立刻返回——
  凡是要「等用户编辑完再做下一步」的脚本，都得额外等刚启动的记事本进程退出，否则会在人还在打字时动手。

#### 2026-11-14 ~ 11-30 · 首页/播放器/彩蛋三大批（**成果已丢失，仅存结论**）

> 这三批改动从来没进过 git。12-13 核查：`site-banner`、`--wallpaper-veil`、`xp_site_title`、
> `xp-desk.js`、`xp-crumb` 在全仓 **0 命中**，最后一次提交还停在「标签云窗封顶 261px」——
> 说明中途有一次菜单 `[5] 撤回改动` 把已跟踪文件退回了 HEAD，只有未跟踪的新文件（如
> `xp-breadcrumb.ejs`）留在原地。所以下面记的是「当时做了什么 + 踩过什么坑」，不是现存功能；
> 想恢复只能重做。原始日志（另一工具写的 `.workbuddy/memory/*.md`）在 12-13 摘要后删除。

**跨域音频铁律（最重要，重做播放器时别忘）**：歌单直链是 `music.163.com` 的 302 跳转，响应无
`Access-Control-Allow-Origin`。一旦 `createMediaElementSource(audio)`，音频被改道进 AudioContext，
跨域无 CORS 媒体输出全零——**播放器表面正常、全站静音**，补 `crossorigin="anonymous"` 也救不了
（连加载都会失败）。频谱条只能做纯 CSS 装饰（`.is-playing` 点亮 + 柱子 keyframes 错开）。

**挪组件先删旧位置**：works 页重排时忘了删页尾播放器，一页两台、19 个重复 `id`，
`getElementById` 全部失效，被 `verify-site.py` 的重复 id 检查抓出。

**flex 溢出**：卡片是 `column-flex + align-items:center` 时，标题栏是 shrink-to-fit，`min-width:0`
无效；要让长标题省略、不撑爆卡片，得给那一层显式 `width:100%`（11-15 试了三版才定）。

**CSS 优先级三坑**：`--face` 是渐变，`background-color: var(--face)` 整条失效，必须 `background`
简写；`.xp-window-btn.close` 的透明底特异性压过普通键面，要挂 `[data-action]` 提权；借别人的类名
（`xp-window-btn close` + `data-action`）会连官方红叉背景图一起吃进来，得三档（常态/hover/active）
都 `background-image:none`。

**审计前先确认端口上的服务是新的**：4010 残留的 `hexo server` 进程会吐旧 HTML/JS，让无头浏览器
审计全部通过却全是旧页面；先 `curl` 校验拿到的 JS 里有新代码，或先清监听。

**其余做过的事（供重做时对照）**：首页标签云↔捏鸭窗对调、文章页侧栏重排「目录→搜索→播放器」、
标签云 `tagCloud(10)` + 「全部标签」药丸、托盘「继续播放」chip（读 `xp_music_state_v1`，调
`XP_MUSIC_TOGGLE`）、动态 favicon、时钟 hover 显示「本站已运行 N 天」、开窗微动画、桌面右键菜单
+显示属性（4 档纯 CSS 渐变壁纸，明暗成对）、开机动画、VME50 暗号蓝屏、关光所有窗口弹错误窗
（后加「恢复」按钮，`empty_desk.error_restore`，撤掉了「每会话只弹一次」的 sessionStorage 闸门）、
关机级联 6 扇 + 点空隙直达蓝屏、便签右下角撕角关闭、播放器品牌条两枚镜像音符。
11-30 那批还有：壁纸加深色蒙层 `--wallpaper-veil`（浅 0.45 / 深 0.55）、首页 `.site-banner`
（文字读 `_config.yml` 的 `title`/`description`，helper `xp_site_title`/`xp_site_desc`，避免双真源）、
「最近作品」641px 以上四列网格、`profile.yml` 的 tagline 改「点点看都有惊喜喵」。

#### 2026-11-09 · 删除 `/categories/` 总页（分类轴与分区重复）

- **只删总页，子页与 front-matter 都留着**：`/categories/作品/`、`/categories/随笔/` 等 5 个子页
  是文章页 meta 里「作品 › 角色设计」那条链的落点（10 篇文章都有），删了就 404，还会让 meta
  里那半句分类信息没处去。删的只是那个「5 行数字」的索引入口。想连子页一起去掉，得同时
  拆掉文章 meta 和 `xp-seo.js` 的 categories 收录，那是另一件事、收益也更小，别顺手做。
- **分类的增量信息本来就是 0**：5 行里 3 行是作品子分类（与 `/works/` 的标签筛选同一批）、
  随笔 = `/blog/` 主体、作品 3 篇 = `/works/` 列表。分类是**分区结构的影子**；标签才是横切的
  那条轴（媒介/题材）。所以标签索引留着，分类索引删。
- **删 1 个文件，动 7 处引用**：`source/categories/index.md`（`git rm`）、首页「小站数据」的分类行
  （连带 `num('categories')` 与 `allCategories()` 成了死代码，一起删）、侧栏「浏览」卡的分类瓦片、
  单栏页导航条最后一条、`audit-design.js` 的页面清单、`verify-site.py` 的两处名单、README。
- **`verify-site.py` 加了条反向断言**：`public/categories/index.html` 再出现就报错。Hexo 不会删除
  「不再生成」的路由 —— 这页最容易的复活方式不是有人手写回来，而是 `public/` 里留着上次构建的
  残骸（所以删路由类改动之后必须 `hexo clean` 再构建，这次是 `npm run build` 自带的那步清掉的）。
- **侧栏「浏览」卡 3 列 → 2 列**：瓦片 5 → 4 块后，3 列会排成 3+1、右下空两格，比原来（3+2 空一格）
  更难看。侧栏宽度放 2 列正好 2×2（瓦片 87 → 134px）。选择器限定 `.xp-aside`，首页「快速导航」
  自己有 `.bento-nav` 的 2 列覆盖，不受影响；≤640px 本来就是 2 列，等同无操作。
- **「小站数据」反而更好看**：6 行 → 5 行，卡片高度没变（261px，`.stat-row` 由 space-between 撑开），
  行距 ~29 → ~43px，不再挤在卡片上半截。
- 量：产物 90 → 89 files、sitemap 32 → 31 条、`grep -c 'href="/categories/"'` 全站 33 → 0。
  `verify-site.py` 全绿（4 项既有提醒）。

#### 2026-11-09 · 窗口拖拽（P1-5）：按住标题栏把窗口挪个位置

- **用 `transform: translate`，不改 `left/top`**：`.xp-window` 在便当格里是 grid item，
  改 `left/top` 得先 `position: relative`，而 `.content-container` 本来就拿 `relative`
  当定位基准 —— 两者会撞到同一个包含块语义上。transform 不参与 layout，拖走一扇窗就在
  原位留个洞，正是「窗口被挪开」该有的样子。
- **拖动期间必须摘掉 `.xp-window` 的 `transition: transform 0.2s`**：不摘的话每一帧都在
  插值里，手感是「拉橡皮筋」，越拖越滞后。`is-dragging` 这个类只管这一件事 + 关掉
  `user-select`（否则按住标题栏拖会把标题文字刷蓝）。
- **水平方向必须让整窗留在视口内**，这条是实测逼出来的：第一版按「至少留 160px 可见」
  写（160 = 按钮区 78 + 80 抓握区，取 80 时露出来的正好全是按钮，窗口再也抓不回来），
  结果 1440 视口下把窗推到右下角，`scrollWidth` 从 **1423 涨到 1590** —— transform 溢出的
  部分会计入 scrollable area，整页多一条横向滚动条、能左右晃。收益只是「更像桌面」，
  代价是整版错位，不划算。现在 `left ∈ [0, vw - width]`，窗口比视口宽时（窄屏外壳）
  `maxLeft` 取 0，锁死不动，同样不溢出。
- **垂直只要求标题栏留 60px 在视口内**：整窗约束会让 900px 高的页面外壳一步都移不动。
  多出来的高度只是让页面变长，滚一下就能看全（实测拖到底 `scrollHeight` 不变，因为
  文档本来就比视口长）。
- 三个细节：按钮区 `closest('.xp-window-btn')` 提前 return（点最小化/最大化/关闭不会
  顺手把窗拖走，实测 `moved=false`）；3px 死区（点标题不产生位移）；**双击标题栏复位**，
  连 `zIndex` 一起清 —— 只清 transform 的话复位后还压着别的窗口。
- **不做位置记忆**：刷新回原位才像「页面」，记位置像「桌面」，而这里是前者。
  触屏/无悬停设备（`matchMedia('(hover: hover)')` 为假）整段不挂 —— 拖窗会抢走滚动。
- 拖走窗口后**原位留白是设计，不是缺陷**：`.xp-bento` 的行高由 grid item 撑，item 还在，
  格子不会塌。别去补「占位阴影」之类的东西，那会让留白看起来像加载失败。

#### 2026-11-09 · 列表页徽标 / 焦点余辉 / 快速启动栏 / sprite 幽灵 / 死代码清理

- **「详细信息」视图是整套拆掉的，不是隐藏按钮**：单一卡片视图，表头行、`xp-c-*` 列序类、
  `xp_card_view_actions` helper、`/js/xp-card-view.js`、`head.ejs` 的首帧 `data-card-view`
  同步脚本、`xp-view-switch.ejs` 整个文件、CSS 里 `html[data-card-view="details"] …`
  整段（约 5.3KB）全删。只留 CSS 不删按钮，将来改回来还得再挖一遍。
- **置顶 / 加密换成文字徽标 `.xp-mark`**（置顶暖橙 `--xp-status-doing`、加密中性灰），紧跟标题
  右侧 6px。三处理由：16px 的锁和别针在小尺寸下轮廓不可辨；有词就不依赖 hover tooltip；
  不再用 `margin-left: auto` 顶到卡片右缘（那样徽标离标题 430px，看不出属于哪条）。
  **类名不能用 `.xp-badge`** —— 那是作品卡「开发中」的类，同名会覆盖 `display/padding/
  border-radius` 等 6 组声明，`verify-site.py` 的重复声明检查当场报出来。深色模式走
  `html.dark` 覆盖，不另写一套色值。
- **`相关文章` 里还藏着旧挂锁**：列表用的是老 sprite `#icon-lock`，卡片徽标改文字时漏了这一处。
  统一后全站 `#icon-lock` / `#icon-pin` / `.xp-pin` / `.xp-lock` 引用数都是 0。徽标放在
  `<a>` **内部**（点标题和点徽标是同一个动作），列表行高比卡片标题紧，单独压了 2px 基线。
- **每页底部 150px 幽灵空白**：注入 sprite 的 `<svg id="xp-icon-sprite">` 没有隐藏规则 ——
  `<symbol>` 自己不画，外面这层 `<svg>` 是行内元素，不写尺寸就按 SVG 默认 **300×150**
  参与排版。原注释写着「统一收进隐藏 `<svg>`」，但规约在主题层瘦身时丢了（连 `*/` 一起丢，
  后面整段被吞进注释）。补 `position:absolute; width:0; height:0; overflow:hidden`
  —— **不用 `display:none`**，个别浏览器会让 `<use>` 失效。`/tags/` 文档高 1129 → 976。
- **焦点环 1.2s 余辉**（`/js/xp-focus.js`）：只打 `.xp-ring-dim` 标记，CSS 只覆盖
  `outline-color` 与 `box-shadow` 的过渡。四种行为分开处理 —— 鼠标点出来的淡出、键盘一按
  立刻恢复（键盘用户永远看得见环，不牺牲无障碍）、输入框只淡环不 `blur`、点别处立即清除。
  **判据是 `pointerdown`（capture）置标记、`keydown` 清标记**，不是猜交互方式。
- **快速启动栏**：固定 5 个，**先剔除当前栏目再取前 5**（不是取前 5 再剔除，否则菜单加到
  6 项时这一排永远缺一格）。判据在构建期用 `locals.path` 归一化（`/works/` 与
  `works/index.html` 同一写法），HTML 出门就是 4 个图标，没有「先显示再消失」的闪动。
  **hover 必须用暗底 + 白色内描边**，不能用浅色高亮：调色板图标的盘面本身就是
  `fill="#ffffff"`，浅色高亮一叠上去白配白，只剩灰轮廓（站主截图报「绘画图标不显示」）。
- **单栏页导航条收成一条工具条**：灰面 + 一圈描边 + 前面「前往」二字，宽度 `fit-content` 居中。
  铺满时 `/games/` 内容列 1240px、按钮只占左边 400px，右边空成一条灰带子。390px 下自动
  换行，`scrollWidth` 373 < 390 无横向溢出。
- **标签云窗回滚到高度随内容**：`align-self: stretch` → `start`，整段「窗内撑满 + 行距均分 +
  窗底页脚」删掉。原因是标签少时行距被撑开，比窗外留白更扎眼。代价是同一横带里空出 104px
  （先右侧两窗 261px，标签窗 157px）。**别再调行距去对齐底边**；真要齐平，得让同带两窗
  也收到内容高度。标签多了以后这段空白会自己消失。
- **死代码清理（判据换了才没删错）**：
  - 4 个 CSS 变量零 `var()` 引用：`--xp-blue`、`--xp-bg`（含深色覆盖）、`--bubble-fold`、
    `--bubble-w`。后两个只在**注释**里出现，第一版扫描把注释里的 `var()` 也数成了引用。
  - 11 个图标从源里消失（75 → 64）：`art-guide / book / bulb / game-guide / image /
    media-collapse / media-expand / media-eye / pin / tech-guide / nav-guides`。
    **判据必须是产物里有没有 `id="icon-xxx"`** —— md 里写的是 `icon='chart'`，由模板拼成
    `#icon-${icon}`，源码 grep 全名永远是 0 次，`chart / clipboard / clock / compass /
    duck / search` 六个活图标差点被误删。删除要连带四处（`park-map.js`、
    `park-recolor.js` 的 TINT 表、`emit-smooth.js` 的 `FILL_CLOSED` + 自绘覆盖、
    `verify.js` 的 `need` 名单），否则下次重跑 generation 又原样复活。
  - `START_ICONS` 的 `/tools/` `/guides/` 两条：这两页已是 `post-hide.js` 生成的裸 meta
    refresh 跳转页，不渲染任务栏，「给当前页认路」从改跳转那天起就失效了（`icon-wrench`
    留下，`/games/` 工具卡在用）。
  - `search:` 整块与 `toc: false`：全站无读取者；`export-config.js` 收敛到只导
    `window.is_post`（唯一读取点）。**`articles_category` / `articles_per_page` 不能删** ——
    它们被 `post-hide.js` 用 `cfg.xxx` 裸名读，形式上看不出在引用。
  - `static_link` helper **不删**：`filters/img-handle.js:23` 在用它，只是被
    `lazyload_enable` / `photo_zoom` 两个关着的开关挡在不可达分支里。
- **`start-edge.ps1` 的端口是单点故障**：`port.txt` 写了 9635 而 Edge 实际在 9864 监听，
  `cdp.js` 连不上；根因还有一层 —— 文件写失败抛出时 Edge 已经起来了，外层退出码又被
  末尾的 `Start-Sleep` 覆盖，这个不一致没人发现。三处修改：① 启动后按**真实监听端口**
  回写（从进程命令行反解，再 `Get-NetTCPConnection` 确认），不信传进去的参数；
  ② 写文件失败不致命（`try/catch`，Edge 已可用）；③ 额外在 profile 目录留一份
  `cdp-port.txt`（本次运行新建的目录，几乎不可能写失败）。`cdp.js` 侧加三层回落：
  `port.txt` → 各 profile 的 `cdp-port.txt`（新→旧）→ 扫 9600–9899。实测把两处都写坏后
  仍能连上，扫描兜底 57ms。

#### 2026-11-08 · 三处点击目标补到 24px；「任务栏压内容」结案

- **先量再改**：全站可点元素 1440/390 两档实测，低于触控最小尺寸 24px 的只有三处：
  窗口按钮 21×21（每页十几个）、托盘按钮 27.2×23.2、「屏蔽模式」的 label 82×18.4。
  复选框本身 13×13 **不是问题** —— 整条 label 才是热区（点字也能勾上），补 label 就行。
- **窗口按钮 21 → 24，图标仍是 21**：`background-size` 钉死 21px，多的 1.5px 是四周一圈
  底色，看上去只是按钮略厚。标题栏 28px 实测没涨高；间距仍 2px，两个 24px 热区中心距
  26px，24px 的判定圆不互相咬（WCAG 2.5.8）。**别用「隐形热区」（`::after` 外扩）做这件事**：
  相邻按钮 gap 只有 2px，外扩必然重叠 —— 点错比点不到更糟。
- **托盘按钮 23.2 → 24**：任务栏 36px 高，抬 0.8px 什么都碰不到。10-13 那条「XP chrome 不改」
  的注释补了说明：不改的是**按触摸屏的 40px 放大**，24px 是可点性下限，两码事。
- **「任务栏压内容」是量法问题，不是布局问题**：5 页 × 1440/390 实测，滚到文档末尾时
  正文与任务栏相交面积恒为 0（body 已让出 36+20px）。之前记的「快速导航 206 616px²」是
  在滚动中段量的 —— 固定底栏在滚动中段必然盖住内容，任何站都这样。结论记录在 README 12.2。
- **顺带结案**：`/guides/page/1..5/`、`/tools/page/1/` 这些分页产物**不是孤儿页**，
  是 11-03 就做好的 noindex + canonical 跳转桩（verify-site 的「跳转页不带样式表」断言
  一直在管着它们），挂了半个月的疑虑可以销了。

#### 2026-11-08 · hello-world 改写成《写作参考》；断点悬案结案

- **改写而不是删**：Hexo 默认示例是「随笔」里唯一的英文文章，删了可惜、留着扎眼。站主拍板
  改写成中文化写作参考（front matter 速查 + 正文元素示例 + 排版约定），网址
  `/hello-world/` → `/writing-reference/`（中文标题 + 英文 `permalink`，站里一贯的做法；
  旧网址无外链、无收藏，直接 404 不补桩）。
- **连锁反应要一起收**：原文挂着「生活」标签且是唯一一篇 —— 写作参考不是生活，标签随之删除，
  `/tags/生活/` 页不再生成（产物 90 → 89、sitemap 33 → 32、标签云 9 → 8）。全站产物
  grep 无 `/hello-world/` 残留；audit-a11y / audit-contrast / audit-design / audit-type /
  probe-icon-dark 五个探针的默认页列表同步换新。
- **断点悬案结案：不改**，逐档理由在 README 12.2。六个补丁档里只有 901/1201 是「可以无损合并」的，
  合并的收益是两个数字，代价是一轮全站回归 —— 性价比为负，翻篇。

#### 2026-11-08 · 单栏页补站内导航条（`xp_browse_bar`）

- **先实测再定方案**：当时待办写「没有常驻主导航」，逐页数页面内导航链接后发现问题
  根本不在「缺导航条」—— 带侧栏的页面有「浏览」卡（虽然要滚到底），真正裸奔的是
  五个单栏页（/works/ /tags/ /categories/ /games/ /thanks/，1440 和 390 两档实测链接数都是 0）。
  「加一条可见的顶部导航」是把半天花在破坏 XP 隐喻上，不做。
- 标记真源在 `scripts/xp-content.js` 的 `browseBarHtml()`：同一份输出注册了 helper
  （`xp_widget_search` 那样的 EJS 用法）和 tag（`{% xp_browse_bar %}` 给 markdown 页面）。
  **tag 回调的 this 也是模板 locals**（hexo 用 `Reflect.apply(fn, context.ctx)`），
  所以 `this.path` 两个入口都拿得到，当前页 `aria-current="page"` 不用页面自己传。
- 条目跟任务栏菜单同序（首页/绘画/文字/游戏/归档）+ 标签/分类；**/thanks/ 没有
  aria-current 是正常的** —— 致谢页不是分区，不在条目里，别当 bug 修。
- 位置统一放在 `.xp-page-player` 上方，CSS 宽度规则与播放器那组完全一致
  （`:has(.xp-index-page)` 900px / 全宽 1363px），实测两边左右边缘对齐、间距 18px。
- 390px 下按钮自动换行成两行，行内高度 34px（640 触控补丁生效，≥24 达标）。
- 回归对比踩了和上轮一模一样的坑：**`git stash` 之后两次 build 都是 HEAD 版**，
  diff 当然干净 —— 对比必须在 stash 前后各构建一次。重做后 39 个文件有差异且全部
  归因：28 个纯 CSS `?v=` 版本号、6 个单栏页导航条本体、sitemap 的 lastmod 时间戳、
  atom/rss/大烧烤的加密 salt（既有随机）。

#### 2026-11-07 · 搜索进侧栏；构建产物字节级可复现

- 搜索框唯一真源 `searchBoxHtml()`（helper `xp_widget_search` + 标签 `{% xp_search_box %}`），驱动脚本外链 `/js/xp-search.js`；`after_render:html` 见到 `data-xp-search` 就自动挂载 —— 调用方不用记得引脚本。侧栏卡位置在播放器之后（播放器第一张卡是 11-04 定的）。
- **id 不能用全局计数器**：`searchBoxSeq++` 生成的 id 在 15~29 之间漂（页面渲染是异步的）；按用途定死（`-widget` / `-box`）。同类非确定性也在 sitemap：`locals.get('pages')` 的顺序随 processor 完成先后变，`xp-seo.js` 输出前按 `loc` 排序 —— 现在除加密文章的 salt/iv 外，全站产物字节级可复现，回归对比可直接逐字节 diff。

#### 2026-11-07 · 加密文章标签退出索引；`/games/` 占位；3 篇补分类

- **清标签只有 `before_generate` 一个可用时机**：tags 由 processor 的 `doc.setTags()` 写入，早于 `before_post_render`；但 `source/` 页面在 load 阶段就渲染完（更早），所以计数必须统一走 `tagPublicCount()`，否则「标签云写 3 篇、点进去只有 2 篇」。代价：相关文章打分少标签一项，加密文章可能掉一位；feed 里的密文每次构建都不同（salt/iv 随机），diff 时别当回归。
- `/games/` 占位用 `.app-wip-note`，文案刻意不写「六个」，加减卡片不会跟着错；3 篇自介类文章归入「随笔」。

#### 2026-11-07 · 重复声明检测进门禁（10.6）

- **为什么换方向**：原计划给行高建白名单，复盘发现本轮四次「写了不生效」全是**同选择器打架**（`.bubble-from` 的 clamp、`.profile-text h2` 的 26px、`.profile-text p` 的 1.55、`.post-content ul` 的 1.725 从不被 li 继承），没有一条是「用了表外值」——白名单一条都挡不住。于是改成查「同选择器同属性重复声明」。
- **工具先自证**：拿事故版本 `7c54c6b` 跑，21 组命中、前三次全部命中；继承问题打不到（工具边界，写进 10.6 注释）。清理 11 组的原则是「把值归位到一处」，而不是删后条。
- **零回归怎么证（逐字节 diff 是错的）**：删声明后全文错位，且压缩器并不删这类重复。正确判据是把两份产物折叠成「(上下文, 选择器, 属性) → 最终生效值」的表再比（2 949 键全等，声明 2 975 → 2 963）。门禁报 warn，并带**白名单腐坏检查**（`DUP_ALLOW` 里登记但 CSS 已无的组也报警）。
- 保留 4 组 `mp4-*` 重复声明：文件末尾「MP4 精修层」的追加覆盖，整段删即可整体回退。

#### 2026-11-07 · 月归档改为不生成；`.filter-pill` 量过不改

- 月归档 `archive_generator.monthly: false`（月度页是 `/archives/` 主时间线的严格子集且无入口）。**sitemap 不读生成器开关**——它自己按 `posts.date` 另算，关掉后仍挂着 4 个 404，已改成跟随开关。**教训：凡「按同样规则另算一遍」的脚本（sitemap / robots / 搜索索引）改配置后都要回核。**
- `.filter-pill` 的 `3px 9px` 保留：640px 下这行只剩 3px 余量，每丸 +2px 会挤掉最后一个。1px 差肉眼不可辨，不值得为它对手机端写断点补丁（详数字在 README 12.2）。

#### 2026-11-07 · 行高收敛：长文 1.75 / 短段落 1.6（13.3.4）

- `line-height` 48 处 / 20 种，但只有三段是「行距」决策（长文 1.75 / 短段落 1.6 / 标题 1.3–1.45）；**看着最碍眼的 `1.15` 反而不能动** —— 它覆盖 303 个元素，是 XP 控件格线，改成 1.6 会把控件撑高 27%。收敛 8 处，验收口径是「元素行数不变」，便签纸另外看 `scrollHeight-clientHeight`（溢出余量 19 → 13px，五档复测仍安全）。
- 验证方式：HEAD 与工作区各构建一份、两个静态端口，CDP 并排读 `lineHeight`/`height`/行数 —— 一两像素的差截图看不出来。间距决定不做 token（三条理由在 13.3.4），奇数值都是组件语义（3px 胶囊、5px 窄条行、7px 触控补丁）。

#### 2026-11-07 · 字号体系收尾：token 化 + 门禁

- **170 处 `font-size` / 17 种值不是散乱，是五层**（界面 16 / 正文 16 / 标题 32·24·20·18 / 屏内 11–15 / 注脚 14）。111 处 16px 里 65 条选择器是 XP 组件（压过 XP.css 的 11/12/13px），**一处都删不得** —— 「把 16px 统一换成 12px」那条旧建议错在这。
- 拆 `--fs-ui` / `--fs-text` 两个 token（同值不同命：合并后「只调阅读字号」就没了；调 `--fs-ui` 会撑破 21px 窗口按钮与 28px 标题栏）；屏内 `--lcd-*` 与写死行高成对，只换字号 = 五格歌词窗重排。注脚取 14 不取 15（15 与正文只差 1px，层级消失）。
- **验证手段值得复用**：注释遮成空格 → 按 `{}` 建区间还原最内层选择器 → `var()` 解析回字面值逐条比对（2832 条声明、差异 0）。门禁在 `verify-site.py` 10.5：表外字面值 warn、token 空引用 fail；跨行注释要先遮成空格再判，否则误报。

#### 2026-11-07 · 死类清理：只删「造不出标记」的，不删「还没触发」的

- **判据要多问一句：这段标记现在造得出来吗？** 造不出来（生成器已改、宿主类不存在）才是死；造得出来、只是当前数据没触发，删了就是埋雷。据此删 `.xp-section-bar`、`.cloud-tag`、`.tilt-*`；**留** `.pagination-container`（文章满页才出现）、`.xp-video/.xp-embed/.xp-music-embed`（标签产物）、`.app-link`（补 `url` 就生效）。`tagCloud(variant)` 的 `cloud` 分支永远造不出来，连带删掉。
- **误判过一次「两套播放器皮肤」**：待办按行号指向 1039/3398，实测那两行是 `.xp-bubble::before` 与 `.xp-bento` 动画 —— 行号早已漂移，照它删会误删活代码。**写待办记判据，不记行号。**

#### 2026-11-07 · 拆掉 guides 孤儿数据链

- 判定：`{% xp_guides %}` 仍注册但模板零调用、`xp_num guides_*` 零调用、48 个产物页 `guide-*` 0 命中 ⇒ 删数据 + 三个函数 + `.guide-*` 样式。
- **必须留**：`.tag-game / .tag-life / .tag-guide` 是标签胶囊的**色板槽位**（70 次命中），不是攻略专属；`/guides/` 跳转桩、`articles-redirect` 生成器、`Disallow: /guides/`、`nav-guides` 图标。拆「同前缀不同后缀」规则只删带后缀那几条，`--pill-bg` 定义一个都不能动（曾把「数码绘画」胶囊盖成深红）。

#### 2026-11-07 · 仓库去冗余（不动视觉）

- 磁盘 20.2 GB → 129 MB：删 `.edge-audit/` 20 GB（86 份 Edge profile，里面没有任何报告）、`tools/shots/` 79 MB、4 份 19 MB 快照 JSON、过期 `.deploy_git` 与 `public/`；代码删断链脚本与 8 个已完工的一次性脚本。
- **跑体检用 `py -3`**：`python` 缺 PyYAML / fonttools，那两项检查会被**静默跳过**（看着全绿，其实少查两项）。
- 仓库此前没有 remote，`deploy.yml` 建起来就没生效过；补上后推送被密钥扫描拦下（Twikoo 示例占位串，非真凭据），filter-branch 剔除后 `.git` 11 → 7.5 MB，CI 48 秒构建成功。

#### 2026-11-07 · 底部通栏与播放器抬头收尾

- 快速导航窗下方 76px 空行：`grid-auto-rows: 1fr` + 该格 body 改 flex 列；通栏左侧贴边补 `padding-left`。
- 播放器抬头音符引用 symbol，`fill` 是构建期写死的属性 ⇒ 改内联 SVG + `fill="currentColor"` 才能跟色。

#### 2026-11-06 · 排版、图标管线与播放器横条（合并原四篇）

- 恢复芯片文案去掉句号（窗口标题自带标点时会变成两句）；致谢清单列宽下限要够，否则长词在中间断行。
- 用户账户卡字号写在 `@container (max-width: 600px)` 里，桌面卡片 593px 时**一直命中窄档、宽档从未生效** —— 量出的数字要带判据（判据是卡片宽度）。11-07 复核：便当格改后 673px，桌面走宽档，窄档只在 ≤1024 命中。
- 焦点环：标题栏三键永远坐在饱和底色上，深色环不够 ⇒ 钉死白色（白@红 4.23、白@蓝 6.21）。
- 图标：`pixelarticons` 是唯一带 `^` 且线上从不读的依赖，删；补装 `@iconify-json/icon-park` + `simple-icons` 后重跑，产出与仓库那份**字节相同** ⇒ 可复现。**带写盘副作用的脚本（`merge-*` / `emit-*` / `build-*`）不能盲跑试探** —— 曾把 `scripts/xp-icons.js` 写成 0 字节（全站图标灭）；查语法用 `node --check`，查逻辑先读源码看它会写什么。
- 播放器横条：抬头限 300px、封面缩到 34px 把宽度让给歌词；**前奏还没唱到第一句时一个 `.is-cur` 都没有** ⇒ 五格全隐、歌词区塌 0，容器挂 `.is-pre` 放第一格出来。
- 标签云高度不一不是字号问题，是 flex 默认 `align-items: stretch`；「创作中」去虚线外框改普通窗后，`audit-design.js` 的断言要跟着改成「旧类名已从产物消失」（**断言绑定了会被删的样式，就得跟着改**）。
- **CDP 坑**：一个 node 探针连跑 2~3 个页面必挂（>180s 无输出），一个 Edge 会话只跑一个页面。

#### 2026-11-05~06 · 站点功能补全

- 完成：RSS/Atom（`hexo-generator-feed`）、sitemap/robots（`xp-seo.js` 自写而不装插件）、回到顶部（任务栏托盘按钮，页脚浮球会压内容）、相关文章（同分类 +3 / 同标签 +2）、阅读进度条（按**整页可滚动距离**算，按正文算短文章会直接 100%）。
- sitemap 四个坑：① generator 里**不能用 `this.route.list()`**（所有 generator 跑完才注册路由），用 `locals.get()`；② `category.path`/`tag.path` **已带** `categories/`、`tags/` 前缀，再拼就是 404；③ `locals.get('pages')` 混着静态资源，按 `/index\.html$/` 过滤并排除 404；④ `posts[].path` 形状不一，统一 `norm()` + 逐段 `encodeURIComponent`。
- 显隐坑：`.xp-tray-btn` 的 `display:flex` 盖掉 `[hidden]`；显隐判定写反过两次，守卫要写 `if (bar.hidden !== !show)`。
- 不做：评论（UGC 合规灰区）、PWA 离线缓存（复古站收益小）、阅读量统计（需后端）。

#### 2026-11-05 · 播放器竖卡与歌词窗口

- 4:5 竖卡（`aspect-ratio`）把多出的高度给歌词窗；屏内「抬头 + 五行歌词」，切行只换文字不重排，纯音乐 `.is-nolyric` 退化大封面。原来 `1/1` 封面在 287×216 里只剩一个 43px 的圆 —— 不是审美问题，是算错了。
- 歌词只能**构建期**抓（网易云接口无 CORS、不支持 JSONP）：`fetch-lyrics.py` → `music-lyrics.yml` → `lyricsBundle()` → 同源 `/js/xp-lyrics.json`，运行时分页不加载。
- 坑：前奏无 `.is-cur` 时歌词窗全空 —— 游标用哨兵 -99 强制重画；**模板字符串注释里写 `*/` 或反引号会提前闭合**（产物 `Invalid or unexpected token`，播放器完全不初始化）。
- 加密文章字数从**源文件**算（插件把 `post.content` 换成密码框）；歌词里的日文汉字会让缺字检查永远报警 ⇒ 扫描列表排除该文件。

#### 2026-11-05 · 播放器配色与社交图标

- **表与产物必须比对**：`park-recolor.js` 的 TINT 写着深蓝，但 `emit-smooth.js` 读的 `PALETTE` 没有 n/N，一直走兜底浅蓝，十几轮没人发现 —— 改成读超集 `PALETTE_HEX`。
- 社交图标走 simple-icons 真身、不经 TINT，改色看 `social-native.js` 的 `BLUE`；深色下图标色写死在 SVG 里 ⇒ `filter: brightness(2.2)` 提对比度（播放器与社交共用，保证同色）。

#### 2026-11-05 · 首页留白与歌词翻译

- 「观感词」（偏小 / 显空）最好一次问到一个具体值；「用户账户显空」实为居中留白问题，不塞内容。
- 歌词翻译按**时间戳**匹配（容差 0.6s，不能用秒当键）；重画判断读 `data-lrc` 而不是 `textContent`（有译文的格每帧都判定「变了」）。

#### 2026-11-04 · 播放器改页内组件

- `position: fixed` 的浮层必然压内容（三页实测 20~27 万 px²，还挡住作品图点击）⇒ 改页内元素，三种落位由容器决定（卡片 / 横条 / 窄屏 340px），位置交给 CSS；删掉调大小/折叠/隐藏三键与拖动存储。
- 坑：`DRIVER` 模板字符串注释里写 `` `:not(.is-playing)` `` 会提前闭合；`footer.ejs` 的 `<%# %>` 注释正文里不能出现 `<%- %>` 字面量（EJS 当结束符，48 个 HTML 全变 0 字节）；`source/*.md` 只认 `xp-window-title` 那一种 EJS 写法。

#### 2026-11-03 · 主题层结构瘦身

- jsdom 逐条算级联：67 条规则里 **57 条**有声明在赢，只搬赢的再整层删；`main.css` 13 161 B → 1 344 B。
- 零回归口径：18 页 × 57 个计算属性，按 `tag|class` 分桶比对 —— **不能用全局序号当 key**（删顶栏后元素少 8 条、索引前移，会全线错配）。
- 两处真回归：`a.work-thumb` 掉进 XP.css 的 `a{color:#00f}`（补裸 `a{color:var(--text)}`）；`.work-compare` 一直被正文排版压着，加前缀后恢复自身样式 —— 这是旧问题终于修了，不是新回归。

#### 2026-11-02 · 设计体检（9 页 × 4 断点 × 明暗）

- 16 项修复已逐条处置（焦点框、三处对比度、`<main>` 地标、`<div>` 闭合、404 占位符、`/tools/` 改跳转桩、行宽 44→41、`.headerlink` 过大、归档年份可点、标签页 ARIA、搜索 `aria-live` 等；结论见 README 12.2）。
- 体检收成一条命令 `audit-design.js`：**断言失败退出码是 2**，不是脚本崩了。
