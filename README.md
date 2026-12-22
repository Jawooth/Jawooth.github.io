# Jawoo · 使用手册

这是一个个人博客：文章、图片、首页上的每句话都是硬盘里的普通文件，改完按一下菜单就重新生成，再按一下就传到线上。没有数据库，没有后台服务器。

- 线上地址：<https://jawooth.github.io/>
- 底座：Hexo 8.1.2 + 仓库里的主题 `themes\minimalism`（Windows XP 桌面风格）
- 日常只有三件事：**写内容 → 看效果 → 发布**

**这份手册写给不会写代码的人**，日常操作一个术语都用不到，碰到了再查：

| 词 | 说人话 |
|---|---|
| Hexo | 把文字文件（`.md`）和图片「翻译」成网页的小程序 |
| Markdown（`.md`） | 用 `#`、`-`、`**` 排版的纯文字，记事本能写 |
| front matter | 文章顶上两行 `---` 之间的设置：标题、日期、标签 |
| YAML（`.yml`） | 配置文件，只改冒号后面的值，缩进错一个空格就报错 |
| 生成 / 发布 | 菜单 `2` 出网页、`3` 传到线上 |

**目录**：0 按菜单 · 1 改哪里 · 2 写文章 · 3 图片 · 4 视频 · 5 加密 · 6 首页文字与数据 · 7 设置 · 8 发布与撤回 · 9 排错 · 10 样式模板 · 11 体积安全 · 12 接手须知

第一次用，只读 **0** 和 **1** 就够上手；其余当词典，需要时再翻。

