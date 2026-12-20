/* global hexo */
/**
 * 底部 XP 任务栏 + 开始菜单
 *
 * 结构说明：
 *   - 样式已全部移入 source/_css/ 分片（构建期拼成 /css/xp-custom.css，可缓存，不再每页内联 3.5KB）
 *   - 本文件只保留 HTML 骨架与交互 JS
 *   - 待办窗口改为构建期注入（见 scripts/xp-enhance.js），不再运行时插 DOM
 */

const SITE_TITLE = (hexo.config && hexo.config.title) || 'Jawoo';
/* ⚠ 这个兜底值故意和 scripts/xp-enhance.js 里的 '' 不同：那边用空串当
   「不补标题后缀」的开关，这边是关机错误框/蓝屏上的显示文案，必须有个能看的名。 */

/* ---------------------------------------------------------------- 页面图标（导航的唯一真源） */
/* 一个页面的图标在站内会出现三处：
      ① 底部任务栏左侧那个「当前页面」按钮（运行时按 URL 取）
      ② 开始菜单的每一行
      ③ 首页「快速导航」四个瓦片
   2026-10-18 站主指出 ①②（开始菜单）与 ③（瓦片）对同一个页面给了两张不同的图
   （瓦片是自己手写的另一套 SVG）。修法不是把两套对齐，而是**只留这一套**：
     · 这里改了名，**一个页面只有一个图标**；
     · `xp_page_icon` tag 把它输出成 SVG 给开始菜单 / 任务栏用；
     · `xp_nav_tiles` helper 把**同一份图标**包成首页瓦片。
   以后想让某页换个图标，改这里一处，三处一起变。

   ★ 2026-10-22 像素风重设计：图案不再手写 <path>/<rect>，改由 scripts/xp-icons.js
     的 ASCII 16×16 点阵统一供给（与窗口标题图标同一份画的真源；16×16 在 16px
     显示尺寸下 1 格 = 1 物理像素）。
     nav-home/nav-archives/nav-thanks/icon-fallback 为导航专属；
     icon-palette/icon-post/icon-gamepad 与窗口标题图标共用同一张画；
     托盘四件（开始/音量×2/日夜/关机）也从库里取（tray-* 图案）。

     ★ 2026-11-08 删掉 /tools/ 与 /guides/ 两条：这两页已改成 post-hide.js 生成的
       裸 meta refresh 跳转页，不渲染任务栏，「给当前页认路」的前提不存在了。 */
const { pixelGlyph, GLYPHS: PIX_GLYPHS } = require('./xp-icons');

/* 从点阵库取图案；缺图案直接抛错 —— 宁可构建期炸，也别上线后画出空白图标。 */
function pixOrThrow(id) {
  if (!PIX_GLYPHS[id]) throw new Error(`xp-taskbar: xp-icons.js 里没有图案 "${id}"`);
  return pixelGlyph(id);
}

/* 2026-12-20：图标统一改成 <use href="#id"> 引用 sprite 里那一份 symbol。
   原来这里内联整段 glyph body，同一枚图标在导航瓦片 / 快速启动 / 开始菜单 /
   任务栏重复内联 3~4 次：每页多背 ~90KB HTML（加载慢），且内联副本的 <defs>
   id 互相冲突，url(#id) 解析到哪份因浏览器而异（「有时缺色」）。
   sprite 的 symbol 已由 xp-enhance.js 的 namespaceSpriteSymbol 加过 sp- 前缀、
   自包含，这里统一复用它 —— 内联副本消失，缺色根除。 */
function iconUse(id) {
  if (!PIX_GLYPHS[id]) throw new Error(`xp-taskbar: xp-icons.js 里没有图案 "${id}"`);
  return '<use href="#' + id + '"/>';
}

const START_ICONS = {
  '/': 'nav-home',                           /* 橙墙小屋（像素） */
  '/works/': 'icon-palette',                 /* 调色板，与窗口标题同一张画 */
  /* 「文章」：蓝头纸 —— 导航把「文章」和「杂谈」合并成了「文字」（见
     _config.minimalism.yml 里 Essays: /blog/ 那段），这张纸**挪给「文字」用**。 */
  '/blog/': 'icon-post',                     /* 蓝头纸，与窗口标题 icon-post 同一张画 */
  '/games/': 'icon-wrench',                  /* 工具：菜单改叫「工具」，用扳手（m02738） */
  '/archives/': 'nav-archives',              /* 档案盒 */
  /* 致谢页（/thanks/）不在导航里，所以不会出现在开始菜单；但任务栏的
     "当前页面"图标要认它，否则会退化成兜底的文档图标（2026-10-15 补）。 */
  '/thanks/': 'nav-thanks',                  /* 像素爱心 */
  /* 友链页：两个人像（Silk Group，icon-friends）。 */
  '/links/': 'icon-friends',
  /* 404 页（2026-12-13）：不登记就退成灰色问号兜底（截图里那个「?」）。
      用 warning 图标的同一份画 —— 和 404 窗口标题里那颗图标保持一致。 */
  '/404.html': 'icon-warn'                   /* 黄底红叹号警告牌 */
};
/* 兜底图标：一张折角文档（导航里加了未知页面、或打开了文章/作品详情页时用）。
   配色用"白纸 + 深蓝描边"：任务栏按钮是浅灰底、开始菜单是白底，
   这种配色的对比度在两种底色上都够（2026-10-15 统一）。
   2026-10-22 起也走像素点阵（icon-fallback，画在 xp-icons.js）。 */
const START_ICON_FALLBACK = 'icon-fallback';

/* 当前页面的图标：先查 START_ICONS，查不到再按「页面类型」归到对应栏目的图标。
   2026-12-14 站主要求：文章页任务栏别再显示兜底的灰问号文档，用「文字」那张橙纸；
   作品页用调色板；游戏子页用手柄（/games/ 本身已在表里）。

   为什么在**构建期**决定、而不是运行时看 DOM 猜：
   Hexo 的 locals.page 带着真实分类，比运行时嗅探 .post-content 可靠；
   而且图标从一开始就是对的，不会出现「先灰问号、再跳成橙纸」的闪动。 */
function pageCategoryNames(page) {
  const cats = page && page.categories;
  if (!cats) return [];
  try {
    if (typeof cats.toArray === 'function') return cats.toArray().map((c) => String(c.name));
    if (Array.isArray(cats.data)) return cats.data.map((c) => String(c.name));
  } catch (e) { /* 分类对象形状变了就当没有分类，别让构建炸在这一步 */ }
  return [];
}
function pageIcon(currentPath, page) {
  const p = normalizeRoutePath(currentPath);
  if (START_ICONS[p]) return START_ICONS[p];
  if (p.indexOf('/games/') === 0) return START_ICONS['/games/'];
  const isPost = !!(page && (page.__post === true || page.layout === 'post'));
  if (isPost) {
    return pageCategoryNames(page).indexOf('作品') >= 0 ? START_ICONS['/works/'] : START_ICONS['/blog/'];
  }
  return START_ICON_FALLBACK;
}

/* 页面显示名：一律由 buildPageTitles() 从导航配置（_config.minimalism.yml 的 menu）
   生成。曾有一份 START_NAMES 常量表当「helper 不传名字时的兜底」，但它没有任何
   读取者（xp_nav_tiles 的名字实际也走 buildPageTitles 那张表），2026-10-19 清理时删除。 */

/* ⚠ 必须是**函数**、不能是立即执行的 IIFE：
   Hexo 加载 scripts/ 的时机早于主题配置合并，IIFE 在这里读 hexo.theme.config.menu
   会读到 undefined（现象是开始菜单整个空白，2026-10-14 踩过）。
   改成函数后，真正的读取发生在模板渲染时，那时配置已经就绪。
   下面 buildStartItems / buildPageTitles 都要读同一份菜单，统一走这个取值函数，
   免得以后有人「顺手」把其中一处提到模块作用域又踩同一个坑。 */
function themeMenu() {
  return (hexo.theme.config && hexo.theme.config.menu) || {};
}

function buildStartItems() {
  const menu = themeMenu();
  const entries = Object.keys(menu)
    .map((k) => menu[k])
    .filter((it) => it && it.url && it.name);
  if (!entries.length) return '';       // 配置读不到就渲染空菜单，不报错
  return entries.map((it) => {
    const url = String(it.url);
    const glyph = START_ICONS[url] || START_ICON_FALLBACK;
    /* 外链（External: true）在新标签打开，与导航菜单行为保持一致 */
    const ext = it.External === true ? ' target="_blank" rel="noopener"' : '';
    return '    <a class="xp-start-item" href="' + url + '" role="menuitem"' + ext + '>\n' +
      '      <svg class="xp-start-icon" viewBox="0 0 16 16" width="1.2em" height="1.2em" aria-hidden="true">' + iconUse(glyph) + '</svg>\n' +
      '      <span class="xp-start-text">' + String(it.name) + '</span>\n' +
      '    </a>';
  }).join('\n');
}

