/*
 * Cherry on Finance: canvas bitmaps that land on whole screen pixels.
 *
 * The browser lays a canvas on whole device pixels. A bitmap one pixel wider or
 * narrower than that box gets resampled: the middle of the picture turns soft and
 * shifts by half a pixel. C.fit(canvas) gives the exact size instead, so every
 * glyph reaches the screen the way it was drawn.
 *
 *   w, h     CSS size of the box, before any transform
 *   dpr      pixel ratio, capped at 2
 *   W, H     bitmap size
 *   x, y     where the bitmap starts in the viewport, CSS px
 *   kx, ky   CSS px per bitmap px
 *
 * C.keepFit(canvas, redo) calls redo when a finished bitmap stops fitting its box.
 * C.onScale(fn) calls fn when the page moves to a screen with another scale.
 * C.fonts(list) resolves when the fonts a picture is drawn with are ready, or cannot be had.
 * C.turn(canvas, build) builds the pictures of a page one after another, the nearest to the screen first.
 */
(function () {
  'use strict';
  var C = (window.Cherry = window.Cherry || {});

  var counted = typeof WeakMap === 'function' ? new WeakMap() : null;

  C.fit = function (canvas) {
    var r = canvas.getBoundingClientRect(), s = getComputedStyle(canvas);
    var q = window.devicePixelRatio || 1, dpr = Math.min(2, q);
    // a hidden canvas has no box, and its style still reads "100%"
    var shown = r.width > 0 && r.height > 0;
    var w = shown ? parseFloat(s.width) || r.width : 0, h = shown ? parseFloat(s.height) || r.height : 0;
    // the browser's own rounding; the extra 0.004 absorbs float noise on exact halves
    function px(v) { return Math.floor(v * q + 0.504); }
    // while a transform scales the box its edges say nothing about the pixels it rests on
    var rest = Math.abs(r.width - w) < 0.5 && Math.abs(r.height - h) < 0.5;
    var left = rest ? r.left : 0, top = rest ? r.top : 0;
    var pw = Math.max(1, px(left + w) - px(left)), ph = Math.max(1, px(top + h) - px(top));
    // the browser's own count for this very box, when keepFit has one: it ignores transforms.
    // The device mode of the dev tools counts in pixels of the real screen, so a count that is
    // more than a pixel away belongs to another scale
    var c = counted && counted.get(canvas);
    if (c && c.q === q && Math.abs(c.w - w) < 0.01 && Math.abs(c.h - h) < 0.01 && Math.abs(c.pw - pw) < 2 && Math.abs(c.ph - ph) < 2) { pw = c.pw; ph = c.ph; }
    var W = Math.max(1, Math.round(pw * dpr / q)), H = Math.max(1, Math.round(ph * dpr / q));
    return { w: w, h: h, dpr: dpr, W: W, H: H, x: px(r.left) / q, y: px(r.top) / q, kx: pw / q / W, ky: ph / q / H };
  };

  // A block above can grow by a fraction of a pixel after a canvas was measured (a font arrives,
  // a heading gets split into words). The canvas keeps its size, so an ordinary observer stays
  // silent, yet it now covers one row of pixels more or less. This observer counts pixels.
  C.keepFit = function (canvas, redo) {
    var t = 0;
    function check() {
      var f = C.fit(canvas), dw = Math.abs(f.W - canvas.width), dh = Math.abs(f.H - canvas.height);
      if (f.w < 2 || f.h < 2 || !(dw || dh)) return;
      // the pinned hero and the footer slide with the scroll: there a pixel counts only at rest
      if (dw < 2 && dh < 2 && C.Flow && !C.Flow.rest(canvas)) return;
      redo(f);
    }
    function later() { clearTimeout(t); t = setTimeout(check, 240); }   // after the engines' own resize handlers
    var ro = new ResizeObserver(function (es) {
      var d = es[0].devicePixelContentBoxSize, s;
      d = d && (d[0] || d);
      if (d && counted && d.inlineSize > 0 && d.blockSize > 0) {
        s = getComputedStyle(canvas);
        counted.set(canvas, { q: window.devicePixelRatio || 1, w: parseFloat(s.width), h: parseFloat(s.height), pw: d.inlineSize, ph: d.blockSize });
      }
      later();
    });
    // Safari has no pixel box: there the ordinary observers do the work alone
    try { ro.observe(canvas, { box: 'device-pixel-content-box' }); } catch (e) {}
    C.onScale(later);
  };

  // the CSS size stays the same on another screen, so no resize observer reports it
  var onScale = [];
  C.onScale = function (fn) { onScale.push(fn); };

  // A font server that is slow or blocked must never keep a picture from being drawn:
  // a font that fails counts as ready, and nothing waits longer than 1.5 s.
  C.fonts = function (list) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var all = Promise.all([].concat(list).map(function (f) { return document.fonts.load(f).catch(function () {}); }));
    return Promise.race([all, new Promise(function (res) { setTimeout(res, 1500); })]);
  };

  // On a first visit the pictures are built one per frame, so the one in view does not wait for those below
  // it and the page answers in between. A slow phone freezes 10-25% less this way than with all in one go.
  // In one go is still right under the home loader, before the intro moves, and in a change of page, which
  // stays smooth that way.
  var line = [], moving = false, inside = null;
  C.turn = function (el, build) {
    if (inside === null) {
      var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      inside = !!nav && nav.type === 'navigate' && !!document.referrer && document.referrer.indexOf(location.origin + '/') === 0;
    }
    if (inside || document.documentElement.classList.contains('has-loader')) { build(); return; }
    line.push([el, build]);
    if (!moving) { moving = true; next(); }
  };
  function away(el) {
    if (el.closest('footer')) return 1e6;   // it lies under the page, so its box is on screen from the start
    var r = el.getBoundingClientRect();
    return Math.max(0, r.top - window.innerHeight, -r.bottom);
  }
  function next() {
    // a tab in the background draws no frames
    if (document.hidden) setTimeout(step, 0); else requestAnimationFrame(function () { setTimeout(step, 0); });
  }
  function step() {
    line.sort(function (a, b) { return away(a[0]) - away(b[0]); });
    var job = line.shift();
    if (line.length) next(); else moving = false;
    job[1]();
  }

  (function arm() {
    var m = window.matchMedia ? matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)') : null;
    if (m && m.addEventListener) m.addEventListener('change', function () { arm(); onScale.forEach(function (fn) { fn(); }); }, { once: true });
  })();
})();
