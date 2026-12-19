/* global hexo */
/**
 * 样式产物构建：全站只有两份「拼出来的 CSS」。
 *
 *   1. /css/xp-custom.css —— source/_css/ 下的分片按文件名顺序拼接
 *   2. /css/xp-icons.css  —— lib/icon-css.js 把 xp-icons.js 的图案转成背景图
 *
 * 为什么 xp-custom.css 要拆：这份设计系统原本是单文件 4481 行 / 339KB，改一处要在
 * 超长文件里翻。现在按原有章节切成 14 片，文件名前缀就是拼接顺序（00 → 13），
 * 后出现的选择器依旧覆盖前面的，级联行为与单文件完全一致。
 *
 * 分片的两个硬约束：
 *   1. 文件名必须是「两位数字-英文名.css」，排序即顺序；
 *   2. 分片放在 source/_css/ 下 —— Hexo 会把 source 里以 _ 开头的目录当成内部资源，
 *      不会复制到 public/，只有本脚本拼出来的那一份会发布。
 *
 * 新增样式：先想清楚它属于哪一节，追加到对应分片末尾；确实开新章再加编号更大的文件。
 * 产物压缩在 scripts/minify-css.js 里做，分片保持可读，别手动压。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { XPIconCss } = require('./lib/icon-css');

const SRC_DIR = path.join(hexo.base_dir, 'source', '_css');

function build() {
  const files = fs.readdirSync(SRC_DIR)
    .filter((name) => name.endsWith('.css'))
    .sort();
  if (!files.length) {
    throw new Error('[build-css] source/_css 下没有任何 .css 分片');
  }
  return files.map((name) => fs.readFileSync(path.join(SRC_DIR, name), 'utf8')).join('');
}

hexo.extend.generator.register('xp_custom_css', () => ([
  { path: 'css/xp-custom.css', data: build() }
]));

hexo.extend.generator.register('xp_icon_css', () => ([
  { path: 'css/xp-icons.css', data: XPIconCss }
]));
