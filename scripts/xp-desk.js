/* global hexo */
'use strict';

/* ============================================================
   桌面级把戏（2026-11-14 批次）
   ------------------------------------------------------------
   ① 开机动画   —— 每会话首次进站 ≤1.1s 黑屏启动条，点任意处跳过
   ② 右键桌面菜单 —— 「刷新」彩蛋（窗口眨眼 + 一声开窗音）/「属性」
   ③ 显示属性   —— 壁纸 4 档（默认 / 青草山丘 / 星夜 / 暖霞）+ 深浅色切换
   ④ VME50 暗号 —— 键盘输入 vme50 触发任务栏暴露的关机蓝屏彩蛋
                   （停止代码本来就是 KFC_CRAZY_FRIDAY_VME50，纯致敬）
   （原 ④ 桌面图标 2026-11-14 晚按站主要求移除，deskIcons() 一并删除。）

   开窗微动画不在这里：它由 head.ejs 的内联脚本挂类（要赶首帧绘制），
   CSS 在 xp-custom.css 第 15-a 节。

   全部遵守既有约定（README 13.7.5 / 13.6）：
     · prefers-reduced-motion 一律先查再动（开机动画整段不播、刷新不眨眼）
     · 不引任何图片 / 字体文件；图标一律复用点阵真源（构建期注入）
     · 跨脚本协作走 window 全局（xpBeep / XP_SHUTDOWN_EGG / XP_MUSIC_TOGGLE
       同一套做法），不互相 require —— Hexo 的 scripts/*.js 各自独立 IIFE
     · 临时浮层自带关闭逻辑，不进 xp-content.js 的「最小化/恢复 chip」流程
   ============================================================ */

const { routeJs } = require('./lib/route-js');
const SITE_TITLE = (hexo.config && hexo.config.title) || 'Jawoo';

