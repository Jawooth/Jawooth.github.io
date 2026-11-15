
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
      /* data-xp-keep（2026-11-14 深夜加，当晚又撤）：曾用它让「快速导航」不画关闭键
         —— 撤销原因：全关彩蛋要求口径名副其实，且恢复 chip 已让「误关」可逆
         （关了左下角立刻出现「恢复：快速导航」）。机制本身没有第二个使用者，
         一并删除（站主洁癖：不留死机制）。 */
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
  /* 播放器的当前播放态（xp-player.js 每次播放/暂停都会广播 xp-music），
     上面 closeWindow 用它决定「关播放器要不要顺手暂停」。 */
  var playerPlaying = false;
  document.addEventListener('xp-music', function (ev) {
    playerPlaying = !!(ev && ev.detail && ev.detail.playing);
  });
  function titleOf(win) {
    var t = win.querySelector('.xp-window-title-text, .xp-window-title, .mp4-brand');
    var name = (t && t.textContent || '').trim();
    /* 没有标题栏的窗口（首页便签 .xp-bubble）：名字写在 data-win-name 上，
       恢复 chip 的文案从那里取（「恢复：便签」），而不是落进「窗口」的兜底。 */
    if (!name && win.getAttribute) name = win.getAttribute('data-win-name') || '';
    return name || '窗口';
  }
  /* 页面级窗口判定（2026-11-08，随任务栏窗口按钮一起加）：
     只有正文外壳（.content-container）和 404 弹窗（.xp-page-fullwidth 里那扇）
     会在任务栏上留「窗口按钮」；首页便当格小窗、侧栏卡不参与 ——
     最小化它们没有意义，还会把任务栏状态搅乱。 */
  function isPageWin(win) {
    return win.classList.contains('content-container') || !!win.closest('.xp-page-fullwidth');
  }
  /* 窗口状态 → 任务栏项：最小化/已关闭时摘掉 .active（读作「没激活」），
     还原时加回。任务栏那一格的点击入口在 xp-taskbar.js 的 taskItemToggle()。 */
  function syncPageWin(win) {
    if (!isPageWin(win)) return;
    var item = document.getElementById('xpTaskbarItem');
    if (!item) return;
    var gone = win.hasAttribute('data-xp-closed') || win.classList.contains('is-minimized');
    item.classList.toggle('active', !gone);
  }

  /* 全关检测（2026-11-14）：关掉一扇后看看页面上还有没有「能关而没关」的窗。
     判据数的是**按钮**而不是窗口：带 data-action="close" 的关闭键所属的窗全部
     data-xp-closed 了，就等于「能关的全关了」。这一口径天然排除了：
       · 没有关闭键的装饰窗（各页面只读小窗）；
       · 临时浮层（data-xp-local，邮箱弹窗等自带关闭逻辑，不进常驻窗口状态机）。
     纳入的都是真窗口：便当格 .xp-window（含快速导航，11-14 夜撤销 keep 起可关）、
     页面外壳、播放器 slot、首页便签（右下角卷角键）。
     最小化的窗不算关（XP 语义里它还在任务栏上），所以 is-minimized 不参与判定。
     检测必须放在 closeWindow 里：这里是所有关闭动作的必经之路，
     「刚关的是哪扇、还剩哪几扇」只有这里最清楚；弹窗本体与文案、
     「同一会话只弹一次」的闸门都在 xp-taskbar.js 的 XP_EMPTY_EGG 那边。 */
  function allClosableClosed() {
    var btns = document.querySelectorAll('.xp-window-btn[data-action="close"]');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('data-xp-local')) continue;   /* 临时浮层：自带关闭，不算数 */
      var w = windowOf(btns[i]);
      if (w && !w.hasAttribute('data-xp-closed')) return false;
    }
    return true;
  }

  function closeWindow(win) {
    if (win.hasAttribute('data-xp-closed')) return;
    /* 关播放器前先把歌停掉（2026-11-14 深夜）：否则窗没了声音还在，
       找不到任何按钮能停。播放态由 xp-player.js 广播的 xp-music 事件记着，
       正在放就调它暴露的 XP_MUSIC_TOGGLE 暂停（恢复窗口不自动续播 ——
       XP 的语义也是重开窗口不放媒体）。 */
    if (win.classList.contains('xp-music-slot') && playerPlaying && typeof window.XP_MUSIC_TOGGLE === 'function') {
      window.XP_MUSIC_TOGGLE();
    }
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
    /* 全关彩蛋（2026-11-14）：这一关把「能关的」全部关掉了 → 交给 xp-taskbar.js
       的 XP_EMPTY_EGG 弹一扇关机同款错误窗。缓 350ms 再检测：让关窗先落地
       （chip 也先冒出来），并在触发前复查一遍 —— 这 350ms 里用户手快点了
       「恢复」chip 的话就不算全关了，别弹。 */
    if (typeof window.XP_EMPTY_EGG === 'function') {
      setTimeout(function () {
        if (allClosableClosed()) window.XP_EMPTY_EGG();
      }, 350);
    }
  }

  /* 一键恢复所有窗口（2026-11-15 站主要求）：全关彩蛋错误窗里的「恢复」按钮调它。
     口径与 allClosableClosed 完全对称（同一份「能关的窗」名单：data-action="close"
     键所属的窗、data-xp-local 浮层豁免）—— 关了哪些就恢复哪些。
     恢复走与恢复 chip 相同的三步（摘属性 + syncPageWin + 开窗音），
     音效只发一声（逐 chip 点回去会连响 N 声，一键恢复就该是一声）；
     左下角的恢复 chip 整条清空（全恢复了，条自己随 :empty 隐藏）。 */
  window.XP_RESTORE_ALL = function () {
    var btns = document.querySelectorAll('.xp-window-btn[data-action="close"]');
    var restored = 0;
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('data-xp-local')) continue;
      var w = windowOf(btns[i]);
      if (w && w.hasAttribute('data-xp-closed')) {
        w.removeAttribute('data-xp-closed');
        syncPageWin(w);
        restored++;
      }
    }
    var bar = restoreBar();
    while (bar.firstChild) bar.removeChild(bar.firstChild);
    if (restored && window.xpBeep) window.xpBeep('open');
  };

  /* 页面外壳也算一个「窗口」（2026-11-02 修复）：
     归档 / 分类 / 标签 / 独立页面这几页的标题栏是 xp-window-title.ejs 画的，
     外面套的是 .content-container，不是 .xp-window。
     以前点最小化/最大化/关闭三个按钮毫无反应（btn.closest('.xp-window') 找不到就 return）。
     现在找不到 .xp-window 时退回外壳，外壳复用同一套状态类，
     配套样式在 source/css/xp-custom.css 的「页面外壳的窗口状态」一节。 */
  function windowOf(btn) {
    /* 播放器的最小化/关闭（2026-11-14 深夜）：按钮在品牌条 .mp4-win-btns 里，
       状态类/属性直接挂在 .xp-music-slot 上 —— 它不是 .xp-window，
       但复用同一套 is-minimized / data-xp-closed 状态与恢复 chip。 */
    var slot = btn.closest('.mp4-win-btns') && btn.closest('.xp-music-slot');
    if (slot) return slot;
    /* 首页便签（2026-11-14 夜）：右下角卷角按钮（.bubble-flip）在 .xp-bubble 里 ——
       便签不是 .xp-window，但「撕掉 = 关闭」走同一套状态机：data-xp-closed 隐藏、
       恢复 chip 弹回、全关检测照数它。全关彩蛋的口径因此完整：便签也关得掉。 */
    var bubble = btn.closest('.xp-bubble');
    if (bubble) return bubble;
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
      win.classList.toggle('is-minimized');
      syncPageWin(win);
      /* 窗口开合音（2026-11-08）：合成音、零文件；静音/配置门禁在 xpBeep 内部。 */
      if (window.xpBeep) window.xpBeep(win.classList.contains('is-minimized') ? 'close' : 'open');
    }
    else if (a === 'max') win.classList.toggle('is-maximized');
    else if (a === 'close') closeWindow(win);
  }
  document.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('.xp-window-btn') : null;
    if (b) act(b);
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
