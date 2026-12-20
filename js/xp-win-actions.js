
(function(){
  if (window.__XP_WIN_ACTIONS__) return;
  window.__XP_WIN_ACTIONS__ = true;

  /* 全站窗口统一补齐右上角三按钮， 026-10-13）：
     模板里没写按钮组的窗口（侧栏卡片、各页面窗口等）在这里一次性补上，
     已经有按钮组的窗口跳过。交互不用逐个绑定 —— 走下面的 document 事件委托，      新插入的按钮天然可用，键目 Enter/Space 也一样。
*/
  (function fillWindowButtons() {
    var MIN = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="7" width="8" height="2" fill="currentColor"/></svg>';
    var MAX = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
    var CLOSE = '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.4" fill="none"/></svg>';
    document.querySelectorAll('.xp-window').forEach(function (win) {
      var title = win.querySelector('.xp-window-title');
      if (!title || title.querySelector('.xp-window-btns')) return;
      var span = document.createElement('span');
      span.className = 'xp-window-btns';
      span.setAttribute('role', 'group');
      span.setAttribute('aria-label', '窗口操作');
      span.innerHTML =
        '<i class="xp-window-btn" data-action="min" role="button" tabindex="0" aria-label="最小化">' + MIN + '</i>' +
        '<i class="xp-window-btn" data-action="max" role="button" tabindex="0" aria-label="最大化">' + MAX + '</i>' +
        '<i class="xp-window-btn close" data-action="close" role="button" tabindex="0" aria-label="关闭">' + CLOSE + '</i>';
      title.appendChild(span);
    });
  })();

  /* close 不再一关了之（2026-10-12 审查新增）：XP 原语义是「关闭直到刷新」，
     误点一次窗口就回不来。现在关闭后在左下角（任务栏上方）留一枚「恢复」chip，      点一下窗口就回来；多关几个就叠几枚，全部恢复后条自动消失（CSS :empty 隐藏）。
*/
  function restoreBar() {
    var bar = document.getElementById('xp-restore-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'xp-restore-bar';
      document.body.appendChild(bar);
    }
    return bar;
  }
  function titleOf(win) {
    var t = win.querySelector('.xp-window-title-text, .xp-window-title');
    return (t && t.textContent || '').trim() || '窗口';
  }
  /* 页面级窗口判定（2026-11-08，随任务栏窗口按钮一起加）：
     只有正文外壳（.content-container）和 404 弹窗（.xp-page-fullwidth 里那扇）
     会在任务栏上留「窗口按钮」；首页便当格小窗、侧栏卡不参与 ——
     最小化它们没有意义，还会把任务栏状态搅乱。 */
  function isPageWin(win) {
    return win.classList.contains('content-container') || !!win.closest('.xp-page-fullwidth');
  }
  /* 窗口状态 → 任务栏项：最小化/已关闭时摘掉 .active（读作「没激活」），
     还原时加回。同时同步 aria-pressed / title（2026-12-17：可点击的最小化入口
     要让读屏和悬停提示都知道当前状态）。任务栏那一格的点击入口在
     xp-taskbar.js 的 taskItemToggle()。 */
  function syncPageWin(win) {
    if (!isPageWin(win)) return;
    var item = document.getElementById('xpTaskbarItem');
    if (!item) return;
    var gone = win.hasAttribute('data-xp-closed') || win.classList.contains('is-minimized');
    item.classList.toggle('active', !gone);
    item.setAttribute('aria-pressed', String(!gone));
    var name = item.getAttribute('data-xp-title') || titleOf(win);
    item.setAttribute('title', name + (gone ? ' · 点击还原窗口' : ' · 点击最小化窗口'));
  }

  /* 最小化 / 还原（2026-12-17）：
     · 最小化：先挂 .xp-min-out（CSS 让非标题栏内容 150ms 淡出 + 轻微下沉），
       150ms 动画 + 20ms 余量后挂 .is-minimized；同时记住此刻 scrollY。
     · 还原：立刻摘 .is-minimized 并挂 .xp-min-in（150ms 淡入），170ms 后
       摘 .xp-min-in，再 scrollTo 回最小化前的位置。
     · reduced-motion：跳过动画，直接切状态。
     · 同一窗口动画进行中再点（连点）直接忽略，避免类名打架。 */
  var MIN_ANIM_MS = 170;
  var minScroll = new WeakMap();
  var minTimer = new WeakMap();
  function reducedMotion() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  function minClear(win) {
    var t = minTimer.get(win);
    if (t) { clearTimeout(t); minTimer.delete(win); }
    win.classList.remove('xp-min-out', 'xp-min-in');
  }
  function minDone(win, minimize) {
    minClear(win);
    win.classList.toggle('is-minimized', !!minimize);
    syncPageWin(win);
    if (!minimize) {
      var y = minScroll.get(win);
      minScroll.delete(win);
      if (typeof y === 'number') {
        var apply = function () {
          try {
            if (reducedMotion()) window.scrollTo(0, y);
            else window.scrollTo({ top: y, behavior: 'smooth' });
          } catch (e) { try { window.scrollTo(0, y); } catch (e2) {} }
        };
        window.requestAnimationFrame(function () { window.setTimeout(apply, 0); });
      }
    }
  }
  function minimizeWithAnim(win, wantMin) {
    if (!win) return;
    if (win.classList.contains('xp-min-out') || win.classList.contains('xp-min-in')) return;
    var minimize = (wantMin === undefined) ? !win.classList.contains('is-minimized') : !!wantMin;
    if (win.hasAttribute('data-xp-closed')) return;
    if (minimize) {
      if (!win.classList.contains('is-minimized')) {
        try { minScroll.set(win, window.scrollY || window.pageYOffset || 0); } catch (e) {}
      }
    }
    if (window.xpBeep) window.xpBeep(minimize ? 'close' : 'open');
    if (reducedMotion()) { minDone(win, minimize); return; }
    if (minimize) {
      win.classList.add('xp-min-out');
      /* 动画挂的是子元素（> *:not(.xp-window-title)），animationend 会冒泡但
         e.target 是子元素 —— 直接按时长收尾更可靠（150ms 动画 + 20ms 余量）。 */
      var t = window.setTimeout(function () { minDone(win, true); }, MIN_ANIM_MS);
      minTimer.set(win, t);
    } else {
      win.classList.remove('is-minimized');
      win.classList.add('xp-min-in');
      syncPageWin(win);
      var t2 = window.setTimeout(function () { minDone(win, false); }, MIN_ANIM_MS);
      minTimer.set(win, t2);
    }
  }
  window.xpMinimizeWindow = minimizeWithAnim;

  function closeWindow(win) {
    if (win.hasAttribute('data-xp-closed')) return;
    win.setAttribute('data-xp-closed', '1');
    syncPageWin(win);
    if (window.xpBeep) window.xpBeep('close');
    var chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'xp-restore-chip';
    var name = titleOf(win);
    /* 2026-11-06：原来写的是 '恢复。' + name + '。' —— 窗口标题本身常带标点
       （「参考过设计与思路的项目」），再补句号会变成两句独立的话，读起来像
       两条不同的提示。改成冒号分隔：'恢复：前端库（…）'。 */
    chip.textContent = '恢复：' + name;
    chip.title = name + ' —— 点击恢复窗口';
    chip.setAttribute('aria-label', '恢复窗口 ' + name);
    chip.addEventListener('click', function () {
      win.removeAttribute('data-xp-closed');
      chip.remove();
      syncPageWin(win);
      if (window.xpBeep) window.xpBeep('open');
    });
    restoreBar().appendChild(chip);
  }

  /* 页面外壳也算一个「窗口」（2026-11-02 修复）：
     归档 / 分类 / 标签 / 独立页面这几页的标题栏是 xp-window-title.ejs 画的，
     外面套的是 .content-container，不是 .xp-window。
     以前点最小化/最大化/关闭三个按钮毫无反应（btn.closest('.xp-window') 找不到就 return）。
     现在找不到 .xp-window 时退回外壳，外壳复用同一套状态类，
     配套样式在 source/_css/03-window.css 的「页面外壳的窗口状态」一节。 */
  function windowOf(btn) {
    var win = btn.closest('.xp-window');
    if (win) return win;
    var title = btn.closest('.xp-window-title');
    if (!title) return null;
    var shell = title.parentElement;
    if (!shell || !shell.classList.contains('content-container')) return null;
    return shell;
  }

  function act(btn) {
    /* data-xp-local = 临时浮层（邮箱弹窗、关机错误窗）的豁免标记，        它们自带关闭逻辑，绝不能进「最小化/恢复 chip」这套常驻窗口流程，
       否则关掉浮层后左下角会冒出一个多余的「恢复」按钮（2026-10-14 实测踩过）。
*/
    if (btn.getAttribute('data-xp-local')) return;
    var win = windowOf(btn);
    if (!win) return;
    var a = btn.getAttribute('data-action');
    if (a === 'min') {
      /* 最小化/还原走统一动画实现（2026-12-17）：见上面 minimizeWithAnim()。
         开合音也在里面（静音/配置门禁在 xpBeep 内部）。 */
      minimizeWithAnim(win);
    }
    else if (a === 'max') win.classList.toggle('is-maximized');
    else if (a === 'close') closeWindow(win);
  }
  document.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('.xp-window-btn') : null;
    if (b) { act(b); return; }
    /* 便签关闭：点右下角卷角隐藏整块 .xp-bubble，并在「左下角恢复条」加一枚 chip 可恢复（2026-12-20 站主要求）。
       用事件委托，首页/工具页便签、以及未来动态插入的便签都天然生效；
       不用 .xp-window-btn 类，避免被上面 act() 误当窗口按钮。 */
    var nc = e.target.closest ? e.target.closest('.xp-note-close') : null;
    if (nc) {
      var note = nc.closest('.xp-bubble');
      if (note && !note.hidden) {
        note.hidden = true;
        if (window.xpBeep) window.xpBeep('close');
        var bar = document.getElementById('xp-restore-bar');
        if (!bar) { bar = document.createElement('div'); bar.id = 'xp-restore-bar'; document.body.appendChild(bar); }
        var chip = document.createElement('button');
        chip.type = 'button'; chip.className = 'xp-restore-chip';
        chip.textContent = '恢复：桌面备忘';
        chip.title = '桌面备忘 —— 点击恢复便签';
        chip.setAttribute('aria-label', '恢复便签 桌面备忘');
        chip.addEventListener('click', function () {
          note.hidden = false; chip.remove();
          if (window.xpBeep) window.xpBeep('open');
        });
        bar.appendChild(chip);
      }
    }
  });
  /* 键盘操作：Enter / Space 触发 */
  document.addEventListener('keydown', function(e){
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var b = document.activeElement;
    if (b && b.classList && b.classList.contains('xp-window-btn')) {
      e.preventDefault(); act(b);
    }
  });

  /* 标题栏拖动窗口（2026-11-09，README 14.1 ① P1-5）。
     为什么用 transform 而不是改 left/top：.xp-window 在便当格里是 grid item，
     改 left/top 得先 position:relative，而 .content-container 本来就用 relative
     做定位基准，混在一起会改包含块语义。transform 不参与 layout，拖走的窗口
     在原位留下空洞 —— 这正是「窗口被挪开」该有的样子，双击即可复位。

     四条硬约束：
       1) 拖动期间必须摘掉 .xp-window 的 transition（transform 0.2s），
          否则每一帧都在插值里，越拖越粘，手感像拉橡皮筋。
       2) 水平整窗留在视口内（越界会让页面长出横向滚动条）；纵向只保证标题栏
          不低于视口底 60px —— 拖出画外就再也抓不回来。
       3) 触屏/无悬停设备直接不挂：拖窗会抢走滚动，而窗口在小屏本来就铺满。
       4) 三个窗口按钮区不参与拖动（e.target.closest('.xp-window-btn') 提前 return）。
     不做位置记忆：刷新回原位才像「页面」，记位置像「桌面」，而这里是前者。 */
  (function dragWindows() {
    if (!window.matchMedia || !window.matchMedia('(hover: hover)').matches) return;

    var DEAD_ZONE = 3;   /* 点标题不产生位移的死区 */
    var zTop = 500;
    var active = null, initRect = null;
    var startX = 0, startY = 0, baseX = 0, baseY = 0, moved = false;

    /* 当前位移从 computed transform 里读，不自己记账 —— 双击复位后账会错 */
    function offsetOf(el) {
      var m = getComputedStyle(el).transform;
      if (!m || m === 'none') return { x: 0, y: 0 };
      var p = m.match(/matrix(([^)]+))/);
      if (!p) return { x: 0, y: 0 };
      var v = p[1].split(',');
      return { x: parseFloat(v[4]) || 0, y: parseFloat(v[5]) || 0 };
    }

    function put(el, x, y) {
      el.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    }

    function movable(win) {
      return !!win && !win.classList.contains('is-minimized') &&
        !win.classList.contains('is-maximized');
    }

    document.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      var t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('.xp-window-btn')) return;
      var title = t.closest('.xp-window-title');
      if (!title) return;
      var win = title.parentElement;
      if (!movable(win)) return;

      var o = offsetOf(win);
      active = win;
      initRect = win.getBoundingClientRect();
      startX = e.clientX; startY = e.clientY;
      baseX = o.x; baseY = o.y;
      moved = false;
      win.style.transition = 'none';
      win.style.zIndex = ++zTop;
      win.classList.add('is-dragging');
      /* 阻止文本选中与图片拖影；标题栏里没有可交互元素，不会误伤 */
      e.preventDefault();
    });

    document.addEventListener('pointermove', function (e) {
      if (!active) return;
      var dx = e.clientX - startX, dy = e.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < DEAD_ZONE) return;
      moved = true;
      var vw = document.documentElement.clientWidth;
      var vh = document.documentElement.clientHeight;
      /* 水平：整窗留在视口内。原以为「允许半个窗口拖出边界」更像桌面，实测不行 ——
         transform 溢出的部分会计入 scrollable area，页面凭空多出一条横向滚动条，
         整个版面能左右晃（1440 下 scrollWidth 从 1423 涨到 1590）。收益是「更真」，
         代价是整页错位。窗口比视口还宽时（窄屏外壳）maxLeft 取 0，锁死不动也不会溢出。
         垂直：只要求标题栏留 60px 在视口内 —— 整窗约束会让 900px 高的页面外壳
         一步都移不动；多出来的高度只是让页面变长，滚一下就能看全。 */
      var maxLeft = Math.max(0, vw - initRect.width);
      var left = Math.min(Math.max(initRect.left + dx, 0), maxLeft);
      var top = Math.min(Math.max(initRect.top + dy, 0), vh - 60);
      put(active, baseX + (left - initRect.left), baseY + (top - initRect.top));
    });

    function release() {
      if (!active) return;
      active.style.transition = '';
      active.classList.remove('is-dragging');
      active = null; initRect = null; moved = false;
    }
    document.addEventListener('pointerup', release);
    document.addEventListener('pointercancel', release);

    /* 双击标题栏复位。顺带把 zIndex 也清掉，否则复位后还压着别的窗口。 */
    document.addEventListener('dblclick', function (e) {
      var t = e.target;
      if (!t || !t.closest || t.closest('.xp-window-btn')) return;
      var title = t.closest('.xp-window-title');
      if (!title) return;
      var win = title.parentElement;
      if (!movable(win)) return;
      win.style.transform = '';
      win.style.zIndex = '';
    });
  })();
})();
