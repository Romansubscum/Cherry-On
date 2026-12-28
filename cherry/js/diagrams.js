/*
 * Canvas diagrams for the inner pages. Same visual language as the home page:
 * hairline geometry, mono numbers, one accent (cherry), data that moves.
 *
 *   C.Stage        - shared canvas loop (DPR, resize, runs only while visible)
 *   C.VolSurface   - methodology hero: implied-volatility surface drawn as a wire mesh
 *   C.PhaseCone    - phase 01: realized volatility -> projected price bounds
 *   C.PhaseBracket - phase 02: concentrated liquidity re-bracketing
 *   C.PhaseDelta   - phase 03: delta-neutral micro-hedging
 *   C.SeriesChart  - track record + research note charts (windows, hover readout)
 *   C.LiquidityField - strategies hero: pool liquidity over time with the vault range
 *   C.EventTape    - track record hero: live feed of vault events (chain, block, tx)
 *
 * All series are SIMULATED placeholders (seeded, so they look the same on every
 * load). Swap the generators for indexer data when the vaults are live.
 */
(function () {
  'use strict';
  var C = window.Cherry;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  var CHERRY = '#e3243f', SOFT = '#ff8c9c';
  function ink(a) { return 'rgba(242,240,241,' + a + ')'; }
  function red(a) { return 'rgba(227,36,63,' + a + ')'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }

  /* ---------------- shared canvas loop ---------------- */
  function Stage(canvas, opts) {
    var ctx = canvas.getContext('2d'), dpr = 1, W = 0, H = 0;
    var visible = false, running = false, raf = 0, prev = 0;
    function paint(now, dt) {
      if (W < 2 || H < 2) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      opts.draw(ctx, W, H, now / 1000, dt);
    }
    function size() {
      var f = C.fit(canvas);
      dpr = f.dpr; W = f.w; H = f.h;
      canvas.width = f.W; canvas.height = f.H;
      if (opts.resize) opts.resize(W, H);
      paint(performance.now(), 0);
    }
    function frame(now) {
      raf = 0;
      if (!running) return;
      var dt = Math.min(0.05, prev ? (now - prev) / 1000 : 0.016);
      prev = now;
      if (opts.step) opts.step(dt, now / 1000);
      paint(now, dt);
      raf = requestAnimationFrame(frame);
    }
    function sync() {
      var should = visible && !document.hidden && !reduced;
      if (should && !running) { running = true; prev = 0; raf = requestAnimationFrame(frame); }
      else if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (visible && opts.onShow) opts.onShow();
      sync();
    }, { rootMargin: '80px 0px' }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
    var rt = 0;
    new ResizeObserver(function () { clearTimeout(rt); rt = setTimeout(size, 60); }).observe(canvas);
    C.keepFit(canvas, size);
    var fontsP = document.fonts && document.fonts.load ? document.fonts.load('500 10px "Geist Mono"') : Promise.resolve();
    fontsP.then(size, size);
    return {
      redraw: function () { paint(performance.now(), 0); },
      get W() { return W; }, get H() { return H; }
    };
  }

  // pointer position relative to an element, null when outside
  function trackPointer(el, onChange) {
    var p = null;
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      p = { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
      if (onChange) onChange(p);
    });
    el.addEventListener('pointerleave', function () { p = null; if (onChange) onChange(p); });
    return function () { return p; };
  }

  function label(ctx, text, x, y, opt) {
    opt = opt || {};
    ctx.font = (opt.weight || 500) + ' ' + (opt.size || 10) + 'px ' + MONO;
    ctx.textAlign = opt.align || 'left';
    ctx.textBaseline = opt.base || 'alphabetic';
    if (opt.plate) {
      var w = ctx.measureText(text).width, h = (opt.size || 10) + 8;
      var bx = opt.align === 'right' ? x - w - 6 : opt.align === 'center' ? x - w / 2 - 6 : x - 6;
      ctx.fillStyle = opt.plate;
      ctx.fillRect(bx, y - h + 4, w + 12, h);
      if (opt.stroke) { ctx.strokeStyle = opt.stroke; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, y - h + 4.5, w + 11, h - 1); }
    }
    ctx.fillStyle = opt.color || ink(0.6);
    ctx.fillText(text, x, y);
  }

  /* =========================================================
     Methodology hero: implied-volatility surface
     x = strike / spot, depth = tenor, height = implied vol.
     Node values are printed as numbers: the surface is made of data.
     ========================================================= */
  function VolSurface(canvas, host) {
    var NX = 23, NY = 13;
    var yaw = -0.62, pitch = 0.5, tYaw = yaw, tPitch = pitch;
    var getP = trackPointer(host || canvas);
    var t0 = performance.now() / 1000;
    function iv(m, v, t) {
      var base = 0.44 + 0.15 * Math.exp(-v * 2.4) + 0.025 * Math.sin(t * 0.55 + v * 3.1);
      var smile = (0.36 - 0.18 * v) * m * m;
      var skew = -0.1 * m * (1 - 0.45 * v);
      var bx = 0.38 * Math.sin(t * 0.33), by = 0.5 + 0.32 * Math.cos(t * 0.27);
      var bump = 0.07 * Math.exp(-((m - bx) * (m - bx)) / 0.06 - ((v - by) * (v - by)) / 0.05);
      return base + smile + skew + bump;
    }
    var pts = [];
    var stage = Stage(canvas, {
      step: function (dt, t) {
        var p = getP();
        if (p) { tYaw = -0.62 + (p.x / p.w - 0.5) * 0.9; tPitch = 0.5 + (p.y / p.h - 0.5) * 0.36; }
        else { tYaw = -0.62 + Math.sin((t - t0) * 0.16) * 0.22; tPitch = 0.5; }
        yaw = lerp(yaw, tYaw, 1 - Math.exp(-dt * 3));
        pitch = lerp(pitch, tPitch, 1 - Math.exp(-dt * 3));
      },
      draw: function (ctx, W, H, t) {
        var narrow = W < 520;
        var cx = W * (narrow ? 0.52 : 0.56), cy = H * (narrow ? 0.58 : 0.55), S = Math.min(W * (narrow ? 0.3 : 0.31), H * (narrow ? 0.4 : 0.5));
        var cyaw = Math.cos(yaw), syaw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
        function proj(x, d, h) {
          var x1 = x * cyaw - d * syaw, d1 = x * syaw + d * cyaw;
          var y = -h * cp + d1 * sp, depth = d1 * cp + h * sp;
          var f = 3.4 / (3.4 + depth);
          return { x: cx + x1 * S * f, y: cy + y * S * f, z: depth };
        }
        pts.length = 0;
        var i, j, P = [];
        for (j = 0; j < NY; j++) {
          P.push([]);
          for (i = 0; i < NX; i++) {
            var m = (i / (NX - 1)) * 2 - 1, v = j / (NY - 1);
            var val = iv(m, v, t);
            var q = proj(m, v * 2 - 1, (val - 0.62) * 1.25);
            q.val = val; q.m = m; q.v = v;
            P[j].push(q);
            pts.push(q);
          }
        }
        // floor grid shadow
        ctx.lineWidth = 1;
        for (j = 0; j < NY; j += 3) {
          var a0 = proj(-1, (j / (NY - 1)) * 2 - 1, -0.62), a1 = proj(1, (j / (NY - 1)) * 2 - 1, -0.62);
          ctx.strokeStyle = ink(0.06); ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
        }
        // mesh: segments coloured by height, faded by depth
        function seg(a, b) {
          var hv = (a.val + b.val) / 2, k = clamp((hv - 0.42) / 0.5, 0, 1);
          var fade = clamp(0.95 - (a.z + b.z) * 0.22, 0.25, 1);
          ctx.strokeStyle = k > 0.55 ? red((0.35 + 0.6 * k) * fade) : ink((0.14 + 0.3 * (1 - k)) * fade);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        for (j = 0; j < NY; j++) for (i = 0; i < NX - 1; i++) seg(P[j][i], P[j][i + 1]);
        for (i = 0; i < NX; i++) for (j = 0; j < NY - 1; j++) seg(P[j][i], P[j + 1][i]);
        // node values
        ctx.font = '500 ' + (narrow ? 8 : 9) + 'px ' + MONO;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (j = 0; j < NY; j += 3) for (i = 1; i < NX; i += 4) {
          var n = P[j][i], hot = n.val > 0.78;
          ctx.fillStyle = hot ? red(0.95) : ink(clamp(0.7 - n.z * 0.25, 0.3, 0.8));
          ctx.fillText((n.val * 100).toFixed(1), n.x, n.y - 8);
        }
        // axis labels
        ctx.textAlign = 'left';
        var ax = proj(1.08, -1.05, -0.62), ad = proj(-1.15, 1.02, -0.62), ah = proj(-1, -1, 0.55);
        if (!narrow) {                                // axis names collide on a phone
          label(ctx, 'STRIKE / SPOT', ax.x - 40, ax.y + 18, { color: ink(0.42), size: 9 });
          label(ctx, 'TENOR 1D → 180D', ad.x - 30, ad.y - 6, { color: ink(0.42), size: 9 });
          label(ctx, 'IMPLIED VOL', ah.x - 34, ah.y - 10, { color: ink(0.42), size: 9 });
        }
        // hover: nearest node readout
        var p = getP();
        if (p) {
          var best = null, bd = 900;
          for (var k = 0; k < pts.length; k++) {
            var dx = pts[k].x - p.x, dy = pts[k].y - p.y, d2 = dx * dx + dy * dy;
            if (d2 < bd) { bd = d2; best = pts[k]; }
          }
          if (best) {
            ctx.fillStyle = SOFT; ctx.fillRect(best.x - 2.5, best.y - 2.5, 5, 5);
            ctx.strokeStyle = red(0.5); ctx.setLineDash([2, 3]);
            ctx.beginPath(); ctx.moveTo(best.x, best.y); ctx.lineTo(best.x, best.y + 34); ctx.stroke(); ctx.setLineDash([]);
            var tenor = Math.round(1 + best.v * 179);
            label(ctx, 'K ' + (1 + best.m * 0.4).toFixed(2) + '  ' + tenor + 'D  IV ' + (best.val * 100).toFixed(1) + '%',
              best.x, best.y + 50, { align: 'center', color: '#fff', plate: 'rgba(19,20,22,.9)', stroke: red(0.55) });
          }
        }
        // readout
        var atm = iv(0, 0.17, t);
        label(ctx, 'ATM 30D', W - 16, 26, { align: 'right', color: ink(0.5), size: 9 });
        label(ctx, (atm * 100).toFixed(1) + '%', W - 16, 44, { align: 'right', color: '#fff', size: 15 });
      }
    });
    return stage;
  }

  /* =========================================================
     Phase 01: volatility model. Tick telemetry -> realized sigma ->
     projected bounds over 1H / 4H / 1D horizons.
     ========================================================= */
  function PhaseCone(canvas, opts) {
    var r = C.rng(opts && opts.seed || 41);
    var N = 150, hist = [], rets = [], price = 3182.07, sig = 0.0035, regime = 0, ticks = 18240, acc = 0;
    for (var i = 0; i < N; i++) { tick(); }
    var scaleLo = 0, scaleHi = 0, sigHat = 0.0035;
    var getP = trackPointer(canvas);
    function tick() {
      regime += 0.02;
      sig = 0.0028 + 0.0016 * (0.5 + 0.5 * Math.sin(regime * 0.7)) + 0.0006 * Math.sin(regime * 2.3);
      var ret = sig * C.gauss(r);
      price *= Math.exp(ret);
      hist.push(price); rets.push(ret);
      if (hist.length > N) { hist.shift(); rets.shift(); }
      ticks += 1 + ((r() * 9) | 0);
    }
    function sigmaHat() {
      var s = 0, n = Math.min(48, rets.length);
      for (var k = rets.length - n; k < rets.length; k++) s += rets[k] * rets[k];
      return Math.sqrt(s / n);
    }
    var HZ = 70;
    return Stage(canvas, {
      step: function (dt) {
        acc += dt;
        while (acc > 0.11) { acc -= 0.11; tick(); }
        sigHat = lerp(sigHat, sigmaHat(), 1 - Math.exp(-dt * 4));
      },
      draw: function (ctx, W, H) {
        var padT = 64, padB = 54, padL = 18, padR = 56;
        var xNow = padL + (W - padL - padR) * 0.56;
        var plotH = H - padT - padB;
        var last = hist[hist.length - 1], sh = sigHat || sigmaHat();
        // scale covers history and the 2-sigma cone, eased to avoid jitter
        var lo = Math.min.apply(null, hist), hi = Math.max.apply(null, hist);
        lo = Math.min(lo, last * Math.exp(-2 * sh * Math.sqrt(HZ))); hi = Math.max(hi, last * Math.exp(2 * sh * Math.sqrt(HZ)));
        if (!scaleLo) { scaleLo = lo; scaleHi = hi; }
        scaleLo = lerp(scaleLo, lo, 0.08); scaleHi = lerp(scaleHi, hi, 0.08);
        function y(p) { return padT + (1 - (p - scaleLo) / (scaleHi - scaleLo || 1)) * plotH; }
        function xh(k) { return padL + (k / (N - 1)) * (xNow - padL); }
        function xf(k) { return xNow + (k / HZ) * (W - padR - xNow); }
        // gridlines + price ticks
        ctx.lineWidth = 1;
        for (var g = 0; g <= 4; g++) {
          var gy = padT + g / 4 * plotH, gp = scaleHi - g / 4 * (scaleHi - scaleLo);
          ctx.strokeStyle = ink(0.06); ctx.beginPath(); ctx.moveTo(padL, gy + 0.5); ctx.lineTo(W - padR, gy + 0.5); ctx.stroke();
          label(ctx, C.fmt(gp, 0), W - padR + 8, gy + 3, { color: ink(0.34), size: 9 });
        }
        // projected bounds
        function band(z, fill) {
          ctx.beginPath();
          for (var k = 0; k <= HZ; k++) ctx.lineTo(xf(k), y(last * Math.exp(z * sh * Math.sqrt(k))));
          for (k = HZ; k >= 0; k--) ctx.lineTo(xf(k), y(last * Math.exp(-z * sh * Math.sqrt(k))));
          ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
        }
        band(2, red(0.08)); band(1, red(0.17));
        [2, 1, -1, -2].forEach(function (z) {
          ctx.strokeStyle = Math.abs(z) === 1 ? red(0.75) : red(0.4);
          ctx.beginPath();
          for (var k = 0; k <= HZ; k++) ctx.lineTo(xf(k), y(last * Math.exp(z * sh * Math.sqrt(k))));
          ctx.stroke();
          label(ctx, (z > 0 ? '+' : '−') + Math.abs(z) + 'σ', W - padR + 8, y(last * Math.exp(z * sh * Math.sqrt(HZ))) + 3, { color: Math.abs(z) === 1 ? SOFT : red(0.7), size: 9 });
        });
        ctx.setLineDash([3, 4]); ctx.strokeStyle = ink(0.35);
        ctx.beginPath(); ctx.moveTo(xNow, y(last)); ctx.lineTo(W - padR, y(last)); ctx.stroke(); ctx.setLineDash([]);
        // horizons
        [[0.12, '1H'], [0.42, '4H'], [0.94, '1D']].forEach(function (hz) {
          var hx = xf(HZ * hz[0]);
          ctx.strokeStyle = ink(0.1); ctx.beginPath(); ctx.moveTo(hx + 0.5, padT); ctx.lineTo(hx + 0.5, padT + plotH); ctx.stroke();
          label(ctx, hz[1], hx, padT + plotH + 16, { align: 'center', color: ink(0.45), size: 9 });
        });
        // history
        ctx.strokeStyle = ink(0.85); ctx.lineWidth = 1.4; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (var k = 0; k < hist.length; k++) ctx.lineTo(xh(k), y(hist[k]));
        ctx.stroke(); ctx.lineWidth = 1;
        ctx.fillStyle = '#fff'; ctx.fillRect(xNow - 2.5, y(last) - 2.5, 5, 5);
        // now line
        ctx.strokeStyle = ink(0.28); ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(xNow + 0.5, padT - 10); ctx.lineTo(xNow + 0.5, H - padB + 30); ctx.stroke(); ctx.setLineDash([]);
        label(ctx, 'NOW', xNow + 6, padT - 2, { color: ink(0.55), size: 9 });
        // tick telemetry strip
        var sy = H - 18;
        for (k = 0; k < rets.length; k++) {
          var bh = clamp(Math.abs(rets[k]) / (sh * 3) * 16, 1, 16);
          ctx.fillStyle = Math.abs(rets[k]) > 2 * sh ? red(0.8) : ink(0.22);
          ctx.fillRect(xh(k) - 0.5, sy - bh, 1.4, bh);
        }
        label(ctx, 'TICK RETURNS', padL, H - 24 - 18, { color: ink(0.32), size: 8 });
        // readouts
        label(ctx, 'REALIZED σ', padL, 22, { color: ink(0.45), size: 9 });
        label(ctx, (sh * 100 * 151).toFixed(1) + '% ANN.', padL, 40, { color: '#fff', size: 13 });
        label(ctx, 'TICKS PARSED', padL + 150, 22, { color: ink(0.45), size: 9 });
        label(ctx, C.fmt(ticks, 0), padL + 150, 40, { color: '#fff', size: 13 });
        // hover: bounds at horizon
        var p = getP();
        if (p && p.x > xNow && p.x < W - padR) {
          var kk = (p.x - xNow) / (W - padR - xNow) * HZ;
          ctx.strokeStyle = ink(0.4);
          ctx.beginPath(); ctx.moveTo(p.x + 0.5, padT); ctx.lineTo(p.x + 0.5, padT + plotH); ctx.stroke();
          var up = last * Math.exp(sh * Math.sqrt(kk)), dn = last * Math.exp(-sh * Math.sqrt(kk));
          label(ctx, '±1σ  ' + C.fmt(dn, 0) + ' to ' + C.fmt(up, 0), clamp(p.x, 120, W - 120), padT - 14, { align: 'center', color: '#fff', plate: 'rgba(19,20,22,.92)', stroke: red(0.55) });
        }
      }
    });
  }

  /* =========================================================
     Phase 02: range management. Liquidity by price bucket; the
     position (cherry) re-brackets when price nears a threshold.
     ========================================================= */
  function PhaseBracket(canvas, opts) {
    var r = C.rng(opts && opts.seed || 77);
    var B = 60, price = 3182.07, drift = 0, acc = 0, count = 0;
    var center = price, span = price * 0.085;               // visible price axis
    var lo = price * 0.988, hi = price * 1.012, dLo = lo, dHi = hi;
    var ghost = null, ghostT = 0, log = [], cooldown = 0, inRange = 0, samples = 0;
    var rets = [];
    var getP = trackPointer(canvas);
    function tick() {
      if (r() < 0.03) drift = (r() - 0.5) * 0.0016;
      drift *= 0.985;
      var ret = drift + 0.0016 * C.gauss(r);
      price *= Math.exp(ret);
      rets.push(ret); if (rets.length > 60) rets.shift();
      samples++; if (price >= lo && price <= hi) inRange++;
      var w = hi - lo, trig = 0.16 * w;
      if (cooldown <= 0 && (price > hi - trig || price < lo + trig)) {
        var s = 0; rets.forEach(function (x) { s += x * x; });
        var sd = Math.sqrt(s / rets.length);
        var half = clamp(sd * 9, 0.008, 0.02) * price;
        ghost = { lo: dLo, hi: dHi }; ghostT = 1;
        lo = price - half; hi = price + half;
        count++; cooldown = 1.4;
        log.unshift({ text: 'RE-BRACKET  ' + C.fmt(lo, 1) + ' to ' + C.fmt(hi, 1), a: 1 });
        if (log.length > 3) log.pop();
      }
    }
    return Stage(canvas, {
      step: function (dt) {
        acc += dt; cooldown -= dt;
        while (acc > 0.09) { acc -= 0.09; tick(); }
        var k = 1 - Math.exp(-dt * 5);
        dLo = lerp(dLo, lo, k); dHi = lerp(dHi, hi, k);
        ghostT = Math.max(0, ghostT - dt * 0.8);
        center = lerp(center, price, 1 - Math.exp(-dt * 0.6));
        log.forEach(function (l, i) { if (i) l.a = Math.max(0.25, l.a - dt * 0.3); });
      },
      draw: function (ctx, W, H) {
        var padT = 74, padB = 42, padL = 18, padR = 18;
        var base = H - padB, plotH = base - padT;
        var pLo = center - span / 2, pHi = center + span / 2;
        function x(p) { return padL + (p - pLo) / (pHi - pLo) * (W - padL - padR); }
        var bw = (W - padL - padR) / B;
        // pool liquidity (grey) and our position (cherry)
        for (var b = 0; b < B; b++) {
          var p0 = pLo + (b + 0.5) / B * (pHi - pLo);
          var pool = 0.25 + 0.55 * Math.exp(-Math.pow((p0 - price) / (span * 0.22), 2)) + 0.08 * Math.sin(b * 1.7) * Math.sin(b * 0.6);
          var ph = clamp(pool, 0.08, 1) * plotH * 0.62;
          ctx.fillStyle = ink(0.1);
          ctx.fillRect(padL + b * bw + 1, base - ph, bw - 2, ph);
          if (p0 >= dLo && p0 <= dHi) {
            var mid = (dLo + dHi) / 2, rel = 1 - Math.abs(p0 - mid) / ((dHi - dLo) / 2 || 1);
            var oh = (0.55 + 0.3 * rel) * plotH;
            ctx.fillStyle = red(0.72);
            ctx.fillRect(padL + b * bw + 1, base - oh, bw - 2, oh - ph);
            ctx.fillStyle = red(0.35);
            ctx.fillRect(padL + b * bw + 1, base - ph, bw - 2, ph);
          }
        }
        // ghost of the previous range
        if (ghost && ghostT > 0) {
          ctx.strokeStyle = red(0.5 * ghostT); ctx.setLineDash([3, 3]);
          ctx.strokeRect(x(ghost.lo) + 0.5, padT + 0.5, x(ghost.hi) - x(ghost.lo), plotH);
          ctx.setLineDash([]);
        }
        // thresholds + bracket marks
        var w = dHi - dLo;
        [dLo + w * 0.16, dHi - w * 0.16].forEach(function (tp) {
          ctx.strokeStyle = red(0.5); ctx.setLineDash([2, 4]);
          ctx.beginPath(); ctx.moveTo(x(tp) + 0.5, padT + 10); ctx.lineTo(x(tp) + 0.5, base); ctx.stroke(); ctx.setLineDash([]);
        });
        ctx.strokeStyle = SOFT; ctx.lineWidth = 1.5;
        [[dLo, 1], [dHi, -1]].forEach(function (e) {
          var ex = x(e[0]);
          ctx.beginPath(); ctx.moveTo(ex + e[1] * 8, padT); ctx.lineTo(ex, padT); ctx.lineTo(ex, padT + 14); ctx.stroke();
        });
        ctx.lineWidth = 1;
        label(ctx, 'TRIGGER', x(dHi - w * 0.16) - 4, padT + 22, { align: 'right', color: red(0.75), size: 8 });
        // price marker
        var px = x(price);
        ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(px + 0.5, padT - 6); ctx.lineTo(px + 0.5, base); ctx.stroke();
        label(ctx, C.fmt(price, 2), px, padT - 12, { align: 'center', color: '#131416', plate: '#f2f0f1', size: 10 });
        // axis
        ctx.strokeStyle = ink(0.2); ctx.beginPath(); ctx.moveTo(padL, base + 0.5); ctx.lineTo(W - padR, base + 0.5); ctx.stroke();
        var step = span / 6;
        for (var t = Math.ceil(pLo / step) * step; t < pHi; t += step) {
          ctx.strokeStyle = ink(0.25); ctx.beginPath(); ctx.moveTo(x(t) + 0.5, base); ctx.lineTo(x(t) + 0.5, base + 5); ctx.stroke();
          label(ctx, C.fmt(t, 0), x(t), base + 18, { align: 'center', color: ink(0.38), size: 9 });
        }
        // readouts
        label(ctx, 'ACTIVE RANGE', padL, 22, { color: ink(0.45), size: 9 });
        label(ctx, C.fmt(lo, 1) + ' to ' + C.fmt(hi, 1), padL, 40, { color: '#fff', size: 13 });
        if (W > 480) {
          label(ctx, 'TIME IN RANGE', padL + 190, 22, { color: ink(0.45), size: 9 });
          label(ctx, (samples ? inRange / samples * 100 : 100).toFixed(1) + '%', padL + 190, 40, { color: '#fff', size: 13 });
        }
        label(ctx, 'RE-BRACKETS', W - padR, 22, { align: 'right', color: ink(0.45), size: 9 });
        label(ctx, String(count), W - padR, 40, { align: 'right', color: count ? SOFT : '#fff', size: 13 });
        log.forEach(function (l, i) {
          label(ctx, l.text, W - padR, padT + 10 + i * 14, { align: 'right', color: i ? ink(0.3 * l.a) : SOFT, size: 9 });
        });
        // hover: price at cursor
        var p = getP();
        if (p && p.y > padT && p.y < base) {
          var hp = pLo + (p.x - padL) / (W - padL - padR) * (pHi - pLo);
          var inside = hp >= lo && hp <= hi;
          ctx.strokeStyle = ink(0.35); ctx.setLineDash([2, 3]);
          ctx.beginPath(); ctx.moveTo(p.x + 0.5, padT); ctx.lineTo(p.x + 0.5, base); ctx.stroke(); ctx.setLineDash([]);
          label(ctx, C.fmt(hp, 1) + (inside ? '  IN RANGE' : '  OUT'), clamp(p.x, 80, W - 80), base - 10, { align: 'center', color: inside ? SOFT : ink(0.8), plate: 'rgba(19,20,22,.92)', stroke: inside ? red(0.55) : ink(0.2), size: 9 });
        }
      }
    });
  }

  /* =========================================================
     Phase 03: delta-neutral execution. The range's delta drifts with
     price; micro-hedges step in whenever net delta leaves tolerance.
     ========================================================= */
  function PhaseDelta(canvas, opts) {
    var r = C.rng(opts && opts.seed || 93);
    var N = 170, TOL = 0.06;
    var price = 3182.07, drift = 0, lo = price * 0.95, hi = price * 1.05, hedge = -0.5;
    var S = [], acc = 0, hedges = 0, marks = [];
    function lpDelta(p) { return clamp((Math.sqrt(hi) - Math.sqrt(p)) / (Math.sqrt(hi) - Math.sqrt(lo)), 0, 1); }
    function tick() {
      if (r() < 0.025) drift = (r() - 0.5) * 0.0024;
      drift *= 0.99;
      price *= Math.exp(drift + 0.0016 * C.gauss(r));
      if (price > hi * 1.005 || price < lo * 0.995) { lo = price * 0.95; hi = price * 1.05; }
      var d = lpDelta(price), ev = null;
      if (Math.abs(d + hedge) > TOL) { var nh = -d; ev = nh - hedge; hedge = nh; hedges++; }
      S.push({ d: d, h: hedge, ev: ev });
      if (S.length > N) S.shift();
      if (ev !== null) marks.push({ a: 1, text: 'HEDGE ' + (ev > 0 ? '+' : '−') + Math.abs(ev * 4).toFixed(2) + ' ETH' });
      if (marks.length > 1) marks.shift();
    }
    for (var i = 0; i < N; i++) tick();
    var getP = trackPointer(canvas);
    return Stage(canvas, {
      step: function (dt) {
        acc += dt;
        while (acc > 0.1) { acc -= 0.1; tick(); }
        marks.forEach(function (m) { m.a = Math.max(0, m.a - dt * 0.45); });
      },
      draw: function (ctx, W, H) {
        var padT = 70, padB = 30, padL = 18, padR = 66;
        var plotH = H - padT - padB;
        function y(v) { return padT + (1 - (v + 1.1) / 2.2) * plotH; }
        function x(k) { return padL + k / (N - 1) * (W - padL - padR); }
        // tolerance band + zero
        ctx.fillStyle = red(0.1);
        ctx.fillRect(padL, y(TOL), W - padL - padR, y(-TOL) - y(TOL));
        ctx.strokeStyle = ink(0.25); ctx.beginPath(); ctx.moveTo(padL, y(0) + 0.5); ctx.lineTo(W - padR, y(0) + 0.5); ctx.stroke();
        [1, 0.5, -0.5, -1].forEach(function (v) {
          ctx.strokeStyle = ink(0.06); ctx.beginPath(); ctx.moveTo(padL, y(v) + 0.5); ctx.lineTo(W - padR, y(v) + 0.5); ctx.stroke();
          label(ctx, (v > 0 ? '+' : '') + v.toFixed(1), W - padR + 8, y(v) + 3, { color: ink(0.32), size: 9 });
        });
        label(ctx, '0', W - padR + 8, y(0) + 3, { color: ink(0.5), size: 9 });
        // LP delta (area + line)
        ctx.beginPath(); ctx.moveTo(x(0), y(0));
        S.forEach(function (s, k) { ctx.lineTo(x(k), y(s.d)); });
        ctx.lineTo(x(S.length - 1), y(0)); ctx.closePath();
        ctx.fillStyle = ink(0.05); ctx.fill();
        ctx.strokeStyle = ink(0.85); ctx.lineWidth = 1.4;
        ctx.beginPath(); S.forEach(function (s, k) { ctx.lineTo(x(k), y(s.d)); }); ctx.stroke();
        // hedge (stepped)
        ctx.strokeStyle = CHERRY; ctx.lineWidth = 1.6;
        ctx.beginPath();
        S.forEach(function (s, k) { if (k) ctx.lineTo(x(k), y(S[k - 1].h)); ctx.lineTo(x(k), y(s.h)); });
        ctx.stroke(); ctx.lineWidth = 1;
        // net delta
        ctx.strokeStyle = SOFT; ctx.setLineDash([2, 2]);
        ctx.beginPath(); S.forEach(function (s, k) { ctx.lineTo(x(k), y(s.d + s.h)); }); ctx.stroke(); ctx.setLineDash([]);
        // hedge events
        S.forEach(function (s, k) {
          if (s.ev === null) return;
          ctx.fillStyle = CHERRY; ctx.fillRect(x(k) - 2, y(s.h) - 2, 4, 4);
        });
        var lastS = S[S.length - 1];
        // series labels
        label(ctx, 'RANGE Δ', W - padR + 8, clamp(y(lastS.d), padT + 8, H - padB) - 10, { color: ink(0.85), size: 9 });
        label(ctx, 'HEDGE', W - padR + 8, clamp(y(lastS.h), padT + 8, H - padB) + 16, { color: SOFT, size: 9 });
        marks.forEach(function (m) { if (m.a > 0) label(ctx, m.text, W - padR - 4, padT - 8, { align: 'right', color: 'rgba(255,140,156,' + m.a + ')', size: 9 }); });
        // readouts
        var net = lastS.d + lastS.h;
        label(ctx, 'NET Δ', padL, 22, { color: ink(0.45), size: 9 });
        label(ctx, (net >= 0 ? '+' : '−') + Math.abs(net).toFixed(3), padL, 40, { color: '#fff', size: 13 });
        label(ctx, 'TOLERANCE', padL + 110, 22, { color: ink(0.45), size: 9 });
        label(ctx, '±' + TOL.toFixed(2), padL + 110, 40, { color: '#fff', size: 13 });
        label(ctx, 'MICRO-HEDGES', padL + 220, 22, { color: ink(0.45), size: 9 });
        label(ctx, String(hedges), padL + 220, 40, { color: SOFT, size: 13 });
        // hover
        var p = getP();
        if (p && p.x > padL && p.x < W - padR) {
          var k = Math.round((p.x - padL) / (W - padL - padR) * (N - 1)), s = S[clamp(k, 0, S.length - 1)];
          ctx.strokeStyle = ink(0.35); ctx.beginPath(); ctx.moveTo(x(k) + 0.5, padT); ctx.lineTo(x(k) + 0.5, H - padB); ctx.stroke();
          label(ctx, 'RANGE ' + s.d.toFixed(2) + '  HEDGE ' + s.h.toFixed(2) + '  NET ' + (s.d + s.h).toFixed(3), clamp(x(k), 150, W - 150), H - 8, { align: 'center', color: '#fff', plate: 'rgba(19,20,22,.92)', stroke: red(0.5), size: 9 });
        }
      }
    });
  }

  /* =========================================================
     Series charts (track record, research note)
     Hourly samples from the start of the tracking window to now.
     Views: 1W, 1M, ALL (ALL spans the full six-month window, so the
     months still to come are drawn as an empty, hatched area).
     ========================================================= */
  var HOUR = 3600e3, DAY = 24 * HOUR;
  var TRACK_START = Date.UTC(2026, 8, 14);        // tracking window opened 14 Sep 2026 (placeholder)
  var TRACK_DAYS = 182;
  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  function fmtDay(ms) { var d = new Date(ms); return String(d.getUTCDate()).padStart(2, '0') + ' ' + MONTHS[d.getUTCMonth()]; }
  function fmtHour(ms) { var d = new Date(ms); return fmtDay(ms) + ' ' + String(d.getUTCHours()).padStart(2, '0') + ':00'; }

  var trackCache = null;
  function trackSeries() {
    if (trackCache) return trackCache;
    var r = C.rng(20260914), now = Date.now();
    var end = Math.max(TRACK_START + DAY, Math.min(now, TRACK_START + TRACK_DAYS * DAY));
    var n = Math.floor((end - TRACK_START) / HOUR), out = [];
    var p = 3050, drift = 0, ema = 0.0045, lo = p * 0.955, hi = p * 1.045, rebal = 0;
    // share price per strategy: fee accrual plus noise, pulled back in the volatile stretch
    var STRATS = [{ mu: 1.1, vol: 4.2, hit: 2.6, end: 1.0402 }, { mu: 1.2, vol: 5.4, hit: 3.4, end: 1.0451 }, { mu: 0.6, vol: 1.6, hit: 0.7, end: 1.0203 }];
    var cum = STRATS.map(function () { return 0; }), raw = [];
    for (var i = 0; i <= n; i++) {
      // a volatile stretch around day 19-20 (the 03 Oct drawdown in the table below)
      var storm = i > 452 && i < 500;
      if (r() < 0.01) drift = (r() - 0.5) * 0.0012;
      drift *= 0.995;
      var shock = C.gauss(r) * (storm ? 0.0105 : 0.0045) + (storm ? -0.0012 : 0);
      p *= Math.exp(drift + shock);
      ema += (Math.abs(shock) - ema) * 0.03;
      var w = hi - lo;
      if (p > hi - 0.12 * w || p < lo + 0.12 * w) {
        var half = clamp(ema * 9, 0.03, 0.075) * p;
        lo = p - half; hi = p + half; rebal = 1;
      } else rebal = 0;
      cum = cum.map(function (c, k) {
        var s = STRATS[k];
        return c + s.mu + C.gauss(r) * s.vol - (storm ? s.hit : 0);
      });
      raw.push(cum.slice());
      out.push({ t: TRACK_START + i * HOUR, p: p, lo: lo, hi: hi, rb: rebal });
    }
    // scale each strategy so the series ends at its current share price
    STRATS.forEach(function (s, k) {
      var last = raw[raw.length - 1][k] || 1;
      out.forEach(function (o, i2) { o['s' + k] = 1 + (s.end - 1) * raw[i2][k] / last; });
    });
    trackCache = out;
    return out;
  }
  C.trackStart = TRACK_START; C.trackDays = TRACK_DAYS; C.trackSeries = trackSeries;

  function niceTicks(lo, hi, n) {
    var span = hi - lo, step = Math.pow(10, Math.floor(Math.log10(span / n)));
    var err = span / n / step;
    step *= err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
    var out = [];
    for (var v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(v);
    return out;
  }

  function SeriesChart(canvas, opts) {
    var kind = opts.kind;                 // 'share' | 'note'
    var view = opts.view || 'ALL';
    var data = kind === 'note' ? noteSeries() : trackSeries();
    var reveal = reduced ? 1 : 0, shown = false;
    var getP = trackPointer(canvas, function () { if (reduced) stage.redraw(); });
    function domain() {
      var last = data[data.length - 1].t;
      if (kind === 'note') return [data[0].t, last];
      if (view === '1W') return [last - 7 * DAY, last];
      if (view === '1M') return [last - 30 * DAY, last];
      return [TRACK_START, TRACK_START + TRACK_DAYS * DAY];
    }
    function vals(d) {
      if (kind === 'note') return [d.rv, d.iv];
      return [d.s0, d.s1, d.s2];
    }
    var stage = Stage(canvas, {
      onShow: function () { shown = true; },
      step: function (dt) { if (shown && reveal < 1) reveal = Math.min(1, reveal + dt / 1.4); },
      draw: function (ctx, W, H) {
        var padT = 18, padB = 30, padL = 52, padR = 16;
        var plotW = W - padL - padR, plotH = H - padT - padB;
        var dom = domain(), t0 = dom[0], t1 = dom[1];
        var vis = data.filter(function (d) { return d.t >= t0 && d.t <= t1; });
        if (!vis.length) return;
        var lo = Infinity, hi = -Infinity;
        vis.forEach(function (d) { vals(d).forEach(function (v) { if (v < lo) lo = v; if (v > hi) hi = v; }); });
        var pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
        function x(t) { return padL + (t - t0) / (t1 - t0) * plotW; }
        function y(v) { return padT + (1 - (v - lo) / (hi - lo)) * plotH; }
        // y grid + labels
        niceTicks(lo, hi, 3).forEach(function (v) {
          ctx.strokeStyle = ink(0.06); ctx.beginPath(); ctx.moveTo(padL, y(v) + 0.5); ctx.lineTo(W - padR, y(v) + 0.5); ctx.stroke();
          var txt = kind === 'share' ? v.toFixed(3) : (v * 100).toFixed(0) + '%';
          label(ctx, txt, padL - 8, y(v) + 3, { align: 'right', color: ink(0.38), size: 9 });
        });
        // x ticks
        ctx.strokeStyle = ink(0.2); ctx.beginPath(); ctx.moveTo(padL, padT + plotH + 0.5); ctx.lineTo(W - padR, padT + plotH + 0.5); ctx.stroke();
        if (kind !== 'note' && view === 'ALL') {
          for (var m = 0; m < 6; m++) {
            var mt = TRACK_START + m * (TRACK_DAYS / 6) * DAY, mx = x(mt);
            ctx.strokeStyle = ink(0.08); ctx.beginPath(); ctx.moveTo(mx + 0.5, padT); ctx.lineTo(mx + 0.5, padT + plotH + 4); ctx.stroke();
            label(ctx, 'M' + String(m + 1).padStart(2, '0'), mx + 4, padT + plotH + 18, { color: ink(0.45), size: 9 });
          }
        } else {
          var stepDays = view === '1W' ? 1 : 7, first = Math.ceil(t0 / (stepDays * DAY)) * stepDays * DAY;
          if (kind === 'note') { stepDays = 7; first = Math.ceil(t0 / DAY) * DAY; }
          for (var tt = first; tt <= t1; tt += stepDays * DAY) {
            var tx = x(tt);
            ctx.strokeStyle = ink(0.06); ctx.beginPath(); ctx.moveTo(tx + 0.5, padT); ctx.lineTo(tx + 0.5, padT + plotH + 4); ctx.stroke();
            if (tx < W - padR - 30) label(ctx, fmtDay(tt), tx + 4, padT + plotH + 18, { color: ink(0.45), size: 9 });
          }
        }
        // the months still to come: hatched
        var lastT = data[data.length - 1].t;
        if (lastT < t1) {
          var fx = x(lastT);
          ctx.save();
          ctx.beginPath(); ctx.rect(fx, padT, W - padR - fx, plotH); ctx.clip();
          ctx.strokeStyle = ink(0.06);
          for (var hx = fx - plotH; hx < W; hx += 8) { ctx.beginPath(); ctx.moveTo(hx, padT + plotH); ctx.lineTo(hx + plotH, padT); ctx.stroke(); }
          ctx.restore();
          ctx.strokeStyle = ink(0.25); ctx.setLineDash([2, 3]);
          ctx.beginPath(); ctx.moveTo(fx + 0.5, padT); ctx.lineTo(fx + 0.5, padT + plotH); ctx.stroke(); ctx.setLineDash([]);
          label(ctx, 'DATA FILLS MONTHLY', (fx + W - padR) / 2, padT + plotH / 2 + 3, { align: 'center', color: ink(0.55), plate: 'rgba(23,24,27,.95)', stroke: ink(0.14), size: 9 });
        }
        // reveal clip
        var clipX = padL + (Math.min(x(lastT), W - padR) - padL) * (1 - Math.pow(1 - reveal, 3));
        ctx.save();
        ctx.beginPath(); ctx.rect(padL, 0, clipX - padL + 1, H); ctx.clip();
        var stride = Math.max(1, Math.floor(vis.length / (plotW * 1.5)));
        function line(get, color, width, dash) {
          ctx.strokeStyle = color; ctx.lineWidth = width || 1.3; ctx.setLineDash(dash || []);
          ctx.beginPath();
          for (var k = 0; k < vis.length; k += stride) ctx.lineTo(x(vis[k].t), y(get(vis[k])));
          ctx.lineTo(x(vis[vis.length - 1].t), y(get(vis[vis.length - 1])));
          ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
        }
        if (kind === 'note') {
          vis.forEach(function (d, k2) {
            if (k2 % 6) return;
            var bh = d.w * plotH * 0.9;
            ctx.fillStyle = red(0.18); ctx.fillRect(x(d.t) - 1, padT + plotH - bh, 2.4, bh);
          });
          line(function (d) { return d.iv; }, red(0.9), 1.4, [4, 3]);
          line(function (d) { return d.rv; }, ink(0.9), 1.4);
        } else {
          // 1.000 baseline, then one line per strategy
          if (lo < 1 && hi > 1) {
            ctx.strokeStyle = ink(0.22); ctx.setLineDash([2, 4]);
            ctx.beginPath(); ctx.moveTo(padL, y(1) + 0.5); ctx.lineTo(W - padR, y(1) + 0.5); ctx.stroke(); ctx.setLineDash([]);
          }
          line(function (d) { return d.s2; }, ink(0.4), 1.2);
          line(function (d) { return d.s1; }, ink(0.85), 1.3);
          line(function (d) { return d.s0; }, CHERRY, 1.6);
        }
        ctx.restore();
        // legend
        var lg = kind === 'note' ? [['REALIZED', ink(0.9)], ['IMPLIED', SOFT], ['RANGE WIDTH', red(0.6)]]
          : [['AAVE SIMPLE', CHERRY], ['LIGHTER SIMPLE', ink(0.85)], ['AAVE DNS', ink(0.4)]];
        ctx.font = '500 9px ' + MONO;
        var lwOf = function () { return lg.reduce(function (s, e) { return s + 14 + ctx.measureText(e[0]).width + 16; }, -16); };
        // a phone too narrow for the row: it starts further left, and the names shorten
        if (kind === 'note') { if (lwOf() > W - padR - padL - 8) lg[2][0] = 'RANGE'; }
        else if (lwOf() > W - padR) { lg[0][0] = 'AAVE S'; lg[1][0] = 'LIGHTER S'; lg[2][0] = 'DNS'; }
        var lx = Math.max(0, Math.min(padL + 8, W - padR - lwOf()));
        lg.forEach(function (e) {
          ctx.fillStyle = e[1]; ctx.fillRect(lx, padT + 6, 10, 2);
          label(ctx, e[0], lx + 14, padT + 10, { color: ink(0.55), size: 9 });
          ctx.font = '500 9px ' + MONO; lx += 14 + ctx.measureText(e[0]).width + 16;
        });
        // hover readout
        var p = getP();
        if (p && p.x >= padL && p.x <= Math.min(x(lastT), W - padR) && reveal >= 1) {
          var ht = t0 + (p.x - padL) / plotW * (t1 - t0), best = vis[0];
          for (var q = 0; q < vis.length; q++) if (Math.abs(vis[q].t - ht) < Math.abs(best.t - ht)) best = vis[q];
          var bx = x(best.t);
          ctx.strokeStyle = ink(0.35); ctx.beginPath(); ctx.moveTo(bx + 0.5, padT); ctx.lineTo(bx + 0.5, padT + plotH); ctx.stroke();
          var txt, dotV;
          if (kind === 'note') { txt = 'RV ' + (best.rv * 100).toFixed(1) + '%  IV ' + (best.iv * 100).toFixed(1) + '%'; dotV = best.rv; }
          else { txt = 'AAVE S ' + best.s0.toFixed(4) + '  LIGHTER S ' + best.s1.toFixed(4) + '  DNS ' + best.s2.toFixed(4); dotV = best.s0; }
          ctx.fillStyle = '#fff'; ctx.fillRect(bx - 2.5, y(dotV) - 2.5, 5, 5);
          var tw = Math.max(ctx.measureText(txt).width, 90) / 2 + 12;
          var tx2 = clamp(bx, padL + tw, W - padR - tw);
          label(ctx, (kind === 'note' ? fmtDay(best.t) : fmtHour(best.t)) + '  ·  ' + txt, tx2, padT + 30, { align: 'center', color: '#fff', plate: 'rgba(19,20,22,.94)', stroke: red(0.5), size: 9 });
        }
      }
    });
    return {
      setView: function (v) { view = v; if (!reduced) reveal = 0.35; stage.redraw(); }
    };
  }

  // research note: September realized vs implied vol, with the range width the model chose
  function noteSeries() {
    var r = C.rng(909), out = [], rv = 0.48, iv = 0.55;
    var t0 = Date.UTC(2026, 8, 1);
    for (var i = 0; i < 30 * 6; i++) {
      var shock = i > 70 && i < 96 ? 0.022 : 0;
      rv = clamp(rv + (0.47 + shock * 9 - rv) * 0.06 + C.gauss(r) * 0.018, 0.25, 0.95);
      iv = clamp(iv + (rv + 0.05 - iv) * 0.04 + C.gauss(r) * 0.008, 0.3, 0.95);
      out.push({ t: t0 + i * 4 * HOUR, rv: rv, iv: iv, w: clamp(rv * 0.55, 0.12, 0.6) });
    }
    return out;
  }

  /* =========================================================
     Strategies hero: liquidity field. Price buckets across, time
     running toward the viewer. Grey bars are pool liquidity, cherry
     is the vault's range; it re-brackets as price nears an edge.
     ========================================================= */
  function LiquidityField(canvas, host) {
    var NX = 36, NZ = 20, STEP = 0.7;
    var r = C.rng(512), P0 = 3182.07, BUCKET = 0.0024;
    var px = 0, v = 0, lo = -4, hi = 4, slices = [], acc = 0, rebrT = -9, count = 0;
    var yaw = -0.5, pitch = 0.5, tYaw = yaw, tPitch = pitch;
    var getP = trackPointer(host || canvas);
    function slice() {
      v = v * 0.86 + C.gauss(r) * 0.55 - px * 0.025;
      px += v * 0.45;
      var w = hi - lo, rb = false;
      if (px > hi - 0.2 * w || px < lo + 0.2 * w) {
        var half = clamp(3.2 + Math.abs(v) * 2.2, 3, 6);
        lo = px - half; hi = px + half; rb = true; count++;
      }
      var pool = [], vault = [];
      for (var i = 0; i < NX; i++) {
        var b = i - (NX - 1) / 2;
        pool.push(0.08 + 0.26 * Math.exp(-Math.pow(b - px, 2) / 70) + 0.04 * Math.sin(i * 1.7 + slices.length));
        vault.push(b >= lo && b <= hi ? 0.26 + 0.14 * Math.cos((b - (lo + hi) / 2) / ((hi - lo) / 2 || 1) * 1.2) : 0);
      }
      return { p: px, lo: lo, hi: hi, rb: rb, pool: pool, vault: vault };
    }
    for (var k = 0; k < NZ; k++) slices.push(slice());
    function usd(b) { return P0 * (1 + b * BUCKET); }
    return Stage(canvas, {
      step: function (dt, t) {
        acc += dt;
        if (acc > STEP) { acc -= STEP; slices.shift(); var s = slice(); slices.push(s); if (s.rb) rebrT = t; }
        var p = getP();
        if (p) { tYaw = -0.5 + (p.x / p.w - 0.5) * 0.8; tPitch = 0.5 + (p.y / p.h - 0.5) * 0.3; }
        else { tYaw = -0.5 + Math.sin(t * 0.14) * 0.16; tPitch = 0.5; }
        yaw = lerp(yaw, tYaw, 1 - Math.exp(-dt * 3));
        pitch = lerp(pitch, tPitch, 1 - Math.exp(-dt * 3));
      },
      draw: function (ctx, W, H, t) {
        var narrow = W < 520;
        var cx = W * (narrow ? 0.5 : 0.54), cy = H * (narrow ? 0.64 : 0.62), S = Math.min(W * (narrow ? 0.26 : 0.25), H * (narrow ? 0.4 : 0.36));
        var cyaw = Math.cos(yaw), syaw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
        var glide = acc / STEP;                      // 0..1 between two slice steps
        function proj(x, d, h) {
          var x1 = x * cyaw - d * syaw, d1 = x * syaw + d * cyaw;
          var y = -h * cp + d1 * sp, depth = d1 * cp + h * sp;
          var f = 3.4 / (3.4 + depth);
          return { x: cx + x1 * S * f, y: cy + y * S * f, z: depth };
        }
        function X(i) { return (i / (NX - 1)) * 2 - 1; }
        // time recedes: the newest slice sits at the front and every slice drifts back
        // continuously (index - glide), so nothing jumps when a new slice is added
        function D(j) { return 1 - ((j - glide) / (NZ - 1)) * 2; }   // j = 0 oldest (far)
        var j, i, s, last = slices.length - 1;
        for (j = 0; j < slices.length; j++) {
          s = slices[j];
          var d = D(j), fade = clamp(0.25 + (j - glide) / NZ * 0.85, 0.2, 1);
          if (j === 0) fade *= 1 - glide;              // oldest fades out at the back
          if (j === last) fade *= Math.min(1, glide * 2); // newest fades in at the front
          for (i = 0; i < NX; i++) {
            var a = proj(X(i), d, 0), b = proj(X(i), d, s.pool[i]);
            ctx.strokeStyle = ink(0.16 * fade); ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            if (s.vault[i] > 0) {
              var c2 = proj(X(i), d, s.pool[i] + s.vault[i]);
              ctx.strokeStyle = red((0.3 + 0.55 * fade) * fade); ctx.lineWidth = 1.6;
              ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
            }
          }
          // slice profile
          ctx.strokeStyle = ink(0.1 * fade); ctx.lineWidth = 1;
          ctx.beginPath();
          for (i = 0; i < NX; i++) { var q = proj(X(i), d, s.pool[i] + s.vault[i]); ctx[i ? 'lineTo' : 'moveTo'](q.x, q.y); }
          ctx.stroke();
        }
        // the front reading eases from the previous slice to the newest one
        var prev = slices[last - 1], cur = slices[last], k = glide;
        var fp = lerp(prev.p, cur.p, k), flo = lerp(prev.lo, cur.lo, k), fhi = lerp(prev.hi, cur.hi, k);
        function topAt(sl, pIdx) { var bi = clamp(Math.round(pIdx + (NX - 1) / 2), 0, NX - 1); return sl.pool[bi] + sl.vault[bi] + 0.06; }
        // price trace across time, ending at the eased front reading
        ctx.strokeStyle = SOFT; ctx.lineWidth = 1.2; ctx.beginPath();
        for (j = 0; j < last; j++) {
          s = slices[j];
          var pt = proj(clamp(s.p / ((NX - 1) / 2), -1, 1), D(j), topAt(s, s.p));
          ctx[j ? 'lineTo' : 'moveTo'](pt.x, pt.y);
        }
        var front = proj(clamp(fp / ((NX - 1) / 2), -1, 1), -1, lerp(topAt(prev, prev.p), topAt(cur, cur.p), k));
        ctx.lineTo(front.x, front.y);
        ctx.stroke(); ctx.lineWidth = 1;
        ctx.fillStyle = '#fff'; ctx.fillRect(front.x - 2.5, front.y - 2.5, 5, 5);
        label(ctx, C.fmt(usd(fp), 2), front.x, front.y - 12, { align: 'center', color: '#131416', plate: '#f2f0f1', size: 10 });
        [flo, fhi].forEach(function (e, n) {
          var ex = clamp(e / ((NX - 1) / 2), -1, 1), a2 = proj(ex, -1, 0), b2 = proj(ex, -1, 0.9);
          ctx.strokeStyle = red(0.55); ctx.setLineDash([2, 3]);
          ctx.beginPath(); ctx.moveTo(a2.x, a2.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); ctx.setLineDash([]);
          if (!narrow) label(ctx, n ? 'HI' : 'LO', b2.x, b2.y - 6, { align: 'center', color: SOFT, size: 9 });
        });
        // price axis along the fixed front edge
        for (i = 0; i < NX; i += narrow ? 9 : 6) {
          var ax = proj(X(i), -1, 0);
          label(ctx, C.fmt(usd(i - (NX - 1) / 2), 0), ax.x, ax.y + 16, { align: 'center', color: ink(0.38), size: 9 });
        }
        if (!narrow) { var tb = proj(1.06, 1, 0); label(ctx, 'EARLIER', tb.x, tb.y, { color: ink(0.32), size: 9 }); }
        // readout, top right; a re-bracket replaces the last line briefly
        var since = t - rebrT;
        label(ctx, 'VAULT RANGE', W - 16, 26, { align: 'right', color: ink(0.5), size: 9 });
        label(ctx, C.fmt(usd(cur.lo), 0) + ' to ' + C.fmt(usd(cur.hi), 0), W - 16, 44, { align: 'right', color: '#fff', size: 15 });
        if (since < 1.8) label(ctx, 'RE-BRACKET  ' + C.fmt(usd(cur.lo), 1) + ' to ' + C.fmt(usd(cur.hi), 1), W - 16, 62, { align: 'right', color: 'rgba(255,140,156,' + (0.4 + 0.6 * (1 - since / 1.8)) + ')', size: 9 });
        else label(ctx, 'RE-BRACKETS  ' + count, W - 16, 62, { align: 'right', color: SOFT, size: 9 });
      }
    });
  }

  /* =========================================================
     Track record hero: live on-chain event tape. Rebalances, hedge
     moves, fee accrual and flows, each with chain, block and tx.
     ========================================================= */
  function EventTape(canvas) {
    var r = C.rng(Date.now() & 0xffff);
    var CHAINS = [
      { k: 'ETH', b0: 23350000, bt: 12, pairs: ['ETH/USDC', 'WBTC/ETH'] },
      { k: 'ARB', b0: 380000000, bt: 0.25, pairs: ['ETH/USDC', 'ARB/USDC'] },
      { k: 'BASE', b0: 35000000, bt: 2, pairs: ['AERO/USDC', 'cbBTC/USDC'] }
    ];
    var start = C.trackStart || Date.now() - 30 * 864e5;
    var rows = [], next = 0, slide = 1, ROW = 26, HEAD = 30;     // HEAD = column header band
    function make(time) {
      var ch = CHAINS[(r() * 3) | 0], pair = ch.pairs[(r() * 2) | 0], roll = r();
      var m = C.feed.get(pair) || C.feed.pools[0];
      var ev;
      if (roll < 0.36) ev = { type: 'FEES', col: '#6ee7a0', detail: pair + '  +$' + C.fmt(300 + r() * 2400, 2) };
      else if (roll < 0.62) ev = { type: 'REBALANCE', col: SOFT, detail: pair + '  ' + C.feed.quote(m, 'range').replace('-', ' to ') };
      else if (roll < 0.8) ev = { type: 'HEDGE ADJ', col: ink(0.9), detail: (ch.k === 'ARB' ? 'Perp ' : 'Aave borrow ') + (r() < 0.5 ? '+' : '−') + (0.1 + r() * 2).toFixed(2) + ' ' + pair.split('/')[0] };
      else if (roll < 0.92) ev = { type: 'DEPOSIT', col: ink(0.6), detail: 'USDC  +' + C.fmt(25000 + ((r() * 40) | 0) * 5000, 0) };
      else ev = { type: 'WITHDRAW', col: ink(0.6), detail: 'USDT  −' + C.fmt(10000 + ((r() * 30) | 0) * 5000, 0) };
      ev.chain = ch.k;
      ev.block = C.fmt(Math.floor(ch.b0 + (time - start) / 1000 / ch.bt), 0);
      ev.time = time;
      ev.tx = C.fragments.shortHex(C.fragments.address(r), 4, 4);
      ev.born = performance.now() / 1000;
      return ev;
    }
    var now = Date.now();
    var back = 0;
    for (var i = 0; i < 14; i++) { back += 60e3 + r() * 240e3; rows.push(make(now - back)); }   // newest first
    rows.forEach(function (e) { e.born = -10; });
    var getP = trackPointer(canvas);
    function hms(ms) { var d = new Date(ms); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ':' + String(d.getUTCSeconds()).padStart(2, '0'); }
    return Stage(canvas, {
      step: function (dt) {
        next -= dt;
        if (next <= 0) { rows.unshift(make(Date.now())); if (rows.length > 30) rows.pop(); slide = 0; next = 2.2 + Math.random() * 2.4; }
        slide = Math.min(1, slide + dt * 3);
      },
      draw: function (ctx, W, H, t) {
        var narrow = W < 520, padL = 18, padR = 18;
        var cols = narrow ? [0, 0.46, 0.74] : [0, 0.19, 0.31, 0.46, 0.85];
        var heads = narrow ? ['CHAIN · BLOCK', 'EVENT', 'TX'] : ['CHAIN · BLOCK', 'TIME UTC', 'EVENT', 'DETAIL', 'TX'];
        var cw = W - padL - padR;
        heads.forEach(function (h, k) { label(ctx, h, padL + cols[k] * cw, 19, { color: ink(0.36), size: 8.5 }); });
        ctx.strokeStyle = ink(0.1); ctx.beginPath(); ctx.moveTo(0, HEAD - 0.5); ctx.lineTo(W, HEAD - 0.5); ctx.stroke();
        // rows slide down as a new one arrives
        var y0 = HEAD + (slide - 1) * ROW, p = getP();
        ctx.save();
        ctx.beginPath(); ctx.rect(0, HEAD, W, H - HEAD); ctx.clip();
        rows.forEach(function (e, k) {
          var y = y0 + k * ROW;
          if (y > H) return;
          var fresh = clamp(1 - (t - e.born) / 1.8, 0, 1);
          var a = clamp(1 - (y - HEAD) / (H - HEAD) * 0.5, 0.35, 1);
          if (p && p.y > y && p.y < y + ROW) { ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.fillRect(0, y, W, ROW); a = 1; }
          if (fresh > 0) { ctx.fillStyle = red(0.14 * fresh); ctx.fillRect(0, y, W, ROW); ctx.fillStyle = red(fresh); ctx.fillRect(0, y, 2, ROW); }
          var by = y + 17;
          var cells = narrow ? [[e.chain + ' ' + e.block, ink(0.75 * a)], [e.type, e.col], [e.tx, ink(0.5 * a)]]
            : [[e.chain + ' ' + e.block, ink(0.75 * a)], [hms(e.time), ink(0.5 * a)], [e.type, e.col], [e.detail, ink(0.82 * a)], [e.tx, ink(0.5 * a)]];
          cells.forEach(function (c, n) {
            ctx.globalAlpha = n === (narrow ? 1 : 2) ? Math.max(a, fresh) : 1;
            label(ctx, c[0], padL + cols[n] * cw, by, { color: c[1], size: 10 });
          });
          ctx.globalAlpha = 1;
          ctx.strokeStyle = ink(0.05); ctx.beginPath(); ctx.moveTo(padL, y + ROW + 0.5); ctx.lineTo(W - padR, y + ROW + 0.5); ctx.stroke();
        });
        ctx.restore();
        // rows dissolve toward the bottom edge of the panel
        ctx.globalCompositeOperation = 'destination-out';
        var g = ctx.createLinearGradient(0, H - 70, 0, H);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
        ctx.fillStyle = g; ctx.fillRect(0, H - 70, W, 70);
        ctx.globalCompositeOperation = 'source-over';
      }
    });
  }

  C.noteSeries = noteSeries;
  C.Stage = Stage;
  C.LiquidityField = LiquidityField;
  C.EventTape = EventTape;
  C.VolSurface = VolSurface;
  C.PhaseCone = PhaseCone;
  C.PhaseBracket = PhaseBracket;
  C.PhaseDelta = PhaseDelta;
  C.SeriesChart = SeriesChart;
})();
