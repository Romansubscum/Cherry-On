/*
 * CherryLoader: the home page intro.
 *
 * The loader draws no cherry of its own. The hero GlyphCherry renders into the
 * loader's full-screen canvas ("staged") with its assembly intro: every glyph of
 * the real hero cherry bursts from the centre, orbits, and lands on its own slot.
 * The cherry assembles on its own hero spot; when the page is ready the sheet
 * lifts away around it and GlyphCherry switches back to its own canvas on the
 * same frame, so the last loader frame *is* the hero cherry.
 * A third of the glyphs keep circling and land over the next ~15 seconds.
 *
 * Shown on a fresh visit or a reload; skipped when arriving from another page of
 * the site and for reduced motion (decided by the inline script in <head>).
 * Any click, key or wheel fast-forwards it.
 */
(function () {
  'use strict';
  var C = window.Cherry || (window.Cherry = {});
  var root = document.documentElement;
  var el = document.querySelector('[data-loader]');
  var revealFns = [];
  var api = {
    active: false,
    onReveal: function (fn) { if (api.active) revealFns.push(fn); else fn(); },
    attach: function () {}
  };
  C.Loader = api;

  if (!el || !root.classList.contains('has-loader') || !C.GlyphCherry) {
    root.classList.remove('has-loader');
    if (el) el.parentNode.removeChild(el);
    return;
  }
  api.active = true;
  root.classList.add('loader-lock');

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function easeInOut(x) { x = clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

  var canvas = el.querySelector('[data-loader-canvas]');
  var countEl = el.querySelector('[data-loader-count]');
  var ctx = canvas.getContext('2d');
  var dpr = 1, vw = 0, vh = 0;

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);

  // the canvas's own box, not innerWidth: with a classic scrollbar the two differ, and a
  // bitmap wider than its box would squeeze the cherry sideways until the handoff
  function size() {
    var r = canvas.getBoundingClientRect();
    vw = r.width || window.innerWidth; vh = r.height || window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
  }
  size();
  window.addEventListener('resize', size);

  // rolling counter: three reels, the hundreds and tens stay blank until needed
  var reels = [];
  [[' ', '1'], [' ', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']].forEach(function (chars) {
    var col = document.createElement('span'); col.className = 'loader__col';
    var reel = document.createElement('span'); reel.className = 'loader__reel';
    chars.forEach(function (ch) { var d = document.createElement('span'); d.textContent = ch; reel.appendChild(d); });
    col.appendChild(reel); countEl.appendChild(col); reels.push({ reel: reel, idx: -1 });
  });
  var shown = -1;
  function setCount(v) {
    if (v === shown) return; shown = v;
    var idx = [v >= 100 ? 1 : 0, v >= 10 ? 1 + Math.floor(v / 10) % 10 : 0, v % 10];
    for (var i = 0; i < 3; i++) if (reels[i].idx !== idx[i]) { reels[i].idx = idx[i]; reels[i].reel.style.transform = 'translate3d(0,' + (-idx[i]) + 'em,0)'; }
  }
  setCount(0);

  /* ---------- hero ---------- */
  var hero = null;
  api.attach = function (h) { hero = h; if (hero.stage) hero.stage(canvas); };

  /* ---------- timeline ---------- */
  var T = 0, last = 0, loaded = document.readyState === 'complete';
  var HAND = -1, revealed = false, handed = false, done = false;
  var READY_AT = 2.6, MAX_WAIT = 8;
  window.addEventListener('load', function () { loaded = true; });
  function skip() { if (hero && hero.speed && HAND < 0) hero.speed(3); }
  var SKIP_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  SKIP_EVENTS.forEach(function (ev) { window.addEventListener(ev, skip, { passive: true }); });

  function frame(now) {
    if (done) return;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now; T += dt;

    var hv = hero && hero.view ? hero.view() : null;
    var at = hv && hv.ready ? hv.at : -1;

    // until the hero has its font and starts drawing: a tiny seed at the centre
    if (at < 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = ss(0, 0.15, T); ctx.fillStyle = '#e3243f';
      // the seed sits where the cherry will stand, so nothing has to travel later
      var hx = hv && hv.x > 0 ? hv.x : vw / 2, hy = hv && hv.y > 0 ? hv.y : vh / 2;
      var d = 3.2 * dpr, s2 = 1.6 * dpr, cx = hx * dpr, cy = hy * dpr;
      for (var bi = 0; bi < 6; bi++) ctx.fillRect(cx + ((bi & 1) ? d / 2 : -d / 2) - s2 / 2, cy + ((bi >> 1) - 1) * d - s2 / 2, s2, s2);
      ctx.globalAlpha = 1;
    }

    // counter follows the assembly; holds at 96 while the page is still loading
    var p = clamp(Math.max(at, 0) / READY_AT, 0, 1);
    var pct = Math.round(100 * (easeInOut(p) * 0.55 + p * 0.45));
    if (!loaded && T < MAX_WAIT) pct = Math.min(pct, 96);
    setCount(pct);

    if (HAND < 0 && ((at >= READY_AT + 0.05 && loaded) || T >= MAX_WAIT)) {
      HAND = T;
      el.classList.add('is-lifting');
    }
    var hT = HAND < 0 ? -1 : T - HAND;

    // the cherry assembles exactly on its hero spot: the sheet lifts away around it and
    // nothing moves, so the last loader frame and the first hero frame are the same picture
    if (hero && hv) hero.place(hv.x, hv.y);
    if (hT >= 0.3 && !revealed) { revealed = true; api.active = false; revealFns.forEach(function (f) { f(); }); revealFns = []; }
    if (hT >= 1.0 && !handed) { handed = true; if (hero) hero.unstage(); }
    if (hT >= 1.12) return finish();
    requestAnimationFrame(frame);
  }

  function finish() {
    if (done) return;
    done = true; api.active = false;
    if (hero && !handed) hero.unstage();
    revealFns.forEach(function (f) { f(); }); revealFns = [];
    SKIP_EVENTS.forEach(function (ev) { window.removeEventListener(ev, skip); });
    window.removeEventListener('resize', size);
    root.classList.remove('has-loader', 'loader-lock');
    if (el.parentNode) el.parentNode.removeChild(el);
    if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
  }

  requestAnimationFrame(frame);
})();
