/**
 * 构建期共享的小工具。只导出纯函数，不碰 hexo 全局。
 *
 * 存在的理由：xp-content.js 与 xp-player.js 以前各抄了一份逐字相同的 esc()。
 * 当时担心「Hexo 把每个脚本包进独立 IIFE、require 拿不到 hexo」—— 这个担心是对的，
 * 但也意味着共享模块本来就不该依赖 hexo；纯函数放这里，两边 require 即可。
 */
'use strict';

/* HTML 文本 / 属性转义。null / undefined 一律当空串，避免 "undefined" 漏进页面。 */
const esc = (s) => String(s === null || s === undefined ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* 写进内联 <script> 的数据：把 < 转成 \u003c，防止数据里出现 </script> 提前闭合标签。
   解析结果完全一致，只是源码里不再有字面的 <。
   ⚠ 凡是 window.XP_XXX = … 这种内联数据都必须过它；独立的 .json 文件不在此列。 */
const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

module.exports = { esc, json };