技术细节在 `docs\`：`架构说明.md` 讲项目怎么搭的，`lessons.md` 记踩过的坑。

### 给开发者：项目速览

- **类型**：Hexo 8 静态博客，无数据库、无后端；主题与构建期注入脚本全部自持在仓库内。
- **技术栈**：Hexo 8.1.2 + EJS 模板 + Stylus/CSS + Node 构建脚本（`scripts/`）；依赖锁定到确切版本（见 `package.json`）。
- **仓库结构**：`source/` 内容 · `themes/minimalism/` 页面外壳 · `scripts/` 构建期注入 · `tools/` 本地工具 · `docs/` 技术文档 · `backup/` 本地原图备份（不进仓库）。完整分层见 `docs/架构说明.md`。
- **常用命令**：
  - `npm install` 安装依赖
  - `npm run build` 全量清理并生成（改配置/脚本/数据后必须用）
  - `npm run server` 本地预览 <http://127.0.0.1:4010/>
  - `npm run deploy` 部署到 GitHub Pages
  - `py -3 tools/check/verify-site.py --no-audit` 站点自检
- **文档索引**：`docs/架构说明.md`（架构与职责）· `docs/css-map.md`（样式分片/覆盖关系速查）· `docs/lessons.md`（踩坑记录）· `docs/Obsidian-syncthing-手机写作方案.md`（手机写作）· `docs/自定义光标.md`。
- **CI**：`.github/workflows/deploy.yml` 部署 · `osv-scanner.yml` 依赖审计 · `dependabot.yml` 每周升级 PR。

---

## 0. 只记一件事：双击「1 开始使用.cmd」

日常操作全在这一个黑底中文菜单里。菜单背后是 `tools\hexo-ui.ps1`，平时永远不用打开。

| 按 | 做什么 | 什么时候用 |
|---|---|---|
| `1` | 写 / 改文章 | 打开 Obsidian 编辑 `source\_posts`（只编辑，不生成网页） |
| `2` | **看效果** | **改完必按**：清理 → 重新生成 → 打开本地预览 <http://127.0.0.1:4010/> |
| `3` | 发布上线 | 推到线上，别人就能看到 |
| `4` | 先备份 | 删东西、换图之前留个底 |
| `5` | 撤回改动 | 改坏了，一步回到上次能用的样子 |
| `6` | 全面自检 | 查断链、没渲染的标签、重复 id、体积 |
| `7` | 其他 | `[1]` 只开预览 · `[2]` 更新网易云歌单 |
| `0` | 退出 | |

记住三个数字就够：改东西按 `1`，看效果按 `2`，满意了按 `3`。

**两个最容易搞混的地方**

- **改内容 ≠ 生效。** 保存了网页不会自己变，一律回菜单按 `2`；预览开着也不等于自动刷新。
- **别双击 `public\index.html`。** 生成产物用文件方式打开会丢样式和图，看着像网站坏了。

**写文章时想看图**：编辑器自带预览（Obsidian、VS Code、Typora 都一样）读不到硬盘图、只显示文字，这很正常；要看真效果就 `7`→`[1]` 开预览、浏览器刷新，改完仍按 `2`。

命令行等价写法：`npm run build`（= `2`）、`npm run server`（本地预览）、`npm run deploy`（= `3`）。跑 Python 脚本一律 `py -3`（本机 `python` 是微软商店的假入口）。

---

## 1. 文件地图与改哪里速查

```
D:\tools\hexo
├─ 1 开始使用.cmd            唯一要认的文件，双击它
├─ _config.yml               站点设置（站名、加密文案、关机彩蛋、屏保）
├─ _config.minimalism.yml    主题设置（导航菜单、页脚图标、深浅色）
├─ source\
│  ├─ _posts\                文章：一个 .md 一篇，文件名就是网址
│  ├─ _data\                 首页各处文字：网名、句子、待办、卡片、歌单、作品分期
│  ├─ images\                所有图片（头像、壁纸、作品图、404 图）
│  ├─ _css\                  样式源码，15 个分片，构建时拼成一份
│  ├─ index.md  404.md       首页、404 页
│  ├─ works\ games\ tags\ thanks\ links\   作品 / 游戏 / 标签 / 致谢 / 友链 五个分区页
│  └─ fonts\  vendor\        像素字体（别删许可证）· 自带的前端库
├─ themes\minimalism\        页面模板（改结构才动）
├─ scripts\  tools\          构建期脚本 · 小工具（自检、导入图片、抓歌单）
├─ docs\                     架构说明、经验库、写作方案
└─ backup\  public\  db.json 备份 / 生成产物 / 缓存 —— 都不用管
```

`source\videos\`、`source\music\` 不存在，要用就自己新建（见第 4、6.5 节）。

**改哪里（配置与资源）**

页面上能看见的文字（标题、说明、页脚等）见下一小节「全站可见文案改哪里」；这里只列不在那张表里的配置与资源。

| 我想改… | 动这里 | 生效 |
|---|---|---|
| 播放器曲目 | `source\_data\music.yml` | `7`→`[2]`，再按 `2` |
| 作品栏目、「在做」列表 | `source\_data\works.yml` | 按 `2` |
| 友链条目、搞笑广告位文案 | `source\_data\friends.yml`（图标跑 `py -3 tools\fetch\fetch-friend-icons.py` 下载到本地） | 按 `2` |
| 全站配色、字号 | `source\_css\01-tokens.css` | 按 `2` |
| 关机彩蛋、闲置屏保 | `_config.yml` 的 `shutdown:` / `screensaver:` 段 | 按 `2` |
| 头像 / 壁纸 / 标签图标 | 覆盖 `source\images\` 里的同名文件（见 3.1） | 按 `2` |

这些文件用记事本或 VS Code 直接打开，菜单不代开；改完保存，回菜单按 `2`。两条保命规矩：

1. `.yml` 只改冒号后面的值，缩进一个空格都不能变；改坏了按 `5` 撤回。
2. **含中文的文件只能用记事本或 VS Code 改。** 用 PowerShell 的 `Set-Content`、`-replace` 去改，中文会变成 `?`，YAML 和 CSS 当场损坏。

### 全站可见文案改哪里（文章除外）

页面上看得见的文字——标题、说明、提示、页脚——散在下面这些文件里。文章正文在 `source\_posts\`，不在此表。

| 页面 / 位置             | 看见的文字                                       | 改这里                                                                                                           |
| ------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 首页网名、一句话、小胶囊、关于本站   | 网名 tagline、`about.paragraphs`、`about.chips` | `source\_data\profile.yml`                                                                                    |
| 首页便签、装饰、待办、桌面图标     | 句子、待办、卡片标题                                  | `source\_data\quotes.yml` `decor.yml` `todo.yml` `apps.yml`                                                   |
| 首页「致谢 & 参考」卡片       | 卡片里的项目名与灰色说明                                | `source\index.md` 的 `credits-list` 段                                                                          |
| 首页头部窗口标题            | 「搜索 · 关于本站 · 致谢」                            | `source\index.md` 的 `xp-window-title`                                                                         |
| 全站导航名称与图标、页脚底部链接与图标 | 首页 / 绘画 / 文字 / 游戏 / 归档 / 友链                 | `_config.minimalism.yml` 的 `menu:` / `bottom_link:`                                                           |
| 侧栏卡片标题              | 站内搜索 / 最近文章 / 标签云 / 小站数据 / 争取在死之前做完 / 浏览    | `scripts\xp-content.js` 里对应的 `xp_widget_*` 注册处                                                                |
| 作品页头部说明、窗口标题        | 作品集标题与统计                                    | `source\works\index.md`                                                                                       |
| 标签页说明               | 「共 N 个标签，点进去看…」                             | `source\tags\index.md`                                                                                        |
| 游戏页窗口标题             | 游戏 / 工具                                     | `source\games\index.md`                                                                                       |
| 友链页标题、申请友链模板        | 名称 / 地址 / 图标 / 简介（模板取自 profile.yml 与站点配置）   | `source\links\index.md`、`source\_data\friends.yml`                                                            |
| 404 页文案             | 迷路的提示                                       | `source\404.md`                                                                                               |
| 致谢页全部条目与协议说明        | 开源项目清单与用途                                   | `source\thanks\index.md`                                                                                      |
| 版权 / 页脚文字           | 「Powered by…」、页脚底部链接                        | `themes\minimalism\layout\includes\footer.ejs` 与 `_config.minimalism.yml` 的 `bottom_source:` / `bottom_link:` |

---

## 2. 写一篇文章

### 2.1 在 Obsidian 里写（电脑）

菜单按 `1` 打开 Obsidian（库就是 `source\_posts`），新建 `.md` 文章，照 `scaffolds\post.md` 模板填 front matter、写正文 → `Ctrl + S` 保存 → 回菜单按 `2`。模板顶上的说明注释不会出现在网站上。

### 2.2 Markdown 最小集

| 效果 | 写法 |
|---|---|
| 标题 | `# 大标题` / `## 小标题`（`#` 后要有空格） |
| 粗体 / 删除线 | `**字**` / `~~字~~` |
| 列表 / 引用 | 行首 `- ` / 行首 `> ` |
| 分隔线 | 单独一行 `---` |
| 外链 | `[显示的字](https://…)` |
| 站内互链 | `{% post_link 文件名 %}` |
| 插图 | 把图拖进编辑框 |
| 代码块 | 三个反引号包住，第一行写语言（`js` / `bash` / `yaml`），标了才有配色 |
| 表格 | 第 1 行列名，第 2 行是减号加竖线的隔行；列数别超过五列，窄屏要横向滚动才看得全 |

