// 校验映射表里的 IconPark 名是否都存在
const park = require('@iconify-json/icon-park/icons.json');
const map = require('./park-map.js');
const missing = [];
for (const [site, [parkName, why]] of Object.entries(map)) {
  if (!park.icons[parkName]) missing.push(`${site} -> ${parkName} (${why})`);
}
/* 分母不再写死：以前是 /73，删图标后这个数就成了假账。现在两个数分别来自
   映射表与实际产物（产物里还有自绘的 icon-user / tray-start / icon-palette /
   icon-wrench，所以产物数会比映射条数多一点）。 */
const emitted = Object.keys(require('./smooth-glyphs.js')).length;
console.log(`mapped: ${Object.keys(map).length} IconPark entries, ${emitted} icons emitted`);
console.log(missing.length ? 'MISSING:\n' + missing.join('\n') : 'all park names exist');