const DESK_DRIVER = `
(function () {
  if (window.__XP_DESK__) return;
  window.__XP_DESK__ = true;

  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  /* （2026-11-14 晚）canHover() 只被已移除的桌面图标用到，一并删除。 */

  /* ========== 开机动画（每会话一次） ==========
     sessionStorage 门控：一个会话（同一标签页关掉前）只放一遍；
     reduced-motion 直接不放；黑屏是纯装饰，aria-hidden 走人。
     1.1s 后自己退场，点击/按键随时跳过 —— 别让人等。 */
  (function bootInit() {
    if (reducedMotion()) return;
    var seen = false;
    try { seen = !!sessionStorage.getItem('xp-booted'); } catch (e) { return; }
    if (seen) return;
    try { sessionStorage.setItem('xp-booted', '1'); } catch (e) {}
    var layer = document.createElement('div');
    layer.className = 'xp-boot';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML =
      '<p class="xp-boot-title">' + ${JSON.stringify(SITE_TITLE)} + '</p>' +
      '<p class="xp-boot-sub">正在启动… 点一下跳过</p>' +
      '<div class="xp-boot-bar"><i></i><i></i><i></i></div>';
    document.body.appendChild(layer);
    var gone = false;
    function end() {
      if (gone) return;
      gone = true;
      layer.classList.add('is-out');
      setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 240);
    }
    layer.addEventListener('click', end);
    setTimeout(end, 1100);
  })();

  /* ========== 「刷新」彩蛋（右键桌面 → 刷新） ==========
     真 XP 的刷新只重画桌面；这里让全部窗口眨一下眼 + 一声开窗音，
     「有反应」就够了。reduced-motion 用户的眨眼也省（音效保留）。 */
  function deskRefresh() {
    if (window.xpBeep) window.xpBeep('open');
    if (reducedMotion()) return;
    var html = document.documentElement;
    html.classList.add('xp-desk-refresh');
    setTimeout(function () { html.classList.remove('xp-desk-refresh'); }, 240);
  }

  /* ========== 显示属性（壁纸档 + 深浅色） ==========
     壁纸选择记 localStorage（xp-wallpaper），应用 = 给 <html> 挂 data-xp-wallpaper；
     head.ejs 有一段极早应用的内联脚本，这里只是「换」的那一只手。
     深浅色不重写逻辑：直接点托盘那枚键（任务栏脚本带着 localStorage 记账
     与图标状态同步），本对话框只当个入口。 */
  var propsLayer = null;
  function wallpaperOf() {
    var w = '';
    try { w = localStorage.getItem('xp-wallpaper') || ''; } catch (e) {}
    return (w === 'grass' || w === 'night' || w === 'sunset') ? w : '';
  }
  function applyWallpaper(w) {
    try { localStorage.setItem('xp-wallpaper', w); } catch (e) {}
    if (w) document.documentElement.setAttribute('data-xp-wallpaper', w);
    else document.documentElement.removeAttribute('data-xp-wallpaper');
  }
  function closeProps() {
    if (propsLayer && propsLayer.parentNode) propsLayer.parentNode.removeChild(propsLayer);
    propsLayer = null;
  }
  function openProps() {
    closeProps();
    propsLayer = document.createElement('div');
    propsLayer.className = 'xp-props-layer';
    propsLayer.setAttribute('role', 'dialog');
    propsLayer.setAttribute('aria-modal', 'true');
    propsLayer.setAttribute('aria-label', '显示属性');
    var box = document.createElement('div');
    box.className = 'xp-window xp-props-dialog';
    box.innerHTML =
      '<div class="xp-window-title">' +
        '<span class="xp-window-title-text">显示属性</span>' +
        '<span class="xp-window-btns" role="group" aria-label="窗口操作">' +
          /* ⚠ 刻意不用 data-action="close"：xp-content.js 的通用窗口处理器会捕获它、
             走「关闭后生成恢复 chip」那套常驻流程；临时浮层关掉就该彻底消失
             （关机错误窗那条注释的同一教训）。 */
          '<i class="xp-window-btn xp-props-close" role="button" tabindex="0" aria-label="关闭">' +
            '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>' +
          '</i>' +
        '</span>' +
      '</div>' +
      '<div class="xp-window-body">' +
        '<div class="xp-props-group">' +
          '<span class="xp-props-label">壁纸</span>' +
          '<div class="xp-props-wallpapers">' +
            '<button type="button" class="xp-props-swatch" data-wall="" title="默认（XP 蓝天草地）" aria-label="默认壁纸"><span class="sw-default"></span></button>' +
            '<button type="button" class="xp-props-swatch" data-wall="grass" title="青草山丘" aria-label="青草山丘壁纸"><span class="sw-grass"></span></button>' +
            '<button type="button" class="xp-props-swatch" data-wall="night" title="星夜" aria-label="星夜壁纸"><span class="sw-night"></span></button>' +
            '<button type="button" class="xp-props-swatch" data-wall="sunset" title="暖霞" aria-label="暖霞壁纸"><span class="sw-sunset"></span></button>' +
          '</div>' +
        '</div>' +
        '<div class="xp-props-group">' +
          '<span class="xp-props-label">外观</span>' +
          '<button type="button" class="xp-btn" id="xpPropsTheme">切换深浅色</button>' +
        '</div>' +
        '<div class="xp-props-actions">' +
          '<button type="button" class="xp-btn" data-props-ok>确定</button>' +
        '</div>' +
      '</div>';
    propsLayer.appendChild(box);
    document.body.appendChild(propsLayer);

    function markCur() {
      var ws = box.querySelectorAll('.xp-props-swatch');
      for (var i = 0; i < ws.length; i++) {
        ws[i].classList.toggle('is-cur', (ws[i].getAttribute('data-wall') || '') === wallpaperOf());
      }
    }
    markCur();
    box.addEventListener('click', function (e) {
      var sw = e.target.closest && e.target.closest('.xp-props-swatch');
      if (sw) { applyWallpaper(sw.getAttribute('data-wall') || ''); markCur(); return; }
      if (e.target.closest && e.target.closest('.xp-props-close')) { closeProps(); return; }
      if (e.target.closest && e.target.closest('[data-props-ok]')) { closeProps(); return; }
    });
    var themeBtn = box.querySelector('#xpPropsTheme');
    if (themeBtn) themeBtn.addEventListener('click', function () {
      var tray = document.getElementById('xpThemeBtn');
      if (tray) tray.click();
    });
    /* 点遮罩 = 关；确定/关闭键同效。 */
    propsLayer.addEventListener('click', function (e) {
      if (e.target === propsLayer) closeProps();
    });
    var first = box.querySelector('.xp-props-swatch');
    if (first) first.focus();
  }

  /* ========== 右键桌面菜单 ==========
     只接管「桌面空白处」：窗口、链接、控件、任务栏上一律保留浏览器原生菜单
     （在文章里右键复制、图片另存是正经用途）。菜单在移动端同样可用 ——
     长按出的就是 contextmenu 事件，不需要单独适配。 */
  var menuEl = null;
  function closeMenu() {
    if (menuEl && menuEl.parentNode) menuEl.parentNode.removeChild(menuEl);
    menuEl = null;
  }
  function openMenu(x, y) {
    closeMenu();
    menuEl = document.createElement('div');
    menuEl.className = 'xp-desk-menu';
    menuEl.setAttribute('role', 'menu');
    menuEl.setAttribute('aria-label', '桌面菜单');
    menuEl.innerHTML =
      '<button type="button" data-act="refresh" role="menuitem">刷新(E)</button>' +
      '<button type="button" data-act="props" role="menuitem">属性(P)</button>';
    menuEl.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-act]');
      if (!b) return;
      e.stopPropagation();
      closeMenu();
      if (b.getAttribute('data-act') === 'refresh') deskRefresh();
      else openProps();
    });
    document.body.appendChild(menuEl);
    /* 贴边收口：右/下出界就往回挪，菜单别出屏。 */
    var mw = menuEl.offsetWidth, mh = menuEl.offsetHeight;
    if (x + mw > window.innerWidth - 6) x = Math.max(6, window.innerWidth - mw - 6);
    if (y + mh > window.innerHeight - 6) y = Math.max(6, window.innerHeight - mh - 6);
    menuEl.style.left = x + 'px';
    menuEl.style.top = y + 'px';
    var first = menuEl.querySelector('button');
    if (first) first.focus();
  }
  document.addEventListener('contextmenu', function (e) {
    var t = e.target;
    if (t && t.closest && t.closest(
      'a, button, input, textarea, select, img, video, audio, ' +
      '.xp-window, .xp-taskbar, .xp-start-menu, .xp-bubble, .mp4-screen, .xp-boot')) return;
    e.preventDefault();
    openMenu(e.clientX, e.clientY);
  });
  document.addEventListener('click', function (e) {
    if (menuEl && !(e.target.closest && e.target.closest('.xp-desk-menu'))) closeMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeMenu(); closeProps(); }
  });

  /* （2026-11-14 晚）桌面图标 deskIcons() 已随首页图标条移除。 */

  /* ========== VME50 暗号 → 蓝屏彩蛋 ==========
     只在「不在输入」时收集按键（搜索框 / 密码框 / 评论这些地方打字不算暗号）；
     Ctrl/Cmd/Alt 组合键也不算。触发即调任务栏暴露的 XP_SHUTDOWN_EGG。 */
  (function secretCode() {
    var buf = '';
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) { buf = ''; return; }
      if (!e.key || e.key.length !== 1) { if (e.key === 'Escape') buf = ''; return; }
      var t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) { buf = ''; return; }
      buf = (buf + e.key.toLowerCase()).slice(-5);
      if (buf === 'vme50') {
        buf = '';
        if (window.XP_SHUTDOWN_EGG) window.XP_SHUTDOWN_EGG();
      }
    });
  })();
})();
`;

hexo.extend.injector.register('body_end', '<script src="/js/xp-desk.js" defer></script>', 'default');
routeJs(hexo, '/js/xp-desk.js', () => DESK_DRIVER);