两个高频坑：**粘贴时带进来 4 个空格缩进**，整段会变成灰底代码块；**用了全角符号**（`＃＊～`）不生效。

`#` 只留给文章标题，正文里的小标题一律从 `##` 起 —— 再往上会和文章标题抢层级，目录和锚点也对不上。

### 2.3 正文插图

把图放进 `source\images\works\`，正文用 Markdown 图片语法指向它，路径写成 `/images/works/图名.jpg` 这种形式；或用 `{% asset_img 文件名 "描述" %}` 引用文章目录下的图。图**原样引用、不压缩**，大图先自己压。正文插图**不会**变成卡片封面，封面必须写 `thumbnail:`。

### 2.4 front matter

文章最上面两行 `---` 之间的内容，普通文章只要这几行：

```yaml
---
title: 我的第一张板绘
date: 2026-10-11 20:00:00
tags: [板绘, 练习]
---
```

要出现在「作品」页的作品，再加这些：

```yaml
categories: [作品, 插画]     # 第一个必须是「作品」
origin: 原创                # 原创 / 同人
short_title: 山间小屋
desc: 一句话简介
img: /images/works/landscape-800.jpg
thumbnail: /images/works/landscape-thumb.jpg
status: done                # doing = 进行中角标
```

不填会怎样：

| 字段 | 不填的后果 |
|---|---|
| `title` / `date` | 用文件名当标题 / 用创建时间，并决定排序和归到哪一期 |
| `tags` / `categories` | 不进标签云、不算作品 |
| `desc` / `thumbnail` | 截取正文第一段（超 96 字截断）/ 退回 `img`，两者都没有，首页「最近作品」整张卡不出现 |
| `permalink` / `hide` | 用文件名当网址（见 2.6）/ 首页、列表、分类、标签页里都不出现，但网址仍能打开（不是隐藏） |
| `password` | 不加密（见第 5 节） |

三条硬规则：

1. **作品必须写 `categories: [作品, …]`**，少这两个字，作品页和「最近作品」里静默消失。
2. `origin`（原创 / 同人）**已不参与分组展示**（2026-12-17 起作品按日期混排）；字段仍可照写，仅为兼容旧文章。
3. **文件名决定网址**（`/文件名/`，不带日期）。中文能用，但复制出来是一串 `%E5%85%B3…`，想要干净网址就加 `permalink:`。

> front matter 是 YAML：**语法错 → 构建失败**（改回来就好）；**值写错 → 悄悄变成默认值**。改完一定按 `2` 看一眼。摘要只认 `desc` 字段，别写 `excerpt`（本站不认）。

### 2.5 互链

```text
{% post_link work-landscape-cottage %}
{% post_link work-landscape-cottage 这个作品 %}
```

括号里填**文件名（去掉 `.md`）或标题**，不要填 `permalink` 的值；指向的文章不存在会直接构建报错。

### 2.6 自定义网址

`permalink: landscape` 就把网址变成 `/landscape/`。三点注意：已发布的文章改它等于换网址，旧链接立刻 404；不能和分区页（`works`、`blog`、`tags`…）或别的文章重名；只能用英文、数字、短横线，互链也不认它。

### 2.7 排版约定（自己定的，不照做也能发）

站里没有强制，但按这几条写读起来更顺：

- 一段不超过四行 —— 手机上一屏读完一段，眼睛不累。
- 小标题从 `##` 起、用陈述句；别用加粗假装标题（目录和锚点只认真标题）。
- 一段里 `**粗体**` 别超过两处，多了等于没强调。
- 中文用中文标点（`。`不是`.`）；句子里夹英文或数字时两边留一个空格。
- 链接文字要能独立看懂，别写「点这里」。
- 图片的方括号说明一定要写 —— 看不见图的人靠它。
- 分类最多两层（`[作品, 插画]`），标签宁少勿多，两个以内。