/* 把「路由输出路径」和「菜单里的 URL」归一成同一种写法，好比较。
   两种来源的形态不一样：
     · 菜单：/works/（带首尾斜杠）
     · 路由：works/index.html（无首尾斜杠，带 index.html）
   归一后都是 /works/。空值一律归一成 ''，这样「没有路径」不会误伤菜单第一项。 */
function normalizeRoutePath(p) {
  let s = String(p || '').trim();
  if (!s) return '';
  s = s.split('?')[0].split('#')[0].replace(/index\.html$/, '');
  if (s.charAt(0) !== '/') s = '/' + s;
  if (s.charAt(s.length - 1) !== '/') s += '/';
  return s;
}

/* 快速启动栏（2026-11-08）—— 任务栏「开始」右边那排小图标，XP 的默认配置里
   就有（Quick Launch）。本站加它的理由不是复古，是修理一个真问题：
   顶部导航删掉以后，桌面端进入任一栏目的**唯一**入口是「开始」菜单，
   首访者看着一个桌面却不知道该点哪里。单栏页那条 .xp-browse-bar 是同一
   问题的补丁，但只在单栏页存在。
   图标与开始菜单同一份 START_ICONS，名字同一份 menu 配置 —— 不新建真源。
   2026-11-08 站主要求把「首页」也放进来（原来我跳过了它，理由是「开始」和
   当前页按钮都能回首页）；现在按菜单原顺序取前 5 项，首页排头，
   整排读起来就是一条完整的栏目导航。
   最多 5 个：再多任务栏会在 900px 宽就挤到当前页按钮。

   ★ 2026-11-08 第二批：**当前所在栏目的图标不出现**（站主截图指出首页会出现
     两个「首页」——左边快速启动一个、右边窗口按钮一个）。判据是构建期就知道的
     路由路径，不是运行时 window.location，所以不会有「先显示再消失」的闪动：
     这条过滤发生在 after_render:html（其 locals 带输出路径），HTML 出门时就
     已经是 4 个图标了。补位规则：先剔除当前项、再取前 5 —— 菜单以后加项时
     这一排仍然是满的，而不是缺一个。 */
function buildQuickLaunch(currentPath) {
  const menu = themeMenu();
  const entries = Object.keys(menu)
    .map((k) => menu[k])
    .filter((it) => it && it.url && it.name);
  const cur = normalizeRoutePath(currentPath);
  const picks = entries.filter((it) => normalizeRoutePath(it.url) !== cur).slice(0, 5);
  if (!picks.length) return '';
  const items = picks.map((it) => {
    const url = String(it.url);
    const glyph = START_ICONS[url] || START_ICON_FALLBACK;
    const ext = it.External === true ? ' target="_blank" rel="noopener"' : '';
    return '<a class="xp-quick-item" href="' + url + '" title="' + String(it.name) +
      '" aria-label="' + String(it.name) + '"' + ext + '>' +
      '<svg viewBox="0 0 16 16" width="1.3em" height="1.3em" aria-hidden="true">' + iconUse(glyph) + '</svg></a>';
  }).join('');
  return '    <div class="xp-quicklaunch" role="group" aria-label="快速启动">' + items + '</div>\n';
}

// ---------------------------------------------------------------- 任务栏 HTML
/* ⚠ 是函数不是常量：里面的 ${buildStartItems()} 要读主题配置（menu），
   而常量会在模块加载时就把值定死 —— 那时配置还是空的（见上面的说明）。 */
function taskbarHTML(currentPath, page) {
  /* 构建期就定好这一页的图标：模板里先渲染对的那个，运行时不再覆盖（见 setCurrentPage）。 */
  const pageIconId = pageIcon(currentPath, page);
  return `
<!-- 阅读进度条（2026-11-05）。贴在窗口最顶端、任务栏之外的一条 3px 细线。
     放在这里而不是文章模板里：任务栏脚本每页都注入，而进度条只需要 DOM
     里有一个元素 —— 有没有正文由 initReadBar() 判断，没有就不显示。
     用 CSS 变量控制高度，方便和任务栏的缩放保持一致。 -->
<div class="xp-readbar" id="xpReadBar" role="progressbar" aria-label="阅读进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" hidden>
  <div class="xp-readbar-fill" id="xpReadFill"></div>
</div>
<!-- XP 底部任务栏 -->
<!-- 托盘气球通知（2026-11-08）：回访提示。逻辑在下面 balloonInit()；
     默认 hidden，只有「上次访问之后有新文章且没提示过」才会显示。 -->
<div class="xp-balloon" id="xpBalloon" role="status" aria-live="polite" hidden>
  <button type="button" class="xp-balloon-close" id="xpBalloonClose" aria-label="关闭通知">×</button>
  <p class="xp-balloon-text" id="xpBalloonText"></p>
</div>
<div class="xp-taskbar">
  <div class="xp-taskbar-left">
    <button class="xp-start-btn" id="xpStartBtn" type="button" title="开始菜单" aria-haspopup="true" aria-expanded="false" aria-controls="xpStartMenu">
      <!-- 2026-12-13：开始徽标从 Win10/11 平铺方块（pixOrThrow('tray-start')）换成 XP 飘旗。
           手绘矢量，左列下沉 + 整体微斜，19px 下才有「飘」的观感；不依赖 emit-smooth 重跑。 -->
      <svg class="xp-start-icon" viewBox="0 0 24 24" width="1.2em" height="1.2em" aria-hidden="true"><g transform="rotate(-5 12 12)"><path fill="#E2452F" d="M2.6 7.4 C6 5.2 9 7.6 11.2 6.0 L11.2 13.0 C9 14.8 6 12.2 2.6 14.4 Z"/><path fill="#79B62C" d="M12.6 4.6 C15.6 2.6 18.8 5.0 21.6 3.4 L21.6 10.4 C18.8 12.2 15.6 9.6 12.6 11.4 Z"/><path fill="#1E5FD0" d="M2.6 15.6 C6 13.4 9 15.8 11.2 14.2 L11.2 21.2 C9 23.0 6 20.4 2.6 22.4 Z"/><path fill="#F0AE14" d="M12.6 12.8 C15.6 10.8 18.8 13.2 21.6 11.6 L21.6 18.6 C18.8 20.4 15.6 17.8 12.6 19.6 Z"/></g></svg>
      <span class="xp-start-text">开始</span>
    </button>
${buildQuickLaunch(currentPath)}  </div>

  <div class="xp-taskbar-center">
    <!-- 2026-11-08：这一格从摆设升级成真的「窗口按钮」（XP 核心行为）——
         窗口最小化后摘掉 .active，点它还原；窗口在桌面时点它 = 最小化。
         行为在下面 taskItemToggle()，状态同步在 xp-content.js 的 syncPageWin()。 -->
    <div class="xp-taskbar-item active" id="xpTaskbarItem" role="button" tabindex="0"
         aria-label="窗口按钮：点击最小化或还原当前页面窗口">
      <!-- 图标内容：构建期由 pageIcon() 按当前路径与页面分类决定（文章 → 橙纸、
           作品 → 调色板、栏目首页 → 该栏目图标），与开始菜单里那一项**同一个图标**
           （2026-10-15 站主要求两处对应；2026-12-14 补上文章/作品详情页）。
           运行时 setCurrentPage 只在 START_ICONS 命中时才改写，不会把这里的值冲掉。 -->
      <svg class="xp-taskbar-icon" id="xpTaskbarIcon" viewBox="0 0 16 16" width="1.2em" height="1.2em" aria-hidden="true">${iconUse(pageIconId)}</svg>
      <span class="xp-taskbar-title" id="xpTaskbarTitle">页面</span>
    </div>
  </div>

  <div class="xp-taskbar-right">
    <!-- 回到顶部（2026-11-05 站主按优先度批准的功能之一）。
         做成托盘小按钮而不是页脚浮球：本站的常驻 chrome 就是任务栏，
         浮球会压内容（播放器就为此从右下角浮层改成页内），托盘天然不占地。
         默认 hidden，滚动超过一屏才出现 —— 在页面顶部时它没有意义。
         箭头手绘、不走图标管线：node_modules 里 icon-park 的包是空的，
         现在无法重跑 emit-smooth，加新 id 会构建失败（管线说明见 tools/README.md「图标」一节）。 -->
    <button class="xp-tray-btn" id="xpTopBtn" type="button" title="回到顶部" aria-label="回到顶部" hidden>
      <svg viewBox="0 0 16 16" width="1.2em" height="1.2em" aria-hidden="true"><path d="M8 3.2L3.1 8h2.6v4.8h4.6V8h2.6z" fill="currentColor"/></svg>
    </button>
    <button class="xp-tray-btn" id="xpVolumeBtn" type="button" title="静音 / 取消静音" aria-pressed="false" aria-label="静音切换">
      <svg id="xpVolOn" viewBox="0 0 16 16" width="1.2em" height="1.2em" aria-hidden="true"><g>${pixOrThrow('tray-vol-on')}</g></svg>
      <svg id="xpVolOff" viewBox="0 0 16 16" width="1.2em" height="1.2em" aria-hidden="true" style="display:none"><g>${pixOrThrow('tray-vol-off')}</g></svg>
    </button>
    <button class="xp-tray-btn" id="xpThemeBtn" type="button" title="切换深色模式" aria-pressed="false" aria-label="切换深色模式">
      <svg id="xpThemeSun" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <circle cx="8" cy="8" r="5" fill="#ffff00" stroke="#ffffff" stroke-width="0.5"/>
        <circle cx="8" cy="2" r="1" fill="#ffffff"/><circle cx="8" cy="14" r="1" fill="#ffffff"/>
        <circle cx="2" cy="8" r="1" fill="#ffffff"/><circle cx="14" cy="8" r="1" fill="#ffffff"/>
        <circle cx="3.5" cy="3.5" r="0.8" fill="#ffffff"/><circle cx="12.5" cy="12.5" r="0.8" fill="#ffffff"/>
        <circle cx="3.5" cy="12.5" r="0.8" fill="#ffffff"/><circle cx="12.5" cy="3.5" r="0.8" fill="#ffffff"/>
      </svg>
      <svg id="xpThemeMoon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" style="display:none">
        <path d="M11 2a6 6 0 1 0 3 11A7 7 0 0 1 11 2z" fill="#e8e8ff" stroke="#ffffff" stroke-width="0.5"/>
      </svg>
    </button>
    <div class="xp-taskbar-clock" id="xpClock">
      <span id="xpClockTime">--:--</span>
      <span class="xp-clock-date" id="xpClockDate"></span>
    </div>
  </div>
</div>

<!-- 开始菜单（默认隐藏） -->
<div class="xp-start-menu" id="xpStartMenu" role="menu" aria-label="开始菜单">
  <div class="xp-start-menu-header">
    <span class="xp-start-menu-user">
      <svg class="xp-user-avatar" viewBox="0 0 48 48" width="1.3em" height="1.3em" aria-hidden="true"><use href="#icon-user"/></svg>
      ${SITE_TITLE}
    </span>
  </div>
  <div class="xp-start-menu-body">
${buildStartItems()}
  </div>
  <div class="xp-start-menu-footer">
    <button type="button" class="xp-shutdown" id="xpShutdown">
      <svg class="xp-shutdown-icon" viewBox="0 0 16 16" width="1.2em" height="1.2em" aria-hidden="true"><g fill="currentColor">${pixOrThrow('tray-power').replace(/fill="#1a1a1a"/g, 'fill="currentColor"')}</g></svg>
      <span>${shutdownText().button}</span>
    </button>
  </div>
</div>
`;
}

