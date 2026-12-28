/*
 * Flow: one movement for every hand-over on the site, taken from the intro loader's sheet.
 *
 *   - the hero stays pinned and the next section slides over it; the rising edge sweeps
 *     the hero's digits up in front of itself (sweep(), called by the glyph engines)
 *   - on the home page the performance section covers the pinned approach the same way
 *   - the footer lies under the last section and the scroll uncovers it
 *
 * At scroll 0 nothing is transformed, so the loader still hands over to an untouched hero.
 * Fully covered parts stop drawing (cover()). Switched off for reduced motion.
 * Load right after data.js: the canvases below ask it for their cover state.
 */
(function () {
  'use strict';
  var C = window.Cherry;
  var root = document.documentElement;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var main = document.querySelector('main'), foot = document.querySelector('.foot');
  var hero = main && main.querySelector(':scope > .hero, :scope > .phero');
  var hosts = [], vh = window.innerHeight, footHost = null, heroHost = null;

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

  var F = C.Flow = { on: !reduced && !!main, cover: cover, rest: rest, edge: edge, sweep: sweep };

  // false while the scroll holds the part with el away from its own place on the page
  function rest(el) {
    for (var i = 0; i < hosts.length; i++) {
      var h = hosts[i];
      if (h.el.contains(el)) return h.off || (h.foot ? h.p > 0.995 : h.p <= 0);
    }
    return true;
  }

  // fn(true) while the part that holds el is completely covered, fn(false) when it shows again
  function cover(el, fn) {
    for (var i = 0; i < hosts.length; i++) if (hosts[i].el.contains(el)) { hosts[i].fns.push(fn); if (hosts[i].covered) fn(true); return; }
  }
  if (!F.on) { F.edge = function () { return null; }; return; }

  function layer(cls, parent) {
    var e = document.createElement('i');
    e.className = cls; e.setAttribute('aria-hidden', 'true');
    parent.appendChild(e);
    return e;
  }
  function host(el, sheet, body) {
    var h = { el: el, sheet: sheet, body: body, veil: layer('flow-veil', body), line: layer('flow-edge', sheet), top: 0, from: 1, p: -1, covered: false, fns: [] };
    hosts.push(h);
    return h;
  }

  root.classList.add('has-flow');
  if (hero && hero.nextElementSibling) {
    heroHost = host(hero, hero.nextElementSibling, hero);
    hero.classList.add('flow-pin');
  }
  var approach = document.querySelector('[data-approach]');
  var pinMq = matchMedia('(min-width: 901px)');
  if (approach && approach.nextElementSibling) {
    var ah = host(approach, approach.nextElementSibling, approach.querySelector('.approach__grid') || approach);
    ah.only = pinMq;
  }
  if (foot) {
    footHost = { el: foot, foot: true, veil: layer('flow-veil', foot), line: layer('flow-edge flow-edge--foot', main), p: -1, covered: false, fns: [] };
    hosts.push(footHost);
  }

  function measure() {
    vh = window.innerHeight;
    if (hero) hero.style.setProperty('--hero-h', hero.offsetHeight + 'px');
    var under = !!foot && pinMq.matches && foot.offsetHeight <= vh - 40;
    root.classList.toggle('foot-under', under);
    var y = window.scrollY;
    hosts.forEach(function (h) {
      if (h.foot) { h.off = !under; h.top = main.getBoundingClientRect().bottom + y; h.from = foot.offsetHeight || 1; }
      else {
        h.off = !!h.only && !h.only.matches;
        h.top = h.sheet.getBoundingClientRect().top + y;
        h.from = Math.min(vh, h.top) || 1;
      }
      h.p = -1;
    });
    update();
  }

  function setCover(h, c) {
    if (c === h.covered) return;
    h.covered = c;
    h.fns.forEach(function (fn) { fn(c); });
  }

  function update() {
    var y = window.scrollY;
    for (var i = 0; i < hosts.length; i++) {
      var h = hosts[i], e = h.top - y, p;
      if (h.foot) {
        // main lifts off the footer: p runs 0 -> 1 as it is uncovered
        p = h.off ? 1 : clamp((vh - e) / h.from, 0, 1);
        if (p !== h.p) {
          h.p = p;
          h.veil.style.opacity = ((1 - p) * 0.72).toFixed(3);
          h.line.style.opacity = h.off ? 0 : (ss(0, 0.06, p) * (1 - ss(0.86, 1, p))).toFixed(3);
        }
        setCover(h, !h.off && e >= vh);
        continue;
      }
      p = h.off ? 0 : clamp(1 - e / h.from, 0, 1);
      if (p !== h.p) {
        h.p = p;
        h.body.style.translate = p ? '0 ' + (-p * 7).toFixed(3) + 'vh' : '';
        h.body.style.scale = p ? (1 - p * 0.045).toFixed(4) : '';
        h.veil.style.opacity = (p * 0.66).toFixed(3);
        h.line.style.opacity = (ss(0, 0.05, p) * (1 - ss(0.9, 1, p))).toFixed(3);
      }
      setCover(h, !h.off && e <= 0);
    }
  }

  /* ---------- the sweep ---------- */
  var SW = { y: 0, k: 0 };
  // where the rising edge is inside a hero canvas, in its device px; null while the page rests at the top
  function edge(canvas, dpr) {
    if (!heroHost || !heroHost.el.contains(canvas)) return null;
    var y = window.scrollY;
    if (y < 1) return null;
    var r = canvas.getBoundingClientRect();
    if (!r.height) return null;
    SW.y = (heroHost.top - y - r.top) * dpr * (canvas.offsetHeight / r.height);
    SW.k = clamp(y / 140, 0, 1);
    return SW.y > canvas.offsetHeight * dpr + 200 * dpr ? null : SW;
  }
  // Glyphs near the edge are lifted off their slots and ride in front of it as loose digits;
  // most sink under it soon, a few travel along. Depends on the edge position only, so it
  // runs backwards when the page scrolls back up.
  function sweep(FX, sw, r0, r1, r2, t, dpr) {
    var rider = r2 * 7.3 % 1 < 0.34;
    var A = (rider ? 150 : 74) * dpr * (0.35 + r0 * 0.9), D = (rider ? 330 : 60) * dpr * (0.4 + r1 * 0.9);
    var d = FX.y - (sw.y - A);
    if (d <= 0) return;
    var u = d / (A + D);
    if (u >= 1) { if (sw.k > 0.5) FX.skip = true; return; }
    var w = ss(0, 0.42, u) * sw.k;
    if (w < 0.004) return;
    var arc = Math.sin(Math.PI * Math.pow(u, 0.8));
    var h = (rider ? 14 + 150 * r1 * r1 + 34 * r0 : 10 + 26 * r0) * arc * dpr;
    var drift = (r1 * 5.1 % 1 - 0.5) * (rider ? 190 : 46) * u * dpr;
    FX.x += (drift + Math.sin(t * (1.6 + r0 * 2.2) + r1 * 6.28) * 7 * arc * dpr) * w;
    FX.y += (sw.y - h - FX.y) * w;
    FX.v += 0.42 * w * (rider ? 1 : 0.5);
    FX.a *= 1 - ss(0.72, 1, u) * sw.k;
    if (w > 0.12) FX.scr = 3;
  }

  /* ---------- wiring ---------- */
  var queued = false;
  window.addEventListener('scroll', function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; update(); });
  }, { passive: true });
  window.addEventListener('resize', measure);
  new ResizeObserver(measure).observe(main);
  if (foot) new ResizeObserver(measure).observe(foot);
  window.addEventListener('load', measure);
  measure();

  // pinned parts count as "in view" for the browser even when covered, so bring them back
  // for the keyboard and for links that point at the top of the page
  document.addEventListener('focusin', function (e) {
    for (var i = 0; i < hosts.length; i++) {
      var h = hosts[i];
      if (h.off || !h.el.contains(e.target)) continue;
      if (h.foot) { if (h.p < 0.98) window.scrollTo(0, root.scrollHeight); }
      else if (h.p > 0.35) window.scrollTo(0, Math.max(0, h.top - vh));
      return;
    }
  });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="#top"], a[href="#main"]');
    if (!a || e.defaultPrevented) return;
    if (a.getAttribute('href') === '#top') { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });
})();