写完按 `2` 预览，重点看三件事：手机上正文有没有横向滚动、图片有没有被压变形、暗色模式下字还清不清楚。

### 2.8 在 Obsidian 里写（电脑 / 手机）

想在手机上写、或想要更好用的 Markdown 编辑器，可以用 Obsidian + Syncthing：库直接开在 `source\_posts`，保存的 `.md` 就是 Hexo 文章，Syncthing 在设备间点对点同步，不走云盘。Windows 端已配好，手机端（含纯血鸿蒙）的安装与配对步骤见 `docs/Obsidian-syncthing-手机写作方案.md`。注意 Obsidian 的 `[[双链]]` 本站不解析，链接格式要设成 Markdown；摘要字段仍是 `desc`。

---

## 3. 图片

### 3.1 覆盖同名文件

| 换什么 | 覆盖哪个文件 | 要求 |
|---|---|---|
| 头像 | `source\images\site-avatar.png` | 256×256，**文件名不能改** |
| 壁纸（浅色 / 深色） | `xp-desktop-bg.webp` / `xp-desktop-bg-dark.webp` | 2560×1600 |
| 浏览器标签图标 | `source\favicon.ico` | 重画用 `node tools\icons\emit-favicon.js` |
| 404 页表情包 | `source\images\404\meme.webp`（需自己放） | 表情包必须 1:1、≤80 KB；标题栏图标走全站图标库，不再用 error48.png |