/* 任务栏「当前页面名」的查表：由导航菜单生成（url → name），
   再补几个导航里没有、但确实存在的页面。 */
function buildPageTitles() {
  const menu = themeMenu();
  const map = {};
  Object.keys(menu).forEach((k) => {
    const it = menu[k];
    if (it && it.url && it.name) map[String(it.url)] = String(it.name);
  });
  map['/tags/'] = '标签';
  map['/categories/'] = '分类';
  /* 致谢页不在导航里，但任务栏标题也该显示干净的「致谢」而不是
      document.title 拼出来的「致谢 | Jawoo」（2026-10-15 补）。 */
  map['/thanks/'] = '致谢';
  return map;
}

/* 关机彩蛋的文案：全部读 _config.yml 的 shutdown: 段（站主改文案不用进 JS）。
   任何一项没配都有内置兜底，所以删掉整段配置也不会把彩蛋弄坏。 */
function balloonCfg() {
  const c = (hexo.config && hexo.config.balloon) || {};
  const num = (v, dflt) => (Number(v) >= 0 ? Number(v) : dflt);
  return {
    enabled: c.enabled === undefined ? true : (c.enabled === true || c.enabled === 'true'),
    delayMs: num(c.delay_ms, 1200),
  };
}
function shutdownText() {
  const c = (hexo.config && hexo.config.shutdown) || {};
  const str = (v, dflt) => (v === undefined || v === null || v === '') ? dflt : String(v);
  const arr = (v, dflt) => (Array.isArray(v) && v.length) ? v.map(String) : dflt;
  return {
    /* 音效开关：见 shutdownText 上方注释的两层开关说明。 */
    sound: c.sound === undefined ? true : (c.sound === true || c.sound === 'true'),
    button: str(c.button, '关机'),
    /* 关机三选面板（2026-12-17）：点「关机」先弹 XP 的「关闭计算机」面板，
       三条去路 + 取消。文案都在 _config.yml 的 shutdown: 段。 */
    dialogTitle: str(c.dialog_title, '关闭计算机'),
    dialogLead: str(c.dialog_lead, '选择您希望计算机执行的操作：'),
    standby: str(c.standby, '待机'),
    standbyHint: str(c.standby_hint, '让计算机进入睡眠状态'),
    poweroff: str(c.poweroff, '关闭计算机'),
    poweroffHint: str(c.poweroff_hint, '关闭 Windows'),
    restart: str(c.restart, '重新启动'),
    restartHint: str(c.restart_hint, '重新启动 Windows'),
    cancel: str(c.cancel, '取消'),
    restartHead: str(c.restart_head, '正在重新启动...'),
    restartSub: str(c.restart_sub, '正在保存设置...'),
    errorTitle: str(c.error_title, SITE_TITLE),
    errorLines: arr(c.error_lines, ['关闭计算机时发生严重错误。', '系统即将停止响应，未保存的内容将会丢失。']),
    errorOk: str(c.error_ok, '确定'),
    bsHead: str(c.bs_head, '{site} 遇到问题需要关闭').replace(/\{site\}/g, SITE_TITLE),
    bsLines: arr(c.bs_lines, ['一个问题已经发生，Windows 需要重新启动。我们只收集某些错误信息，然后为你重新启动。']),
    bsProgressSuffix: str(c.bs_progress_suffix, '完成'),
    bsCode: str(c.bs_code, '停止代码：SITE_EASTER_EGG_NOT_SUPPORTED'),
    bsFoot: str(c.bs_foot, '点击任意位置（或按任意键）重启你的浏览器')
  };
}

