/*
 * GlyphPass: the access pass that fills in while the request form is typed (access page).
 *
 * The cherry on the pass starts as loose digits circling an empty slot. Every completed
 * field lands another share of them, a finished form completes the fruit, and sending it
 * stamps the pass. The fields, the status and the machine-readable line mirror the form.
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C && C.GlyphKit;
  if (!K) return;
  var TAU = Math.PI * 2;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

  /* ---------- the cherry on the pass ---------- */
  function Art(canvas) {
    var pts = null, N = 0, B, R, RK, goal = 0, now = 0, flash = -9, size = 1, cx = 0, cy = 0;
    var k = K.Engine(canvas, {
      eventTarget: canvas.closest('.pass') || canvas, drag: false, intro: false,
      hover: { r: 70, push: 24 }, burst: 0.6,
      build: function (k) {
        var A = k.font(k.cssW < 260 ? 6.2 : 7.4), r = C.rng(61), cw = A.adv * 1.06, rh = A.ch * 0.8;
        size = Math.min(k.W * 0.8, k.H * 0.8); cx = k.W / 2; cy = k.H / 2;
        pts = C.cherryPoints(0.42 * size / cw * size / rh, rh / cw); N = pts.length / 4;
        B = new Float32Array(N); R = new Float32Array(N * 3); RK = new Float32Array(N);
        for (var i = 0; i < R.length; i++) R[i] = r();
        // the fruit fills from the bottom up, like a level
        for (i = 0; i < N; i++) RK[i] = clamp((1 - pts[i * 4 + 1]) * 0.86 + R[i * 3] * 0.14, 0, 0.995);
      },
      step: function (k) { now += (goal - now) * Math.min(1, k.dt * 3.4); },
      draw: function (k) {
        if (k.reduced) now = goal;
        var t = k.reduced ? 0 : k.t, D = k.dpr, ca = Math.cos(-0.2), sa = Math.sin(-0.2), pop = Math.exp(-3 * Math.max(0, k.t - flash));
        for (var i = 0; i < N; i++) {
          var o = i * 4, r0 = R[i * 3], r1 = R[i * 3 + 1], r2 = R[i * 3 + 2], on = RK[i] < now * 1.001 ? 1 : 0;
          B[i] += (on - B[i]) * (k.reduced ? 1 : Math.min(1, k.dt * (2.2 + r1 * 3)));
          var b = ss(0, 1, B[i]), x = cx + (pts[o] - 0.5) * size, y = cy + (pts[o + 1] - 0.5) * size, v = pts[o + 3], a = 1, ramp = pts[o + 2] ? K.NEUTRAL : K.CHERRY;
          var g = 1 + ((r0 * 97 + t * (0.2 + r2)) | 0) % 10;
          if (b < 0.999) {
            var lane = 0.86 + r1 * 0.3, an = r0 * TAU + t * (0.28 + r2 * 0.14), cs = Math.cos(an), sn = Math.sin(an);
            var ex = cs * size * 0.52 * lane, ey = sn * size * 0.2 * lane + (r2 - 0.5) * 8 * D, near = 0.5 + 0.5 * sn;
            x += (cx + ex * ca - ey * sa - x) * (1 - b); y += (cy + ex * sa + ey * ca - y) * (1 - b);
            v += (0.2 + 0.42 * near - v) * (1 - b); a = b + (1 - b) * (r2 < 0.6 ? 0.25 + 0.6 * near : 0); if (b < 0.5) ramp = K.CHERRY;
            g = 1 + ((r0 * 97 + t * (1.4 + r2)) | 0) % 10;
          }
          if (a < 0.02) continue;
          var fx = k.place(x, y, a, 0, r0, r1, r2);
          k.glyph(fx.scr ? k.scrambled(i, 5) : g, ramp, v + fx.v + pop * 0.7 * b, fx.x, fx.y, 1, fx.a);
        }
      }
    });
    return { set: function (p) { goal = p; if (k.reduced) k.redraw(); }, flash: function () { flash = k.t; } };
  }

  /* ---------- text that changes by a short scramble ---------- */
  function write(el, str) {
    if (el.__v === str) return;
    el.__v = str; clearInterval(el.__t);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = str; return; }
    var n = 0, set = '0123456789ABCDEF#%$';
    el.__t = setInterval(function () {
      n += 2;
      el.textContent = str.split('').map(function (c, i) { return i < n - 3 || c === ' ' || c === '<' ? c : i < n ? set[(Math.random() * set.length) | 0] : ''; }).join('');
      if (n - 3 >= str.length) { clearInterval(el.__t); el.textContent = str; }
    }, 24);
  }

  function GlyphPass(pass, form) {
    var art = Art(pass.querySelector('[data-pass-art]')), out = {}, sent = false;
    ['entity', 'size', 'chain', 'contact', 'wallet', 'status', 'code', 'count'].forEach(function (n) { out[n] = pass.querySelector('[data-pass="' + n + '"]'); });
    var BLANK = '· · · · · ·';
    function val(n) { var f = form.elements[n]; return f ? String(f.value || '').trim() : ''; }
    var okMail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, okAddr = /^0x[0-9a-fA-F]{40}$/;
    function short(a) { return okAddr.test(a) ? a.slice(0, 6) + '…' + a.slice(-4) : a ? a.slice(0, 13) : BLANK; }
    function sync() {
      if (sent) return;
      var mail = val('email'), addr = val('wallet'), dom = mail.split('@')[1] || '';
      write(out.entity, val('entity') || BLANK); write(out.size, val('size') || BLANK); write(out.chain, val('chain') || BLANK);
      write(out.contact, dom || (mail ? mail.slice(0, 18) : BLANK)); write(out.wallet, short(addr));
      var done = [val('entity'), val('size'), val('chain'), okMail.test(mail), okAddr.test(addr)].filter(Boolean).length;
      art.set(done / 5);
      write(out.count, done + ' of 5'); write(out.status, done === 5 ? 'Ready to send' : 'Draft');
      pass.classList.toggle('is-ready', done === 5);
      code(dom, addr);
    }
    // two machine-readable lines, as on a passport
    function code(dom, addr) {
      function pad(s, n) { return (s.toUpperCase().replace(/[^A-Z0-9]+/g, '<') + new Array(n + 1).join('<')).slice(0, n); }
      var a = 'P<CHERRY<<' + pad((val('entity') || '') + '<<' + dom, 26), b = pad(okAddr.test(addr) ? addr.slice(2, 14) : '', 13) + pad(val('chain'), 10) + pad(val('size'), 13);
      out.code.textContent = a + '\n' + b;
    }
    form.addEventListener('input', sync); form.addEventListener('change', sync);
    sync();

    // the card leans towards the pointer; depth from perspective only
    var fine = matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (fine) {
      var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, host = pass.parentNode;
      window.addEventListener('pointermove', function (e) {
        var r = host.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
        tx = clamp((e.clientX - r.left - r.width / 2) / (innerWidth * 0.6), -1, 1); ty = clamp((e.clientY - r.top - r.height / 2) / (innerHeight * 0.7), -1, 1);
        if (!raf) raf = requestAnimationFrame(tilt);
      }, { passive: true });
      var tilt = function () {
        raf = 0; cx += (tx - cx) * 0.09; cy += (ty - cy) * 0.09;
        pass.style.transform = 'rotateX(' + (-cy * 9).toFixed(2) + 'deg) rotateY(' + (cx * 12).toFixed(2) + 'deg)';
        pass.style.setProperty('--sx', (50 + cx * 55).toFixed(1) + '%'); pass.style.setProperty('--sy', (40 + cy * 50).toFixed(1) + '%');
        if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.004) raf = requestAnimationFrame(tilt);
      };
    }
    return {
      send: function () { sent = true; art.set(1); art.flash(); write(out.status, 'In review'); pass.classList.add('is-sent'); },
      edit: function () { sent = false; pass.classList.remove('is-sent'); sync(); }
    };
  }
  C.GlyphPass = GlyphPass;
})();
