'use strict';
// Everything that makes the screens feel smooth: changing only what differs, small movements, dragging and swiping.
const Motion = (() => {
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- put new HTML on the screen by changing only what is different. Things with data-k are recognised by it.
  const keyOf = n => (n.nodeType === 1 ? n.getAttribute('data-k') : null);
  const alike = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b);
  function attrs(a, b) {
    for (const x of b.attributes) if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value);
    if (a.attributes.length !== b.attributes.length) for (const x of [...a.attributes]) if (!b.hasAttribute(x.name) && x.name !== 'style') a.removeAttribute(x.name);
  }
  function patch(a, b) {
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    const keep = a.hasAttribute('data-keep') && b.hasAttribute('data-keep');
    if (a.isEqualNode(b) && a.nodeName !== 'INPUT' && !a.querySelector('input, select')) return;
    attrs(a, b);
    if (keep) return;
    if (a.nodeName === 'INPUT') { if (a !== document.activeElement) { a.value = b.getAttribute('value') || ''; a.checked = b.hasAttribute('checked'); } return; }
    kids(a, b);
    if (a.nodeName === 'SELECT') a.value = b.value;
  }
  function kids(a, b) {
    // Mostly the same things in the same order: then only what is in them.
    let p = a.firstChild, q = b.firstChild; while (p && q && alike(p, q)) { p = p.nextSibling; q = q.nextSibling; }
    if (!p && !q) { p = a.firstChild; q = b.firstChild; while (p) { const n = p.nextSibling; patch(p, q); p = n; q = q.nextSibling; } return; }
    const named = {}; for (const n of a.childNodes) { const k = keyOf(n); if (k !== null) named[k] = n; }
    let at = a.firstChild;
    for (const want of [...b.childNodes]) {
      const k = keyOf(want); let have = k !== null ? named[k] : at;
      // Without a name: the next thing of the same kind, as long as it does not have a name of its own.
      if (k === null && have && !alike(have, want)) { let q = at; while (q && !alike(q, want)) q = q.nextSibling; have = q && !passes(at, q) ? q : null; }
      if (have && alike(have, want)) {
        if (have !== at) a.insertBefore(have, at); else at = at.nextSibling;
        patch(have, want);
      } else a.insertBefore(want, at);
    }
    while (at) { const n = at.nextSibling; a.removeChild(at); at = n; }
  }
  const passes = (from, to) => { for (let q = from; q && q !== to; q = q.nextSibling) if (keyOf(q) !== null) return true; return false; };
  function morph(el, html) { const t = document.createElement(el.nodeName); t.innerHTML = html; kids(el, t); }

  // ---- movements. dir: 1 from the right, -1 from the left, 0 only fades in.
  function enter(el, dir) { if (el && el.animate && !calm()) el.animate([{opacity: 0, transform: 'translateX(' + (dir || 0) * 28 + 'px)'}, {opacity: 1, transform: 'none'}], {duration: dir ? 200 : 140, easing: 'cubic-bezier(.2,.8,.2,1)'}); }
  function pop(el) { if (el && el.animate && !calm()) el.animate([{transform: 'scale(.86)'}, {transform: 'scale(1.06)', offset: .55}, {transform: 'none'}], {duration: 240, easing: 'ease-out'}); }
  function buzz(p) { try { if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(p); } catch (e) { /* not on this device */ } }
  // Bring something into view, but only if it is hidden behind the bars.
  function reveal(el, top, bottom) {
    if (!el) return; const r = el.getBoundingClientRect(), lo = window.innerHeight - bottom;
    const by = r.bottom > lo ? r.bottom - lo + 12 : r.top < top ? r.top - top - 12 : 0;
    if (by) window.scrollBy({top: by, behavior: calm() ? 'auto' : 'smooth'});
  }

  // ---- drag a panel down to close it
  function drag(el, closed) {
    let y0 = 0, x0 = 0, t0 = 0, dy = 0, on = false, may = false;
    el.addEventListener('touchstart', e => { may = e.touches.length === 1 && el.scrollTop <= 0 && !e.target.closest('input, select'); on = false; dy = 0; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = e.timeStamp; }, {passive: true});
    el.addEventListener('touchmove', e => {
      if (!may) return; dy = e.touches[0].clientY - y0;
      if (!on) { if (Math.abs(dy) < 8) return; if (dy < 0 || Math.abs(e.touches[0].clientX - x0) > dy) { may = false; return; } on = true; el.style.transition = 'none'; }
      if (e.cancelable) e.preventDefault(); el.style.transform = 'translateY(' + Math.max(0, dy) + 'px)';
    }, {passive: false});
    const end = e => { if (!on) return; on = may = false; const fast = dy / Math.max(1, e.timeStamp - t0) > .6; el.style.transition = ''; if (e.type === 'touchend' && (dy > 130 || (fast && dy > 40))) closed(); setTimeout(() => { el.style.transform = ''; }, 16); };
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  }
  // ---- swipe sideways. go(1): to the next, go(-1): to the one before.
  function swipe(el, ok, go) {
    let x0 = 0, y0 = 0, t0 = 0, may = false;
    el.addEventListener('touchstart', e => { may = e.touches.length === 1 && !e.target.closest('input, select, .days, .seg, .segs') && ok(); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = e.timeStamp; if (x0 < 24 || x0 > window.innerWidth - 24) may = false; }, {passive: true});      // the edges belong to the phone's own back gesture
    el.addEventListener('touchend', e => { if (!may) return; may = false; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy) && e.timeStamp - t0 < 600) go(dx < 0 ? 1 : -1); }, {passive: true});
  }
  // ---- hold − or + to keep going
  function hold(sel, again) {
    let t = 0, ran = false;
    const stop = () => { clearTimeout(t); t = 0; };
    document.addEventListener('pointerdown', e => { const b = e.target.closest(sel); if (!b || b.disabled) return; ran = false; stop(); const go = ms => { t = setTimeout(() => { if (!b.isConnected) return; ran = true; again(b); go(Math.max(55, ms * .85)); }, ms); }; go(420); });
    ['pointerup', 'pointercancel', 'pointerleave', 'scroll'].forEach(x => document.addEventListener(x, stop, {passive: true, capture: x === 'scroll'}));
    document.addEventListener('contextmenu', e => { if (e.target.closest(sel)) e.preventDefault(); });
    // The tap at the end of holding must not count once more.
    document.addEventListener('click', e => { if (ran && e.target.closest(sel)) { ran = false; e.stopPropagation(); e.preventDefault(); } }, true);
  }
  return {morph, enter, pop, buzz, reveal, drag, swipe, hold, calm};
})();