// ---------------------------------------------------------------- 任务栏 JS
function taskbarJS() {
return `
(function() {
  // ========== 时钟（时间 + 日期） ==========
  /* 2026-10-19 站主要求的两组交互：
     ① 点击时钟 → 12/24 小时制切换（记 localStorage，下次进来保持选择）；
     ② 悬停（移动端没有 hover，用长按 500ms 代替）→ 显示完整日期
        「2026年10月19日 星期一」。悬停用 title 属性兜底（触屏没 title，但长按已覆盖）。
     12 小时制带 am/pm 后缀（2026-10-19 站主定稿，原「上午/下午」前缀）；两种制式都由 updateClock 统一渲染。 */
  var CLOCK_TIP = function (now) {
    var weeks = ['日', '一', '二', '三', '四', '五', '六'];
    return now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 星期' + weeks[now.getDay()];
  };
  function use24() {
    try { return localStorage.getItem('xp-clock-24') !== '0'; } catch (e) { return true; }
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function updateClock() {
    var now = new Date();
    var timeEl = document.getElementById('xpClockTime');
    var dateEl = document.getElementById('xpClockDate');
    var clockEl = document.getElementById('xpClock');
    if (clockEl) clockEl.title = CLOCK_TIP(now);
    if (timeEl) {
      if (use24()) {
        timeEl.textContent = pad(now.getHours()) + ':' + pad(now.getMinutes());
      } else {
        var h = now.getHours() % 12; if (h === 0) h = 12;
        timeEl.textContent = h + ':' + pad(now.getMinutes()) + (now.getHours() < 12 ? 'am' : 'pm');
      }
    }
    if (dateEl) dateEl.textContent = (now.getMonth() + 1) + '月' + now.getDate() + '日';
  }
  updateClock();
  setInterval(updateClock, 15000);
  (function () {
    var clockEl = document.getElementById('xpClock');
    if (!clockEl) return;
    clockEl.classList.add('xp-clock-clickable');
    /* 点一下切制式；长按 500ms 弹完整日期。用 pointer 事件统一鼠标/触屏。 */
    var pressTimer = null;
    function showFullDate() {
      if (clockEl.getAttribute('data-xp-full-date')) return;   /* 已经开着就不重复弹 */
      var tip = CLOCK_TIP(new Date());
      clockEl.setAttribute('data-xp-full-date', tip);
      var tipEl = document.createElement('div');
      tipEl.className = 'xp-clock-fulltip';
      tipEl.textContent = tip;
      clockEl.appendChild(tipEl);
      /* 3 秒后自动收起；期间再点一下也能收 */
      clockEl.__xpTipTimer = setTimeout(hideFullDate, 3000);
    }
    function hideFullDate() {
      clearTimeout(clockEl.__xpTipTimer);
      clockEl.removeAttribute('data-xp-full-date');
      var t = clockEl.querySelector('.xp-clock-fulltip');
      if (t) t.parentNode.removeChild(t);
    }
    clockEl.addEventListener('pointerdown', function () {
      pressTimer = setTimeout(showFullDate, 500);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      clockEl.addEventListener(ev, function () { clearTimeout(pressTimer); });
    });
    clockEl.addEventListener('click', function (e) {
      e.stopPropagation();
      if (clockEl.getAttribute('data-xp-full-date')) { hideFullDate(); return; }  /* 提示开着时点=收起 */
      try { localStorage.setItem('xp-clock-24', use24() ? '0' : '1'); } catch (err) {}
      updateClock();
    });
  })();

  // ========== 当前页面的标题与图标 ==========
  /* 图标表与开始菜单同源（START_ICONS），构建期序列化进来 —— 两边永远一致，
     不会出现"开始菜单改了图标、任务栏还是旧的"（2026-10-15 站主要求两处对应）。 */
  var PAGE_ICONS = ${JSON.stringify(START_ICONS)};
  var PAGE_ICON_FALLBACK = ${JSON.stringify(START_ICON_FALLBACK)};
  /* 同一张表挂到 window 上：页面里临时要插个图标（错误提示之类）可以取这里。
     首页「快速导航」瓦片不靠它 —— 那些是在构建期由 xp_page_icon 标签直接渲染好的。 */
  try { window.hexo_page_icons = PAGE_ICONS; } catch (e) {}
  function setCurrentPage() {
    var path = window.location.pathname.replace(/index\\.html$/, '');
    /* 任务栏左下角那个「当前页面名」也读导航配置（由构建期注入 PAGE_TITLES），
       免得导航改名后这里还显示旧名字（2026-10-14 同一个坑踩了两次）。 */
    var pages = ${JSON.stringify(buildPageTitles())};
    var title = pages[path] || document.title || '页面';
    var titleEl = document.getElementById('xpTaskbarTitle');
    if (titleEl) titleEl.textContent = title;
    var item = document.getElementById('xpTaskbarItem');
    if (item) {
      /* 任务栏那一格同时是最小化 / 还原入口（2026-12-17）：记下页面名供状态同步用，
        初始是「窗口在桌面」态，aria-pressed=true。 */
      item.setAttribute('data-xp-title', title);
      item.setAttribute('aria-pressed', 'true');
      item.setAttribute('title', title + ' · 点击最小化窗口');
    }

    /* 图标：与开始菜单**同一份 START_ICONS**，按 URL 取（2026-10-15 站主要求两处对应）。
       URL 不在表里（文章 / 作品 / 游戏详情页）时**什么都不做** —— 构建期 pageIcon()
       已经按页面分类渲染好了那一枚，这里再用兜底图标覆盖会把它们打回灰问号。 */
    var iconEl = document.getElementById('xpTaskbarIcon');
    if (iconEl && PAGE_ICONS[path]) iconEl.innerHTML = '<use href="#' + PAGE_ICONS[path] + '"/>';
  }
  setCurrentPage();

  // ========== 任务栏窗口按钮（2026-11-08）==========
  /* 中间那一格本来就是「当前页面的窗口按钮」，以前只是个摆设。现在接上 XP 行为：
     · 窗口被最小化（任务栏项会由 xp-content.js 的 syncPageWin 摘掉 .active）→ 点它还原 + 滚动到位；
     · 窗口在桌面 → 点它 = 最小化（XP 的招牌交互，还原入口和最小化入口是同一个）。
     只联动「页面级窗口」（正文外壳 .content-container 与 404 弹窗）；
     首页便当格小窗不参与 —— 最小化它们没有意义，还会把状态搅乱。
     状态同步（act/closeWindow → 任务栏）在 xp-content.js；这里是反向的点击入口。 */
  var taskItem = document.getElementById('xpTaskbarItem');
  function taskItemToggle() {
    if (!taskItem) return;
    /* 优先取页面里唯一那扇「当前页窗口」；已关闭的排除掉（只能从「恢复」chip 回来）。 */
    var win = document.querySelector('.content-container:not([data-xp-closed])') ||
              document.querySelector('.xp-page-fullwidth .xp-window:not([data-xp-closed])');
    if (!win) return;
    var minimized = win.classList.contains('is-minimized') || win.classList.contains('xp-min-out');
    /* 最小化/还原的全部逻辑（淡出淡入、滚动位置记忆、任务栏 aria/title 同步、提示音）
       在 xp-content.js 的 /js/xp-win-actions.js 里统一实现，经 window.xpMinimizeWindow 暴露。 */
    if (typeof window.xpMinimizeWindow === 'function') {
      window.xpMinimizeWindow(win, !minimized);
      return;
    }
    win.classList.toggle('is-minimized', !minimized);
    taskItem.classList.toggle('active', minimized);
    if (window.xpBeep) window.xpBeep(minimized ? 'open' : 'close');
  }
  if (taskItem) {
    taskItem.addEventListener('click', taskItemToggle);
    taskItem.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); taskItemToggle(); }
    });
  }

  // ========== 托盘气球通知（2026-11-08）==========
  /* 回访提示：上次访问之后有新文章时，任务栏右上方浮一个 XP 气球，6 秒自散。
     数据来源是构建期注入 <meta name="xp-new-posts"> 的最近 90 天文章时间戳
     （见 themes/minimalism/layout/includes/head.ejs）；比较对象是 localStorage
     的上次访问时间 —— 静态站没有推送，这里只服务「回访」场景：
     首次来访只记账不提示，手机上整段跳过（任务栏太挤，气球会压内容）。
     节流：同一篇最新文章只提示一次（xp-balloon-seen），关掉/点掉都算看过。 */
  (function notifyInit() {
    var bal = document.getElementById('xpBalloon');
    var txt = document.getElementById('xpBalloonText');
    if (!bal || !txt) return;
    var queue = [], busy = false, closing = false, timer = null, current = null, titleEl = null;

    function ensureTitle() {
      if (!titleEl) {
        titleEl = document.createElement('p');
        titleEl.className = 'xp-balloon-title';
        titleEl.id = 'xpBalloonTitle';
        bal.insertBefore(titleEl, txt);
      }
      return titleEl;
    }
    function arm(ms) {
      clearTimeout(timer);
      if (ms > 0) timer = window.setTimeout(finish, ms);
    }
    /* 淡出（.show 摘掉 → 260ms 后藏）走完再排下一条（2026-12-17）：
       排队中的通知一次只显示一条，避免两条叠在一起。 */
    function finish() {
      if (!busy || closing) return;
      closing = true;
      clearTimeout(timer);
      timer = null;
      var item = current;
      bal.classList.remove('show');
      if (item && typeof item.onHide === 'function') item.onHide();
      window.setTimeout(function () {
        bal.hidden = true;
        busy = false;
        closing = false;
        current = null;
        pump();
      }, 280);
    }
    function pump() {
      if (busy || closing || !queue.length) return;
      var item = queue.shift();
      busy = true;
      current = item;
      if (item.title) {
        ensureTitle().textContent = item.title;
        titleEl.hidden = false;
      } else if (titleEl) {
        titleEl.hidden = true;
        titleEl.textContent = '';
      }
      txt.textContent = item.text || '';
      bal.hidden = false;
      window.requestAnimationFrame(function () { bal.classList.add('show'); });
      if (typeof item.onShow === 'function') item.onShow();
      var ms = (item.timeout === undefined || item.timeout === null) ? 6000 : Number(item.timeout);
      if (ms > 0) arm(ms);          /* timeout <= 0：不自动消失，等用户关掉 */
    }

    bal.addEventListener('mouseenter', function () {
      if (busy) { clearTimeout(timer); timer = null; }
    });
    bal.addEventListener('mouseleave', function () {
      if (busy && !closing) arm(2500);
    });
    bal.addEventListener('click', function (e) {
      var close = (e.target && e.target.closest) ? e.target.closest('.xp-balloon-close') : null;
      if (close) { e.stopPropagation(); finish(); return; }
      var item = current;
      finish();
      if (item && item.href) window.location.href = item.href;
    });

    /* 对外接口 window.XP.notify({ title, text, timeout, href })（2026-12-17）：
       复用现有气球 DOM/CSS；队列一次一条；>=901px 才显示（手机上任务栏太挤）。
       timeout 默认 6000ms，<=0 表示常驻；hover 暂停、移出后 2500ms 自动散。 */
    window.XP = window.XP || {};
    window.XP.notify = function (opts) {
      if (!opts) return;
      var text = String(opts.text === undefined ? '' : opts.text);
      if (!text) return;
      try { if (!window.matchMedia('(min-width: 901px)').matches) return; } catch (e) {}
      queue.push({
        title: opts.title ? String(opts.title) : '',
        text: text,
        timeout: opts.timeout,
        href: opts.href ? String(opts.href) : '',
        onShow: opts.onShow,
        onHide: opts.onHide
      });
      pump();
    };
  })();

  (function balloonInit() {
    var BALLOON_ON = ${balloonCfg().enabled};
    var BALLOON_DELAY = ${balloonCfg().delayMs};
    if (!BALLOON_ON) return;
    var KEY_LAST = 'xp-last-visit', KEY_SEEN = 'xp-balloon-seen';
    var meta = document.querySelector('meta[name="xp-new-posts"]');
    var dates = meta ? String(meta.getAttribute('content') || '').split(',').filter(Boolean) : [];
    var nowIso = new Date().toISOString();
    var last = '';
    try { last = localStorage.getItem(KEY_LAST) || ''; } catch (e) {}
    /* 先记账：无论这次是否真的弹、宽度够不够，本次都算「访问过」。 */
    try { localStorage.setItem(KEY_LAST, nowIso); } catch (e) {}
    if (!dates.length || !last || !(dates[0] > last)) return;
    try { if (localStorage.getItem(KEY_SEEN) === dates[0]) return; } catch (e) {}
    try { if (!window.matchMedia('(min-width: 901px)').matches) return; } catch (e) {}
    var latest = dates[0];
    var n = 0;
    for (var i = 0; i < dates.length; i++) if (dates[i] > last) n++;
    window.setTimeout(function () {
      if (!window.XP || typeof window.XP.notify !== 'function') return;
      window.XP.notify({
        text: '自你上次来访，多了 ' + n + ' 篇新文章。点击查看归档。',
        timeout: 6000,
        href: '/archives/',
        onShow: function () { try { localStorage.setItem(KEY_SEEN, latest); } catch (e) {} }
      });
    }, BALLOON_DELAY);
  })();

  // ========== 开始菜单 ==========
  var startBtn = document.getElementById('xpStartBtn');
  var startMenu = document.getElementById('xpStartMenu');

  function setMenu(open) {
    if (!startMenu) return;
    startMenu.classList.toggle('show', open);
    if (startBtn) startBtn.setAttribute('aria-expanded', String(open));
  }
  function toggleStartMenu() {
    if (!startMenu) return;
    setMenu(!startMenu.classList.contains('show'));
  }
  function onDocumentClick(e) {
    if (!startMenu || !startMenu.classList.contains('show')) return;
    if (!startMenu.contains(e.target) && !(startBtn && startBtn.contains(e.target))) setMenu(false);
  }

  if (startBtn) {
    startBtn.addEventListener('click', function(e) { e.stopPropagation(); toggleStartMenu(); });
  }
  document.addEventListener('click', onDocumentClick);
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') setMenu(false);
  });

  // ========== 深色模式 ==========
  function applyThemeUI(isDark) {
    var sun = document.getElementById('xpThemeSun');
    var moon = document.getElementById('xpThemeMoon');
    var btn = document.getElementById('xpThemeBtn');
    if (sun) sun.style.display = isDark ? 'none' : '';
    if (moon) moon.style.display = isDark ? '' : 'none';
    if (btn) btn.setAttribute('aria-pressed', String(isDark));
  }
  function toggleDarkMode() {
    var html = document.documentElement;
    var isDark = html.classList.toggle('dark');
    try { localStorage.setItem('use-color-scheme', isDark ? 'dark' : 'light'); } catch (err) {}
    applyThemeUI(isDark);
  }
  var themeBtn = document.getElementById('xpThemeBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', function(e) { e.stopPropagation(); toggleDarkMode(); });
  }
  applyThemeUI(document.documentElement.classList.contains('dark'));

  // ========== 回到顶部（托盘按钮） ==========
  /* 出现时机：滚过一屏才显示。顶部时隐藏，否则它在「本来就在顶部」的页面上
     什么也做不了，白占托盘位置。
     滚动监听用 passive + rAF 节流：scroll 事件每帧都可能触发，直接改 DOM 会掉帧。 */
  function initBackToTop() {
    var btn = document.getElementById('xpTopBtn');
    if (!btn) return;
    var ticking = false;
    function update() {
      ticking = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var maxY = Math.max(0, (document.documentElement.scrollHeight || 0) - vh);
      /* 阈值取「0.9 屏」与「整页可滚动距离的一半」里较小的那个。
         为什么不能只写 0.9 屏：短文整页只能滚 805px 而视口 900px，
         0.9 屏 = 810 > 805 ⇒ 按钮永远不出现（实测 /about-me/ 滚到底仍 hidden）。
         另外 maxY 很小时（页面本来就一屏）干脆不显示 —— 它没有意义。 */
      var need = Math.min(vh * 0.9, maxY * 0.5);
      var show = maxY > 120 && y > need;
      /* 状态已经对了就别再动 DOM。注意是「hidden === !show」——
         写成「show === hidden」会把逻辑整个反过来（今天真踩过：
         滚到底按钮仍然不出现）。 */
      if (btn.hidden === !show) return;
      if (show) btn.removeAttribute('hidden'); else btn.setAttribute('hidden', '');
    }
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      if (window.requestAnimationFrame) window.requestAnimationFrame(update);
      else setTimeout(update, 60);
    }, { passive: true });
    window.addEventListener('resize', update);
    btn.addEventListener('click', function () {
      /* 尊重系统的「减少动态效果」：开了就别滚，直接跳。
         matchMedia 不存在时（老浏览器）按需要平滑处理。 */
      var reduce = false;
      try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (err) {}
      try {
        window.scrollTo({ top: 0, left: 0, behavior: reduce ? 'auto' : 'smooth' });
      } catch (err) {
        window.scrollTo(0, 0);          /* 不支持对象参数时退回两参数形式 */
      }
      /* 键盘用户点完，焦点留在按钮上会看不见自己在哪 —— 送回文档开头。 */
      var main = document.querySelector('main') || document.body;
      if (main && main.focus) {
        try { main.setAttribute('tabindex', '-1'); main.focus({ preventScroll: true }); } catch (err) {}
      }
    });
    update();
  }
  initBackToTop();

  // ========== 阅读进度条（只在有正文的页面上出现） ==========
  /* 为什么放在任务栏脚本里而不是文章模板：它要跟着滚动实时算，
     而任务栏脚本本来就每页都跑、且已经有一个滚动监听（回到顶部）。
     用 .post-content 的存在与否当开关：没有正文的页面（首页/列表页/致谢…）
     直接退出，一条线都不出现。 */
  function initReadBar() {
    var bar = document.getElementById('xpReadBar');
    var fill = document.getElementById('xpReadFill');
    var body = document.querySelector('.post-content');
    if (!bar || !fill || !body) return;
    var ticking = false;
    function update() {
      ticking = false;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      /* 进度只按「正文」算，不按整页：页脚、评论、侧栏都不该算进阅读进度。
         getBoundingClientRect 是视口坐标，换算成文档坐标要加上当前滚动量。 */
      var rect = body.getBoundingClientRect();
      var top = rect.top + y;
      var height = body.offsetHeight || rect.height;
      /* 长文：正文顶对齐视口顶 = 0%，正文底对齐视口底 = 100%。
         短文（正文比视口还矮）：没有「底对齐底」的位置，改用正文自身高度作分母，
         否则一进正文就 100%，那根线等于不会动。 */
      var denom = height > vh ? height - vh : height;
      var p = denom > 0 ? (y - top) / denom : 0;
      if (p < 0) p = 0;
      if (p > 1) p = 1;
      /* 正文太短（本来一屏）就不显示；读完保留 100%，让读者知道读完了。 */
      var show = height > 120 && y > 40 && p > 0.005;
      /* ⚠ 判断写「!==」不是「===」：hidden 与 show 应当是相反的，
         hidden === !show 表示「状态已经对了」，这时什么都不用做。
         写成 === 再进分支，就等于「状态对了才去改」，会把该显示的按回隐藏 ——
         今天在回到顶部那一份上踩过同样的反转，这里是第二次。 */
      if (bar.hidden !== !show) {
        if (show) bar.removeAttribute('hidden'); else bar.setAttribute('hidden', '');
      }
      fill.style.width = (p * 100).toFixed(2) + '%';
      bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    }
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      if (window.requestAnimationFrame) window.requestAnimationFrame(update);
      else setTimeout(update, 60);
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }
  initReadBar();

  // ========== 托盘音量：静音 / 取消静音（对所有音频生效） ==========
  var muted = false;
  function applyMute() {
    var media = document.querySelectorAll('audio, video');
    for (var i = 0; i < media.length; i++) media[i].muted = muted;
    /* 2026-11-02：音乐播放器的 <audio> 是 APlayer 运行时 createElement 出来的，
       从不挂进 DOM —— 上面那句 querySelectorAll 抓不到它。以前点托盘喇叭对音乐
       一点用都没有。播放器把这一路暴露成 window.__XP_AUDIO__，这里一起管住。 */
    if (window.__XP_AUDIO__) window.__XP_AUDIO__.muted = muted;
    /* 播放器可能比任务栏晚初始化（脚本顺序 / 网络慢），把静音状态也挂出去，
       播放器建好 audio 时自己读这一份，免得「先点了静音，播放器后来才响」。 */
    window.__XP_MUTED__ = muted;
    var on = document.getElementById('xpVolOn');
    var off = document.getElementById('xpVolOff');
    var btn = document.getElementById('xpVolumeBtn');
    if (on) on.style.display = muted ? 'none' : '';
    if (off) off.style.display = muted ? '' : 'none';
    if (btn) btn.setAttribute('aria-pressed', String(muted));
  }
  var volBtn = document.getElementById('xpVolumeBtn');
  if (volBtn) {
    volBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      muted = !muted;
      applyMute();
    });
  }

  // ========== 关机彩蛋（2026-10-14 站主要求） ==========
  /* 点开始菜单底部的「关机」→ 先弹一个模拟的系统错误窗口 → 关掉它之后进蓝屏
     → 点蓝屏任意处（或按任意键）恢复原样。
     纯前端演出，不会真的影响浏览器或系统；每一层都能退出来。
     音效与色散故障的定义紧跟其后（同一层作用域，三段共用 muted / shuttingDown）。 */
  var shuttingDown = false;

  /* ---- 关机音效 ----
     Web Audio 现场合成两声，不引入任何音频文件（与首页烟花/鸭叫同一套做法）：
       · 错误音：一声低沉的「咚」（方波下滑 + 低通），配错误弹窗
       · 关机音：声调持续下行的一段，配蓝屏（像 Windows 关机那段旋律的极简版）
     两层开关：托盘静音按钮优先，其次 _config.yml 的 shutdown.sound（构建期注入）。 */
  var audioCtx = null;
  var SOUND_ON = ${shutdownText().sound};   /* _config.yml 的 shutdown.sound（构建期注入） */
  var lastWinKind = '', lastWinAt = 0;      /* 窗口开合音的节流记账 */
  function beep(kind) {
    if (muted || !SOUND_ON) return;       /* 托盘静音或配置关了，都不出声 */
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      var ctx = audioCtx;
      if (ctx.state === 'suspended') ctx.resume();
      var t = ctx.currentTime;

      if (kind === 'error') {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        var filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        osc.type = 'square';
        osc.frequency.setValueAtTime(180, t);
        osc.frequency.exponentialRampToValueAtTime(70, t + 0.34);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
        osc.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.36);
      } else if (kind === 'shutdown') {
        /* 下行的一串音，营造"关掉"的感觉 */
        [520, 392, 311, 233].forEach(function (f, i) {
          var o = ctx.createOscillator();
          var g = ctx.createGain();
          o.type = 'triangle';
          var s = t + i * 0.11;
          o.frequency.setValueAtTime(f, s);
          g.gain.setValueAtTime(0.0001, s);
          g.gain.exponentialRampToValueAtTime(0.13, s + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, s + 0.22);
          o.connect(g); g.connect(ctx.destination);
          o.start(s); o.stop(s + 0.24);
        });
      } else if (kind === 'open' || kind === 'close') {
        /* 窗口开合音（2026-11-08）：单音短促上/下滑，比错误音轻一个量级
           （音量 0.08 vs 错误音的 0.13），不至于每次最小化都「咚」一下。
           150ms 节流：连点最小化/还原不会连响成一串。 */
        var nowAt = Date.now();
        if (kind === lastWinKind && nowAt - lastWinAt < 150) return;
        lastWinKind = kind; lastWinAt = nowAt;
        var wo = ctx.createOscillator();
        var wg = ctx.createGain();
        wo.type = 'sine';
        if (kind === 'open') {
          wo.frequency.setValueAtTime(520, t);
          wo.frequency.exponentialRampToValueAtTime(880, t + 0.07);
        } else {
          wo.frequency.setValueAtTime(660, t);
          wo.frequency.exponentialRampToValueAtTime(330, t + 0.09);
        }
        wg.gain.setValueAtTime(0.0001, t);
        wg.gain.exponentialRampToValueAtTime(0.08, t + 0.012);
        wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        wo.connect(wg); wg.connect(ctx.destination);
        wo.start(t); wo.stop(t + 0.14);
      }
    } catch (e) { /* 音频不可用就算了，别把彩蛋搞挂 */ }
  }
  /* 暴露给窗口动作脚本（xp-content.js 的最小化/还原/关闭）与任务栏窗口按钮。
     静音与 SOUND_ON 两层门禁在 beep 内部，调用方不用关心。 */
  window.xpBeep = beep;

  /* ========== 色散故障（两个"幕"共用，所以定义在这一层） ==========
     ⚠ 作用域教训：stopGlitch 最初定义在 shutdownSequence 内部，
     而 restore 在 showBlueScreen 里 —— 两个函数是**兄弟**不是嵌套，
     restore 调 stopGlitch 直接 ReferenceError（实测蓝屏点击无反应，
     CDP 抓到 Uncaught）。凡是要跨 shutdownSequence / showBlueScreen /
     restore 用的东西，都必须定义在这一层。 */
  var glitchTimer = null, slices = [];
  function startGlitch() {
    var reduced = false;
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    if (reduced) return;                    /* reduced-motion：CSS 那层也全部禁用 */
    document.documentElement.classList.add('xp-glitching');
    /* 两条撕裂条：top 由随机数决定，每 80ms 换一次，模拟信号横向撕开 */
    for (var gi = 0; gi < 2; gi++) {
      var sl = document.createElement('div');
      sl.className = 'xp-glitch-slice';
      document.body.appendChild(sl);
      slices.push(sl);
    }
    var jump = function () {
      for (var k = 0; k < slices.length; k++) {
        slices[k].style.top = Math.floor(Math.random() * 86) + '%';
        slices[k].style.transform = 'translateX(' + (Math.floor(Math.random() * 21) - 10) + 'px)';
      }
    };
    jump();
    glitchTimer = setInterval(jump, 80);
  }
  function stopGlitch() {
    if (glitchTimer) { clearInterval(glitchTimer); glitchTimer = null; }
    slices.forEach(function (s) { if (s.parentNode) s.parentNode.removeChild(s); });
    slices = [];
    document.documentElement.classList.remove('xp-glitching');
  }

  function shutdownSequence() {
    if (shuttingDown) return;
    shuttingDown = true;
    setMenu(false);
    beep('error');                        /* 第 1 幕配一声错误音 */

    /* 色散故障：点「关机」的瞬间挂上，**一直持续到进蓝屏才摘**（站主指定）。
       定义在上一层作用域（见 startGlitch/stopGlitch 上方的注释）。 */
    startGlitch();

    // ---- 第 1 幕：模拟系统错误窗口 ----
    var layer = document.createElement('div');
    layer.className = 'xp-error-layer';
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    layer.setAttribute('aria-label', '系统错误');

    var T = ${JSON.stringify(shutdownText())};
    var box = document.createElement('div');
    box.className = 'xp-window xp-error-dialog';
    box.innerHTML =
      '<div class="xp-window-title">' +
        '<span class="xp-window-title-text">' +
          '<svg width="1.15em" height="1.15em" viewBox="0 0 16 16" aria-hidden="true">' +
            '<use href="#icon-critical"></use>' +
          '</svg> ' + T.errorTitle +
        '</span>' +
        '<span class="xp-window-btns" role="group" aria-label="窗口操作">' +
          /* ⚠ 这里刻意**不用** data-action="close"：页面里有个通用的窗口处理器
             （scripts/xp-content.js 的 document 级点击监听）会捕获所有 .xp-window-btn，
             走它那套「关闭后生成『恢复』chip」的逻辑。错误弹窗是临时浮层，
             关掉就该彻底消失，不该在左下角留一个恢复按钮（2026-10-14 站主发现）。
             所以这里用独立类名 + 自己的点击处理，绕开通用逻辑。 */
          '<i class="xp-window-btn xp-error-close" role="button" tabindex="0" aria-label="关闭">' +
            '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>' +
          '</i>' +
        '</span>' +
      '</div>' +
      '<div class="xp-window-body">' +
        '<div class="xp-error-row">' +
          '<div class="xp-error-icon" aria-hidden="true">' +
            '<svg width="34" height="34" viewBox="0 0 16 16">' +
              '<use href="#icon-critical"></use>' +
            '</svg>' +
          '</div>' +
          '<p class="xp-error-text">' + T.errorLines.join('<br>') + '</p>' +
        '</div>' +
        '<div class="xp-error-actions">' +
          '<button type="button" class="xp-btn xp-error-ok">' + T.errorOk + '</button>' +
        '</div>' +
      '</div>';

    layer.appendChild(box);
    document.body.appendChild(layer);
    var okBtn = box.querySelector('.xp-error-ok');
    if (okBtn) okBtn.focus();

    function next() {
      document.removeEventListener('keydown', onKey);
      if (layer.parentNode) layer.parentNode.removeChild(layer);
      stopGlitch();                         /* 故障覆盖整个错误窗阶段，进蓝屏才停 */
      showBlueScreen();
    }
    function onKey(e) { if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') { e.preventDefault(); next(); } }

    if (okBtn) okBtn.addEventListener('click', next);
    var closeIco = box.querySelector('.xp-error-close');
    if (closeIco) closeIco.addEventListener('click', next);
    document.addEventListener('keydown', onKey);
  }

  // ---- 第 2 幕：蓝屏 ----
  function showBlueScreen() {
    beep('shutdown');                     /* 进蓝屏时来一段下行音 */
    var bs = document.createElement('div');
    bs.className = 'xp-bluescreen';
    bs.setAttribute('role', 'alertdialog');
    bs.setAttribute('aria-label', '系统已停止');
    var T = ${JSON.stringify(shutdownText())};
    bs.innerHTML =
      '<div class="xp-bs-inner">' +
        '<p class="xp-bs-head">' + T.bsHead + '</p>' +
        T.bsLines.map(function (l) { return '<p>' + l + '</p>'; }).join('') +
        '<p class="xp-bs-pct">0% ' + T.bsProgressSuffix + '</p>' +
        '<p class="xp-bs-code">' + T.bsCode + '</p>' +
        '<p class="xp-bs-foot">' + T.bsFoot + '</p>' +
      '</div>';
    document.body.appendChild(bs);

    // 百分比：0→100 循环，**每个数字都停留长一些、100% 停最久**（2026-10-14 站主指定）。
    // 实现：普通数字每档停 STEP_MS；到 100 后多停 HOLD_MS（4 倍）。
    // hold 用毫秒而不是"拍数"计时，两种停留就能各自独立调节。
    var pctEl = bs.querySelector('.xp-bs-pct');
    var pct = 0;
    var STEP_MS = 650;                     /* 普通数字每档停留（原 420ms，站主要求加长） */
    var HOLD_MS = 2600;                    /* 100% 的停留：约 4 倍于普通档，最显眼 */
    var holdLeft = 0;                      /* >0：正在 100% 停留，剩这么多毫秒 */
    function showPct() { if (pctEl) pctEl.textContent = pct + '% ' + T.bsProgressSuffix; }
    showPct();
    var timer = setInterval(function () {
      if (holdLeft > 0) {
        holdLeft -= STEP_MS;
        if (holdLeft <= 0) { pct = 0; showPct(); }   /* 停留结束：归零重走（必须显式归零，见下） */
        return;
      }
      /* ⚠ 归零必须在这里显式做：曾把 pct 留在 100 让下一轮 +随机数自然越界，
         结果永远 >100、永远再进停留分支 —— 卡死在 100% 不循环（实测 6.2 秒）。 */
      pct += Math.floor(Math.random() * 9) + 3;
      if (pct > 100) {
        pct = 100;
        holdLeft = HOLD_MS;
      }
      showPct();
    }, STEP_MS);

    /* 故障回收：正常路径在 next() → stopGlitch()（进蓝屏时）；
       restore() 兜住蓝屏阶段退出，顺带再收一次（幂等，重复调用无害）。 */

    function restore() {
      clearInterval(timer);
      stopGlitch();   /* 保险：错误窗阶段中途退出（不进蓝屏直接关）也立刻回收故障资源 */
      document.removeEventListener('keydown', restore);
      if (bs.parentNode) bs.parentNode.removeChild(bs);
      shuttingDown = false;
    }
    bs.addEventListener('click', restore);
    document.addEventListener('keydown', restore);
    /* 兜底：万一有人既不点也不按键，30 秒后自己退出来，别把页面永久锁住 */
    setTimeout(restore, 30000);
  }

  // ---- 关机三选面板（2026-12-17 站主要求，仿 XP「关闭计算机」） ----
  /* 点「关机」先弹这一层：待机 / 关闭计算机 / 重新启动 + 取消。
     · 待机     → 调 xp-screensaver.js 的 show()（经 window.XP_SCREENSAVER_SHOW 暴露）
     · 关闭计算机 → 原 shutdownSequence()（错误窗 → 蓝屏）
     · 重新启动 → .xp-reboot 黑屏 + 三点进度条 → location.reload()
     做这一层但不设 shuttingDown：面板打开期间不算「正在关机」，取消后一切照旧。
     按钮类名用 .xp-power-option / .xp-power-cancel-btn，不用 .xp-window-btn，绕开
     xp-content.js 的通用窗口处理器（data-xp-local / data-action 那套）。 */
  var powerOpen = false;
  function openPowerDialog() {
    if (powerOpen || shuttingDown) return;
    if (document.querySelector('.xp-power-layer')) return;
    powerOpen = true;
    setMenu(false);
    var T = ${JSON.stringify(shutdownText())};
    var layer = document.createElement('div');
    layer.className = 'xp-power-layer';
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    layer.setAttribute('aria-label', T.dialogTitle);

    function powerSvg(size) {
      return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M12 3v9"/><path d="M7.1 5.6a8 8 0 1 0 9.8 0"/></svg>';
    }
    var restartSvg = '<svg class="xp-power-option-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
    /* 待机图标用内联月牙（Feather 风格线条，stroke=currentColor 与另外两枚图标同风格；
       原先试过 <use href="#tray-moon">，Silk 渐变在 24px 下偏淡且符号要额外进 sprite）。 */
    var standbySvg = '<svg class="xp-power-option-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    var powerSvgOpt = '<svg class="xp-power-option-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M12 3v9"/><path d="M7.1 5.6a8 8 0 1 0 9.8 0"/></svg>';

    var box = document.createElement('div');
    box.className = 'xp-window xp-power-dialog';
    box.innerHTML =
      '<div class="xp-window-title">' +
        '<span class="xp-window-title-text">' +
          powerSvg('1.15em') + ' ' + T.dialogTitle +
        '</span>' +
        '<span class="xp-window-btns" role="group" aria-label="窗口操作">' +
          '<i class="xp-window-btn xp-error-close" role="button" tabindex="0" aria-label="关闭">' +
            '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>' +
          '</i>' +
        '</span>' +
      '</div>' +
      '<div class="xp-window-body">' +
        '<p class="xp-power-lead">' + T.dialogLead + '</p>' +
        '<div class="xp-power-actions">' +
          '<button type="button" class="xp-power-option" data-power="standby">' + standbySvg +
            '<span class="xp-power-option-text"><span class="xp-power-option-title">' + T.standby + '</span>' +
            '<span class="xp-power-option-hint">' + T.standbyHint + '</span></span></button>' +
          '<button type="button" class="xp-power-option" data-power="poweroff">' + powerSvgOpt +
            '<span class="xp-power-option-text"><span class="xp-power-option-title">' + T.poweroff + '</span>' +
            '<span class="xp-power-option-hint">' + T.poweroffHint + '</span></span></button>' +
          '<button type="button" class="xp-power-option" data-power="restart">' + restartSvg +
            '<span class="xp-power-option-text"><span class="xp-power-option-title">' + T.restart + '</span>' +
            '<span class="xp-power-option-hint">' + T.restartHint + '</span></span></button>' +
        '</div>' +
        '<div class="xp-power-cancel">' +
          '<button type="button" class="xp-btn xp-power-cancel-btn">' + T.cancel + '</button>' +
        '</div>' +
      '</div>';
    layer.appendChild(box);
    document.body.appendChild(layer);

    function closeDialog() {
      if (!powerOpen) return;
      powerOpen = false;
      document.removeEventListener('keydown', onKey, true);
      if (layer.parentNode) layer.parentNode.removeChild(layer);
      var sd = document.getElementById('xpShutdown');
      if (sd) { try { sd.focus(); } catch (e) {} }
    }
    function choose(action) {
      if (action === 'standby') {
        closeDialog();
        if (typeof window.XP_SCREENSAVER_SHOW === 'function') window.XP_SCREENSAVER_SHOW();
      } else if (action === 'poweroff') {
        closeDialog();
        shutdownSequence();
      } else if (action === 'restart') {
        closeDialog();
        showReboot();
      }
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); closeDialog(); return; }
      var active = document.activeElement;
      if ((e.key === 'Enter' || e.key === ' ') && active && active.classList && active.classList.contains('xp-error-close')) {
        e.preventDefault(); closeDialog(); return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var items = Array.prototype.slice.call(layer.querySelectorAll('.xp-power-option, .xp-power-cancel-btn'));
        if (!items.length) return;
        var idx = items.indexOf(active);
        var next = (e.key === 'ArrowDown') ? (idx < 0 ? 0 : idx + 1) : (idx < 0 ? -1 : idx - 1);
        next = (next + items.length) % items.length;
        items[next].focus();
        e.preventDefault();
      }
    }
    layer.addEventListener('click', function (e) {
      if (e.target === layer) { e.stopPropagation(); closeDialog(); return; }
      var opt = e.target.closest ? e.target.closest('.xp-power-option') : null;
      if (opt) { e.stopPropagation(); choose(opt.getAttribute('data-power')); return; }
      var cancel = e.target.closest ? e.target.closest('.xp-power-cancel-btn') : null;
      if (cancel) { e.stopPropagation(); closeDialog(); return; }
      var closeIco = e.target.closest ? e.target.closest('.xp-error-close') : null;
      if (closeIco) { e.stopPropagation(); closeDialog(); return; }
    });
    document.addEventListener('keydown', onKey, true);
    var defaultOpt = box.querySelector('.xp-power-option[data-power="poweroff"]') || box.querySelector('.xp-power-option');
    if (defaultOpt) { try { defaultOpt.focus(); } catch (e) {} }
  }

  // ---- 重新启动幕（2026-12-17）：短黑屏 + 三点进度条 → location.reload() ----
  function showReboot() {
    if (shuttingDown) return;
    shuttingDown = true;
    setMenu(false);
    beep('shutdown');
    var T = ${JSON.stringify(shutdownText())};
    var layer = document.createElement('div');
    layer.className = 'xp-reboot';
    layer.setAttribute('role', 'status');
    layer.setAttribute('aria-live', 'polite');
    layer.innerHTML =
      '<p class="xp-reboot-head">' + T.restartHead + '</p>' +
      '<p class="xp-reboot-sub">' + T.restartSub + '</p>' +
      '<div class="xp-reboot-bar" aria-hidden="true"><i></i><i></i><i></i></div>';
    document.body.appendChild(layer);
    window.setTimeout(function () { window.location.reload(); }, 1600);
  }

  /* vme50 暗号（xp-desk.js:232 调 window.XP_SHUTDOWN_EGG）直接进彩蛋，不经过三选面板。 */
  window.XP_SHUTDOWN_EGG = shutdownSequence;

  var sd = document.getElementById('xpShutdown');
  if (sd) sd.addEventListener('click', function (e) { e.stopPropagation(); openPowerDialog(); });
})();
`;
}

