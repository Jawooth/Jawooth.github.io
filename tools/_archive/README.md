# 归档文件

这里的脚本和模板已经并入别处，或者只在某一次改造中用过，留着只为查历史，不再维护。

| 文件 | 原用途 | 现在去哪了 |
| --- | --- | --- |
| `merge-smooth-xp-icons.js` | 把 `smooth-glyphs.js` 合并进 `scripts/xp-icons.js` | 合并已完成，产物已入库 |
| `park-map-check.js` | 检查图案映射表是否齐全 | 由 `tools/icons/verify.js` 覆盖 |
| `make-assets.py` | 生成样例头像 `avatar-sample.png` | 站点不再使用样例头像 |
| `xp-breadcrumb.ejs` | 文章页的「首页 › 绘画/文字 › 子类 › 文章名」路径条（2026-11-30 草稿） | **从未接入**：`post.ejs` 没有 include 它，也没有 `.xp-crumb` 样式，产物里查不到任何痕迹；2026-12-13 从 `themes/minimalism/layout/includes/` 移到这里 |
| `optimize-images.py` | 早期一次性压缩：写死 `sketch/landscape/character` 三个短名、只吃 `.jpg`、长边 1200 出 `-thumb.jpg` | 由 `images/make-work-images.py` + `images/work_images.py` 取代（多尺寸 `-800`/`-1600`/`-thumb`、WebP + JPEG、透明铺白、等比不裁）；3 篇旧作品已在 2026-12-13 迁到新管线 |

重新启用 `xp-breadcrumb.ejs` 要三步：① 拷回 `themes/minimalism/layout/includes/`；
② 在 `post.ejs` 的 `xp-window-title` 与 `.post-info` 之间加
`<%- include('./includes/xp-breadcrumb') %>`；③ 在 `source/_css/07-post.css` 补 `.xp-crumb` 系列样式
（直角、2px 描边、`--text-muted` 做分隔符，深色成对）。注意它把 `/works/`、`/blog/` 写死在代码里，
改导航菜单时不会跟着变。

其余脚本如果要重新运行，注意它们用的是当时的相对路径，可能需要先把文件移回原目录。