404 的表情包位现在是虚线占位。换真图：把 `source\404.md` 里 `.xp-404-meme` 中的 `<span>1:1 表情包</span>` 改成 `<img src="/images/404/meme.webp" alt="">`；改这个文件时**别在中间加空行**，手写的 HTML 会被 Markdown 截断。

### 3.2 批量导入作品图

| 情况 | 用哪个 |
|---|---|
| 一整个文件夹（含子目录）批量导入 | `tools\images\import-artworks.py` |
| 单张图 / 一篇多图，自己写文章 | `tools\images\make-work-images.py` |

```powershell
py -3 tools\images\import-artworks.py "D:\我的画" --dry-run   # 先看它打算怎么做
py -3 tools\images\import-artworks.py "D:\我的画"
```

脚本会生成三档图（中图 800 用于正文、大图 1600 给分享卡片、缩略图 480 不裁切作封面），把原图备份到 `backup\images-original\works\`，自动写好 `work-<短名>.md`，并打印体积统计；还会摆正手机照片方向、给透明 PNG 铺白底。一张 16 MB 原图，访客实际只下约 486 KB。

常用参数：`--category 插画`、`--origin 同人`、`--tags "风景,数码绘画"`、`--desc "一句话"`、`--no-large`（不存 1600 大图）、`--force`。只有走脚本的图有这些保证，拖进正文、手动覆盖的图脚本一个字节都不碰。

### 3.3 封面与删图

封面只认 front matter 的两个字段：`thumbnail:`（卡片封面）和 `img:`（分享大图，兼作兜底）。换封面就把图放进 `source\images\works\`（比例随意），改 `thumbnail:` 指向它，按 `2`。

删作品要**两处一起删**：`source\images\works\<短名>-*` 和 `source\_posts\work-<短名>.md`，然后按 `2`。原图还在 `backup\` 里，删错了能找回来。

---

## 4. 视频

```text
{% xp_bilibili BV1xx411c7mD %}        ← 推荐，不占自己仓库
{% xp_bilibili BV1xx411c7mD 2 %}      ← 第 2 个分 P；粘整条链接也行
{% xp_video /videos/clip.mp4 %}       ← 本地视频（后面可再跟封面图路径）
```

做成标签是因为 iframe 手写会塌成一条缝或撑破版面；BV 号写错会直接构建报错。本地视频只放**几 MB 的短片段**：GitHub Pages 单文件超 100 MB 推不上去，而且 git 会永久保留每一版。长视频一律走 B 站外链。

---

## 5. 加密与点赞

```yaml
---
password: "0123"           # 有前导 0 必须加引号，否则变成 123
message: 密码是……    # 显示在密码框里
---
```

加密后正文锁住，标题和卡片照常显示（带锁图标），不显示点赞；没写 `message` 时用 `_config.yml` 里 `encrypt:` 段的全局文案。加密文章的**标签会整体清空**（不计数、不生成标签页、不进 sitemap），也不进搜索；删掉 `password` 自动恢复。

这是「别让路人随手点开」的级别，**不是安全措施**：密文完整下发到浏览器，密码在前端校验，明文就写在这篇 `.md` 里。弱口令构建时只警告、不拦截。

**点赞**只存在访客自己的浏览器里（纯静态站没有数据库，不同设备互不相通）。要换真后端，改 `scripts\xp-enhance.js` 里的 `XPLikeBackend`。

---

## 6. 数据文件字段

> 改完 `_data\` 里的文件，要先关掉预览再按 `2`——服务器只在启动时读一次。语法错会构建失败，值写错会悄悄用默认值。每个文件顶部的注释都写了字段说明，拿不准时先看文件本身。

**6.1 `profile.yml`**：`avatar`（头像路径）；`names`（网名列表，每次打开随机取一个，第一个也用于侧栏）、`name_suffix`（标题后缀，默认「来了！」）、`name_rotate_seconds`（停留时轮换的秒数，`0` = 只在刷新时随机）；`bio` / `tagline` / `intro`（侧栏一句话 / 首页第一段 / 正文段落）；`contacts`（`github`、`email`、`bilibili`、`xiaohongshu`、`x`、`weibo`、`pixiv`、`website`，没填的不显示；`email` 写 `- me@example.com`，多条会弹窗让你选）。

**6.2 `quotes.yml`**：`quotes` 每句写 `text`（90 字以内）+ `from`（出处，不填不显示），顺序随机；`rotate_seconds` 为 `0` 时改成点首页头像换句；`quote_left` / `quote_right` 是两侧符号，默认 `「` `」`，写 `''` 去掉。句子里有 `#` 或「冒号+空格」时整句要用英文双引号包起来。