/* ⚠ 用 filter 而不是 injector.register 的直接传值：
   injector.register('body_end', 具体的字符串) 会在**模块加载那一刻**就求值，
   而那时主题配置（hexo.theme.config.menu）还没合并进来 —— 实测菜单读到空对象，
   开始菜单整个是白的（2026-10-14 踩了两轮才定位到）。
   改用 after_render:html 过滤器：它在**每次渲染 HTML 时**才执行，
   那时配置早已就绪，而且能顺手插到 </body> 之前，效果与 body_end 一致。
   taskbarJS()（约 13KB 无数据依赖的浏览器脚本）同样外链化成 /js/xp-taskbar.js：
   HTML 里只留一行 <script src>，全部页面共享缓存（审计报告 A 类第 1 条）。
   ⚠ 路由也是 generator：求值发生在**生成阶段**，配置早已合并 —— 不会再踩
     模块加载时读到空配置的坑。脚本内容随 HTML 一起在过滤器里拼版本号。
    ⚠ generator 必须返回 [{path, data}] 数组（返回映射对象会被 Hexo 8 静默丢弃）。 */
const crypto = require('crypto');
let taskbarJsVer = '';

hexo.extend.generator.register('xpjs_taskbar', () => {
  const content = taskbarJS();
  taskbarJsVer = crypto.createHash('md5').update(content).digest('hex').slice(0, 8);
  return [{ path: 'js/xp-taskbar.js', data: content }];
});

