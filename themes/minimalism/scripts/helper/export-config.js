/* global hexo */

'use strict';

/**
 * 导出页面上下文给前端脚本。
 *
 * 2026-11-08：原来还导出 image / search / language 三项，清点时确认三项都没有
 * 读取者（window.theme_config 全站只在 main.js 的一句注释里被提到，懒加载与
 * 搜索都改走站内自己的实现）。于是整块 window.theme_config 撤掉，只留真正被
 * main.js 读的 is_post。以后要往前端传配置，先找到真实读取点再加。
 */
hexo.extend.helper.register('export_config', function() {
  const script = `<script id="hexo-configurations">window.is_post = ${this.is_post()};</script>`;
  // compression
  return script.replace(/\s+/g, ' ');
});
