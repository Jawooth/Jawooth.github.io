/* global hexo */
/**
 * 共用窗口管理器 /js/xp-window-manager.js（2026-12-18）
 * ------------------------------------------------------------------
 * 作品查看器、工具页桌面应用共用这一套运行时：打开一个 XP 小窗 →
 * 自动生成任务栏按钮 → 最小化 / 还原 / 最大化 / 关闭 / 焦点层级。
 * 设计约束：
 *   · 弹窗按钮带 data-xp-local，躲开 xp-content.js 那套「页面窗口」
 *     委托处理器（它会 fallback 到 .content-container，误伤页面外壳）；
 *   · 脚本本体是常量，走 routeJs 外链，每页 HTML 只多一行 <script>；
 *   · 样式全部落在 source/_css/15-float-window.css，遵守审美门禁。
 */
'use strict';

const { routeJs, withJsVer } = require('./lib/route-js');

const MANAGER = String.raw`
(function () {
  if (window.__XP_WINDOW_MANAGER__) return;
  window.__XP_WINDOW_MANAGER__ = true;

  var MIN = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg>';
  var MAX = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
  var CLOSE = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>';

  function escAttr(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var layer = null;
  var taskbarCenter = null;
  var windows = [];      /* { id, el, chip, title } */
  var zTop = 10010;
  var seq = 0;

  function ensureLayer() {
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'xp-float-layer';
      layer.id = 'xpFloatLayer';
      document.body.appendChild(layer);
    }
    if (!taskbarCenter) taskbarCenter = document.querySelector('.xp-taskbar-center');
    return layer;
  }

  function beep(kind) { if (window.xpBeep) window.xpBeep(kind); }

  function focusWin(win) {
    if (!win) return;
    windows.forEach(function (w) {
      w.el.classList.remove('is-focused');
      if (!w.el.classList.contains('is-minimized')) w.chip.classList.add('active');
    });
    win.el.classList.add('is-focused');
    win.el.style.zIndex = String(++zTop);
    win.chip.classList.add('active');
  }

  function setMinimized(win, yes) {
    var el = win.el;
    el.classList.toggle('is-minimized', !!yes);
    win.chip.classList.toggle('active', !yes);
    if (!yes) focusWin(win);
    beep(yes ? 'close' : 'open');
  }

  function destroy(win) {
    var i = windows.indexOf(win);
    if (i >= 0) windows.splice(i, 1);
    if (win.el && win.el.parentNode) win.el.parentNode.removeChild(win.el);
    if (win.chip && win.chip.parentNode) win.chip.parentNode.removeChild(win.chip);
    beep('close');
  }

  function activate(win) {
    if (win.el.classList.contains('is-minimized')) setMinimized(win, false);
    else focusWin(win);
  }

  function place(win) {
    var el = win.el;
    if (el.classList.contains('is-maximized')) return;
    var idx = windows.indexOf(win);
    var w = Math.min(optsWidth(win), window.innerWidth - 24);
    var h = Math.min(window.innerHeight - 110, optsHeight(win));
    el.style.width = w + 'px';
    el.style.maxHeight = h + 'px';
    var left = Math.round((window.innerWidth - w) / 2) + idx * 22;
    var top = 46 + idx * 22;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
    top = Math.max(8, Math.min(top, window.innerHeight - 90));
    el.style.left = left + 'px';
    el.style.top = top + 'px';
  }
  function optsWidth(win) { return win.width || 760; }
  function optsHeight(win) { return win.height || 640; }

  function button(cls, action, label, html) {
    return '<i class="xp-window-btn ' + cls + '" data-action="' + action + '"' +
      ' data-xp-local="1" role="button" tabindex="0" aria-label="' + label + '">' + html + '</i>';
  }

  /**
   * 更新已打开窗口的内容（作品弹窗上/下篇原地切换，不再堆叠新窗口）。
   */
  function update(id, opts) {
    var win = windows.filter(function (w) { return w.id === id; })[0];
    if (!win) return open(opts);
    opts = opts || {};
    var title = String(opts.title || win.title || '窗口');
    var icon = opts.icon ? '<svg class="inline-icon" aria-hidden="true"><use href="#' + opts.icon + '"/></svg>' : '';
    win.title = title;
    var titleText = win.el.querySelector('.xp-float-title-text');
    var titleWrap = win.el.querySelector('.xp-window-title-text');
    var body = win.el.querySelector('.xp-float-body');
    if (titleText) titleText.textContent = title;
    if (titleWrap && icon) {
      var old = titleWrap.querySelector('.inline-icon');
      if (old) old.remove();
      titleWrap.insertAdjacentHTML('afterbegin', icon);
    }
    if (body) {
      body.innerHTML = opts.html || '';
      body.scrollTop = 0;
    }
    win.el.setAttribute('aria-label', title);
    win.chip.setAttribute('aria-label', '窗口按钮：' + title);
    win.chip.setAttribute('title', title);
    var chipText = win.chip.querySelector('.xp-taskbar-title');
    if (chipText) chipText.textContent = title;
    if (opts.width) win.width = opts.width;
    if (opts.height) win.height = opts.height;
    if (win.el.classList.contains('is-maximized')) win.el.classList.remove('is-maximized');
    place(win);
    focusWin(win);
    return win;
  }

  /**
   * XPWindowManager.open({ id, title, icon, html, className, width, height })
   * 返回窗口记录；再次 open 同一个 id 时直接激活已有窗口。
   */
  function open(opts) {
    opts = opts || {};
    var id = String(opts.id || ('win-' + (++seq)));
    var existing = windows.filter(function (w) { return w.id === id; })[0];
    if (existing) { activate(existing); return existing; }
    ensureLayer();
    if (!layer) return null;

    var title = String(opts.title || '窗口');
    var safeTitle = escAttr(title);
    var safeIcon = opts.icon ? escAttr(opts.icon) : '';
    var icon = safeIcon ? '<svg class="inline-icon" aria-hidden="true"><use href="#' + safeIcon + '"/></svg>' : '';
    var el = document.createElement('div');
    el.className = 'xp-window xp-float-window' + (opts.className ? ' ' + opts.className : '');
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');
    el.setAttribute('aria-label', title);
    el.dataset.xpWindowId = id;
    el.innerHTML =
      '<div class="xp-window-title">' +
      '<span class="xp-window-title-text">' + icon + '<span class="xp-float-title-text">' + safeTitle + '</span></span>' +
      '<span class="xp-window-btns" role="group" aria-label="窗口操作">' +
      button('', 'min', '最小化', MIN) + button('', 'max', '最大化', MAX) +
      button('close', 'close', '关闭', CLOSE) +
      '</span></div>' +
      '<div class="xp-window-body xp-float-body">' + (opts.html || '') + '</div>';

    var chip = document.createElement('div');
    chip.className = 'xp-taskbar-item xp-float-chip active';
    chip.setAttribute('role', 'button');
    chip.setAttribute('tabindex', '0');
    chip.setAttribute('aria-label', '窗口按钮：' + title);
    chip.setAttribute('title', title);
    chip.innerHTML = (icon || '') + '<span class="xp-taskbar-title">' + safeTitle + '</span>';

    var win = { id: id, el: el, chip: chip, title: title,
                width: opts.width || 760, height: opts.height || 640 };
    windows.push(win);
    layer.appendChild(el);
    if (taskbarCenter) taskbarCenter.appendChild(chip);
    place(win);

    chip.addEventListener('click', function () { activate(win); });
    chip.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(win); }
    });
    el.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.xp-window-btn[data-xp-local]') : null;
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      if (action === 'min') setMinimized(win, true);
      else if (action === 'max') {
        el.classList.toggle('is-maximized');
        if (el.classList.contains('is-maximized')) { el.style.width=''; el.style.height=''; el.style.left=''; el.style.top=''; }
        else place(win);
        focusWin(win);
      } else if (action === 'close') destroy(win);
    });
    el.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var b = document.activeElement;
      if (b && b.classList && b.classList.contains('xp-window-btn') && b.getAttribute('data-xp-local')) {
        e.preventDefault(); b.click();
      }
    });
    el.addEventListener('pointerdown', function () { focusWin(win); });

    focusWin(win);
    return win;
  }

  function closeById(id) {
    var win = windows.filter(function (w) { return w.id === id; })[0];
    if (win) destroy(win);
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !windows.length) return;
    var top = windows.slice().sort(function (a, b) {
      return (parseInt(b.el.style.zIndex || '0', 10) || 0) - (parseInt(a.el.style.zIndex || '0', 10) || 0);
    })[0];
    if (top) destroy(top);
  });

  window.XPWindowManager = {
    open: open, close: closeById, update: update,
    list: function () { return windows.slice(); }
  };
})();
`;

routeJs(hexo, '/js/xp-window-manager.js', () => MANAGER);

hexo.extend.helper.register('xp_window_manager', () =>
  withJsVer('<script src="/js/xp-window-manager.js" defer></script>', '/js/xp-window-manager.js'));