/* 第二个参数 locals 是页面渲染上下文（Hexo 把 after_render:html 别名成
   _after_html_render，调用处传的是 args: [locals]，见 dist/hexo/index.js）。
   快速启动栏要靠它的 path 判断「当前是哪个栏目」，从而不重复显示当前页图标。 */
hexo.extend.filter.register('after_render:html', (str, locals) => {
  if (!str || str.indexOf('</body>') < 0) return str;
  const ver = taskbarJsVer ? `?v=${taskbarJsVer}` : '';
  return str.replace('</body>', taskbarHTML(locals && locals.path, locals && locals.page) + `\n<script src="/js/xp-taskbar.js${ver}" defer></script>\n</body>`);
});

/* ---------------------------------------------------------- 图标标签（页面用法见 README 第 10 节） */
/* 一个页面只有一个图标，所有地方都从这里取（见上面 START_ICONS 的说明）。
   对外只暴露两个 tag：

     {% xp_page_icon /tools/ 32 %}   →  该页面的 <svg>（宽高默认 16）

   ⚠⚠ 为什么是 tag 不是 helper —— 踩过的坑，别再改回去：
     2026-10-18 给这里加过 `hexo.extend.helper.register('xp_page_icon', …)`，
     结果 Hexo **直接报 `unknown block tag: xp_page_icon`**，而且
     `hexo.extend.helper.list()` 里明明有这个名字（调试探针确认过）。
     两个 tag（xp_zzprobe / xp_page_icon）注册都正常，templates 里也能用；
     问题只出在 helper 上：脚本里一旦同时出现 `helper.register`，
     这个文件里的 helper 就不会进 nunjucks 的 helper 表。
     tag 没有这个毛病，所以**图标一律走 tag**。
     同理：想给模板加新的"输出 HTML 的东西"，优先 tag。
   ⚠ 参数写法是**空格分隔的裸值**（`{% xp_page_icon /tools/ 32 %}`），
     不要写成 `{% xp_page_icon "/tools/" 32 %}` —— Hexo 的 tag 参数是按空白切分后
     原样当字符串传进来的，加引号会把引号一起带进来（变成 `"/tools/"`），查不到图标。 */
hexo.extend.tag.register('xp_page_icon', function (args) {
  const url = String((args && args[0]) || '');
  const size = Number(args && args[1]) || 16;
  const glyph = START_ICONS[url] || START_ICON_FALLBACK;
  return '<svg viewBox="0 0 16 16" width="' + size + '" height="' + size + '" aria-hidden="true">' +
    iconUse(glyph) + '</svg>';
});

/* {% xp_pixel_rects nav-folder %}  →  只输出该图案的 <rect> 串（不带 <svg> 壳）。
   给页面 markdown 里手写的内联 SVG 用（分类/标签页的窗口标题图标）：
   那里需要自己控制 viewBox 和 class，只借点阵库的「画」。
   参数同 xp_page_icon：空格分隔裸值，不要加引号。
   缺图案同样抛错 —— 构建期炸比上线空白强。 */
hexo.extend.tag.register('xp_pixel_rects', function (args) {
  const id = String((args && args[0]) || '');
  return pixOrThrow(id);
});
