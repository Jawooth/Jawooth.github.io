
(function () {
  if (window.__XP_FOCUS_FADE__) return;
  window.__XP_FOCUS_FADE__ = true;
  var DELAY = 1200;
  var byPointer = false;
  var timer = null;
  var dimmed = null;

  function undim() {
    if (dimmed) dimmed.classList.remove('xp-ring-dim');
    dimmed = null;
  }
  function stop() { clearTimeout(timer); undim(); }

  document.addEventListener('pointerdown', function () { byPointer = true; }, true);
  document.addEventListener('keydown', function () { byPointer = false; stop(); }, true);
  document.addEventListener('focusout', stop, true);

  document.addEventListener('focusin', function (e) {
    var el = e.target;
    if (!el || !el.matches || el === document.body) return;
    if (!byPointer) return;              /* 键盘 Tab 来的焦点：环要一直亮着 */
    stop();
    timer = setTimeout(function () {
      if (el !== document.activeElement) return;
      var tag = (el.tagName || '').toLowerCase();
      if (el.isContentEditable || tag === 'input' || tag === 'textarea') {
        el.classList.add('xp-ring-dim');
        dimmed = el;                     /* 输入类：只淡环，不抢焦点 */
      } else {
        el.blur();
      }
    }, DELAY);
  }, true);
})();
