# tools 目录说明

日常只需要一个入口：仓库根目录双击 `1 开始使用.cmd`，它启动的是 `hexo-ui.ps1`。
其余脚本都是「改某一类东西时才用」，不用记，按下面的表查。

## 每日 / 常用

| 脚本 | 什么时候用 |
| --- | --- |
| `hexo-ui.ps1` | 构建、预览、备份、发布的中文菜单，其余脚本不用直接敲 |
| `check/verify-site.py` | 改完内容跑一遍：断链、未渲染标签、结构、体积自检 |

## 视觉审计（需要先起无头 Edge）

1. `check/start-edge.ps1` 启动无头 Edge，把端口写进 `.edge-audit/port.txt`；
2. `npm run server` 起本地预览（127.0.0.1:4010）；
3. 跑需要的探针，完事 `check/stop-edge.ps1`。

| 脚本 | 看什么 |
| --- | --- |
| `check/verify-site.py` | 内容层自检，不需要浏览器 |
| `check/audit-design.js` | 一次性跑排版 / 对比度 / 命中区 / 溢出 / 地标 / 焦点 |
| `check/audit-layout.js` | 横向溢出、点击目标、字号行高 |
| `check/audit-type.js` | 每行字数、标题层级、任务栏遮挡 |
| `check/audit-a11y.js` | Tab 焦点、landmark、可访问名 |
| `check/audit-contrast.js` | 采样真实渲染的前景/背景色算 WCAG 对比度 |
| `check/audit-points.js` | 几个定点查询（深色 token、菜单、搜索框、404） |
| `check/probe-icon-dark.js` | 深色模式下图标实际对比度 |
| `check/cdp.js`、`check/_contrast-probe.js` | 上面脚本共用的工具，不单独运行 |

## 图标（产物已入库，平时不用跑）

真源是 `scripts/xp-icons.js`，工具链在这个目录里：

```
IconPark 原始数据 ──decode-iconpark.js──┐
                                       ├─ emit-smooth.js ── smooth-glyphs.js ──┐
park-map.js / park-recolor.js ─────────┘                                       ├─ 写入 scripts/xp-icons.js
social-native.js（GitHub 等品牌图）────────────────────────────────────────────┘

smooth-glyphs.js ── emit-favicon.js ── source/images/site-mark.svg + source/favicon.ico
```

| 脚本 | 作用 |
| --- | --- |
| `decode-iconpark.js` | 解 IconPark 的 JSON，取路径数据 |
| `park-map.js` / `park-recolor.js` | 图案映射表与 18 键配色 |
| `social-native.js` | 品牌图标（Simple Icons）转换 |
| `emit-smooth.js` | 生成全部图案，输出 `smooth-glyphs.js` |
| `emit-favicon.js` | 用同一只兔子生成站标与 favicon |
| `verify.js` | 核对 `xp-icons.js` 与主题类名映射是否齐全 |

## 图片

| 脚本 | 作用 |
| --- | --- |
| `images/import-artworks.py` | 一整个文件夹的画 → 批量作品文章 |
| `images/make-work-images.py` | 单篇作品图 → 多尺寸 + WebP/JPEG |
| `images/work_images.py` | 上面两个共用逻辑，不单独运行 |

## 其它

| 脚本 | 作用 |
| --- | --- |
| `fetch/fetch-netease.py` | 网易云歌单 → `source/_data/music-tracks.yml` |
| `fetch/fetch-lyrics.py` | 按曲目抓歌词 → `source/_data/music-lyrics.yml` |
| `fonts/make-pixel-fonts.py` | 安装像素字体（换字体时用） |

## _archive

`_archive/` 里是已经完成使命的一次性脚本（图标合并、映射检查、样例头像生成、
旧的 `optimize-images.py`）。留着只为溯源，不再维护，也不要再跑。