**6.3 `todo.yml`**：`text`；`state`（只能 `doing` / `todo` / `done`）；`url`（可选，填了整条可点，站内写 `/works/`，站外开新窗口）。顺序固定：进行中 → 待做 → 已完成。

**6.4 `apps.yml`**：`name`、`desc`；`icon`（只能填预设图标名 `icon-gamepad`、`icon-snake`、`icon-puzzle`、`icon-wrench`、`icon-calc`、`icon-palette`、`icon-notepad`、`icon-bulb`、`icon-brick`）；`group`（`game` / `tool`，写错**整条不显示**）；`status`（`online` 才有意义，其余显示「开发中」虚线卡）；`url`（`online` 必填）。现在六张卡都是占位，卡片下那句「都还在做」是有意留白。

**6.5 `music.yml`**：`tracks` 每首写 `title` / `author` / `album` / `url` / `pic`，音频放 `source\music\` 或写 `https://` 直链；`netease_playlist` 只填网易云歌单的数字编号，然后菜单 `7`→`[2]` 自动抓。抓出来的 `music-tracks.yml` 是脚本产物，**别手改**（下次整份覆盖），VIP 和版权受限的曲目自动跳过。

**6.6 `works.yml`**：`eras`（分期：`label`、`from` 含、`to` 不含，最后一档写 `null` 表示到现在）；`wip`（「在做的」列表，`[]` = 不显示）。文章自己有 `era:` 就用它，没有就按 `date` 自动归期。原来的 `origins`（原创 / 同人 栏目）已取消，作品按日期混排。

**6.7 `decor.yml`**：图放进 `source\images\decor\`（png / gif / webp / jpg 都行），`items` 里每项写 `image`（`/images/decor/文件名`）、`side`（`left` / `right`）、`width`（像素），再加上 `top`（`120px` 或 `30%`）或 `random: true`（每次刷新在两侧随机换位）。**只在窗口宽 ≥1500px 时显示**，窄屏看不到属正常。

**6.8 取值速查（写错会静默失效）**

| 文件 | 字段 | 只能填 |
|---|---|---|
| 文章 | `origin` / `status` | `原创`、`同人` / `done`、`doing` |
| 文章 | `categories` / `hide` | 含 `作品` / `true`、`false` |
| `todo.yml` | `state` | `doing`、`todo`、`done` |
| `apps.yml` | `group` / `status` | `game`、`tool` / `online` |

---

## 7. 配置与红线

| 文件 | 能改什么 |
|---|---|
| `_config.yml` | 站名、副标题、描述、作者、每页篇数、加密文案、关机彩蛋、屏保 |
| `_config.minimalism.yml` | 主题的全部设置：`menu`（导航）、`contact`（页脚图标）、`avatar`、`favicon`、深浅色模式、要排除的分类 |

主题自带的 `themes\minimalism\_config.yml` 已经删掉，设置只写在根目录那份里，**不要再建第二份**。导航菜单的 URL 结尾 `/` 不能省，外链要加 `External: true`——任务栏的开始菜单、分区页底部导航条读的都是这一份。

- **关机彩蛋**：开始菜单点「关机」→ 假报错 → 蓝屏 → 点一下恢复。文字全在 `_config.yml` 的 `shutdown:` 段，每项都有兜底，整段删掉也能跑。
- **闲置屏保**：`screensaver:` 段管闲置多少秒触发（默认 30）、气泡数量（默认 14，上限 40）；不写这一段就用默认值，改了必须重新生成才生效。
- **红线别动**：`deploy:` 整块、`permalink: :title/`、`marked.html: true`、`theme` / `url`——要么发不出去，要么旧链接全失效，要么图片和分享卡片全错。
- `toc`、图片懒加载、图片放大、CDN、搜索、评论这几项是**故意关掉**的，原因写在配置注释里，别随手打开。

---

## 8. 生效 · 发布 · 备份 · 撤回

| 改了什么 | 要做什么 |
|---|---|
| 文章、图片、样式、模板 | 按 `2`，再在浏览器里 `Ctrl + F5` 强刷 |
| `source\_data\` 里的文件 | 先关预览，再按 `2` |
| `scripts\*.js` 或 `themes\` | 先关预览，再按 `2`（这些只在启动时加载一次） |

**发布前的顺序**：按 `2` 看有没有报错 → 按 `6` 等它全部通过 → 亲眼看一遍首页、作品页、一篇文章（宽窄屏、深色浅色各一次）→ 最后按 `3`。

**发布**：按 `3` 后选 `[2]` 重建并上传（平时用这个）；只有上次卡在上传、之后没改过东西时，才选 `[1]` 只重传。推上去后 GitHub 还要 30–120 秒才更新。

卡在 `Writing objects: 100%` 不动：本机代理（Clash）走 HTTP/2 的老毛病，等 1–2 分钟后选 `[1]` 只重传，**不用重新生成，也不要连点**；报 `TLS connect error` 是代理掉了，内容一点没丢。想确认是否推上去：`git -C D:\tools\hexo\.deploy_git log -1`，看到刚才时间的 `Site updated: …` 就是成功。

另一条路是把改动 `git push` 到 `master`，`.github\workflows\deploy.yml` 会让 GitHub 自动构建发布，不经过本机代理；但它从仓库拉代码构建，**本地没提交的文件线上就没有**。

**备份与撤回**：按 `4` 备份到 `backup\日期时间\`（不进仓库、不发布），只保留最新一份；按 `5` 撤回，它先列出被改动的文件，输 `y` 才真执行，撤的是已保存过的文件（你自己新建的文件不会被删），之后仍要按 `2`。最稳的做法是**先按 `4`，再动手**。

---

## 9. 排错

| 现象 | 原因 / 怎么办 |
|---|---|
| 发布了线上没变 | 看发布窗口最后一行是否 `✓ 完成`；GitHub 还要 30–120 秒；`Ctrl + F5` |
| 改完网站没变 | 忘了按 `2` |
| 改了 `_data\` 没反应 | 没关预览，服务器还在用旧值：关掉预览再按 `2` |
| `TLS connect error` / `unable to access` | 代理掉了，重连后按 `3` 选 `[1]` 只重传 |
| 文章里的图在编辑器预览不显示 | Markdown 编辑器读不到硬盘图属正常，用 `7`→`[1]` 的浏览器预览 |
| 页面冒出一行 `{% xp_xxx %}` | 标签没渲染：整块 HTML 里的标签必须顶格，注释里也不能出现 `{%` |
| 正文整段变成灰底等宽字 | 粘贴时带进了行首空格，删掉那 4 个空格 |
| 作品卡片是灰底空框 | `thumbnail:` 路径写错，或缩略图没生成 |
| 作品图横竖颠倒 / 透明变黑 | 没走导入脚本，按 3.2 重新导一次 |
| 中文变成了 `?` | 用 PowerShell 改过中文文件：按 `5` 撤回，改用记事本 |
| 双击 `public\index.html` 只有纯文字 | 生成产物不能用文件方式打开，走本地预览 |
| 整站打不开 | 按 `4` 备份 → 按 `5` 撤回 → 按 `2` |

**万能兜底**：任何一步「好像坏了」，先按 `5`。

---

## 10. 样式与模板（想改外观的人看）

样式是构建产物：`source\_css\` 下 14 个分片（`00-fonts.css` → `13-player.css`）按文件名顺序拼成 `/css/xp-custom.css`，所以**改完必须按 `2`，光刷新浏览器没用**；编号就是顺序，改名等于改顺序。

- 换全站主色只改 `01-tokens.css` 里的 `--xp-blue-border` 一处，深色模式跟着变。
- 字体是像素字体，许可证在 `source\fonts\`，别删；改阅读字号改 `--fs-text`，**别给 16px 加粗或斜体**（点阵字会糊）。
- `vendor\xp-css\XP.css` 必须自托管，别换 CDN，否则字号、按钮、链接颜色会整串错乱。
- 页面里的数字、清单都由标签算出来，别手写死（`{% xp_num posts %}`、`{% xp_recent_posts 4 %}`、`{% xp_tag_cloud %}` 等）；整块 HTML 里的标签必须顶格，缩进 4 个空格会变代码块。
- 三种模板：`layout: xp-page`（桌面式，首页/作品/游戏/标签/致谢/404）、`layout: page`（普通页，暂未用）、文章用 `post.ejs`。窗口标题统一走 `includes\xp-window-title.ejs`，别手写 `<svg>`。
- **鼠标光标还没换**，现在用的是系统默认。想做的话方案、素材清单和坑都写在 `docs\自定义光标.md`（只对电脑端生效，触屏不受影响）。

分片清单与构建期脚本见 `docs\架构说明.md`；断点、圆角、字号的取值直接读 `source\_css\` 下对应分片（`01-tokens.css` 集中放变量）。

---

## 11. 体积与安全

`public\` 约 91 个文件 4.6 MB（2026-12）；GitHub Pages **单文件超 100 MB 推不上去**，所以大视频只能放 B 站。第三方请求只有网易云（封面和音频），其余库自托管；密钥一律留空；`/search.json` 是公开可下载的全站标题与摘要，别写不想公开的内容。查漏洞用 `npm audit --registry=https://registry.npmjs.org`（默认源会假报「无漏洞」）。

---

## 12. 接手须知

**不能动**：`deploy:` 块、`permalink: :title/`、`marked.html: true`。深色模式成对写（新组件要有 `html.dark` 分支）。删东西成对：删作品 = 文章 + 图 + 导航条目，删目录前先 `hexo clean`，否则 `public\` 里的残骸会让页面「复活」。塞进页面的 JSON 要过 `lib\util.js` 的 `json()`。

**已定案，别重新提议**：断点不收敛成三档（补丁档是组件自己的阈值）、行距不统一 1.6（界面 1.15 是 XP 控件格线）、pjax / 切页不断音 / Service Worker（静态多页站做不到）、月归档不生成。

**会静默失败**：PowerShell 改中文文件（变 `?`）；改完 `_data` / `scripts` 不重启预览（拿到旧值）；手改 `public\`（下次全被覆盖）；`npm update` 或装 `hexo-theme-minimalism`（依赖锁死）；只读代码就断定页面长什么样（要用浏览器量真实尺寸）。

**写样式前**：不写新的十六进制色、不用灰底卡片和紫蓝渐变、不引入 Inter / Roboto / Arial、不给浮动卡片加 8–16px 圆角配柔和投影、不做 pulse 弹跳动效、不靠 `!important` 修层叠——大半已由 `verify-site.py` 自动检查。

**验收**：`npm run build` 退出码 0 无 ERROR → `py -3 tools\check\verify-site.py` 全过 → 截图看首页、作品、文字页在 1600px 与 500px、深色浅色各一遍。

---

*最后更新：2026-12-13。字段的真实行为以 `scripts\xp-content.js`、`scripts\xp-player.js`、`tools\images\import-artworks.py`、`tools\check\verify-site.py` 的实际读取为准。文档和现象不一致时，以现象为准，并回来改这一页。*
