/*
 * GlyphPhases: the three phase charts on the methodology page, filled with digits.
 *
 *   cone     phase 01: tick history, and the price bounds projected from realized volatility.
 *            Every digit in the cone is as bright as that price is likely.
 *   bracket  phase 02: pool liquidity by price and the vault's range, which re-brackets
 *            when price reaches a trigger.
 *   delta    phase 03: the range's delta above zero, the hedge below it. The two areas
 *            mirror each other, what is left between them is the net exposure.
 *
 * Lines, axes and readouts stay as crisp vector marks; only the areas are data. Hover scatter
 * and click burst come from GlyphKit. All series are SIMULATED and seeded.
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C && C.GlyphKit;
  if (!K) return;
  var MONO = K.MONO, CHERRY = '#e3243f', SOFT = '#ff8c9c';
  var NR = 1511;                                   // size of the per-cell random table
  function ink(a) { return 'rgba(242,240,241,' + a + ')'; }
  function red(a) { return 'rgba(227,36,63,' + a + ')'; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function sgn(v) { return v >= 0 ? '+' : '−'; }

  function label(x, text, px, py, o) {
    o = o || {};
    x.font = '500 ' + (o.size || 10) + 'px ' + MONO; x.textAlign = o.align || 'left'; x.textBaseline = 'alphabetic';
    if (o.plate) {
      var w = x.measureText(text).width, h = (o.size || 10) + 9, bx = o.align === 'right' ? px - w - 7 : o.align === 'center' ? px - w / 2 - 7 : px - 7;
      x.fillStyle = o.plate; x.fillRect(bx, py - h + 5, w + 14, h);
      if (o.stroke) { x.strokeStyle = o.stroke; x.lineWidth = 1; x.strokeRect(Math.round(bx) + 0.5, Math.round(py - h + 5) + 0.5, Math.round(w + 13), h - 1); }
    }
    x.fillStyle = o.color || ink(0.62); x.fillText(text, px, py);
  }
  // small caption over a value, the readouts along the top
  function readout(x, cap, val, px, o) {
    o = o || {};
    label(x, cap, px, 24, { align: o.align, size: 10, color: 'rgba(166,166,174,.95)' });
    label(x, val, px, 44, { align: o.align, size: o.size || 14, color: o.color || '#fff' });
  }
  function vline(x, px, y0, y1, color, dash) {
    x.strokeStyle = color; x.lineWidth = 1; x.setLineDash(dash || []);
    x.beginPath(); x.moveTo(Math.round(px) + 0.5, y0); x.lineTo(Math.round(px) + 0.5, y1); x.stroke(); x.setLineDash([]);
  }
  function hline(x, px0, px1, py, color, dash) {
    x.strokeStyle = color; x.lineWidth = 1; x.setLineDash(dash || []);
    x.beginPath(); x.moveTo(px0, Math.round(py) + 0.5); x.lineTo(px1, Math.round(py) + 0.5); x.stroke(); x.setLineDash([]);
  }

  // shared engine set-up: a cell grid in CSS px, a table of randoms, and one glyph per cell
  function Chart(canvas, o) {
    var R = new Float32Array(NR + 3), r = C.rng(o.seed || 5), cell = { w: 6, h: 9 };
    for (var i = 0; i < R.length; i++) R[i] = r();
    return K.Engine(canvas, {
      eventTarget: canvas, drag: false, margin: '0px 0px -14% 0px',
      intro: { from: o.from || 'below', dur: 0.9, spread: 0.55 }, hover: { r: 58, push: 17 }, burst: 0.55,
      build: function (k) {
        var A = k.font(k.cssW < 480 ? 7.8 : 8.8);
        cell.w = A.adv / k.dpr * 1.1; cell.h = A.ch / k.dpr * 0.82;
      },
      step: o.step,
      draw: function (k) {
        var x = k.ctx, D = k.dpr, t = k.reduced ? 0 : k.t;
        x.save(); x.scale(D, D);
        o.draw({
          k: k, x: x, W: k.cssW, H: k.cssH, t: t, cell: cell, narrow: k.cssW < 480, p: k.pointer(),
          // digit for cell `id` at (px, py) in CSS px; `speed` is how often it changes
          put: function (px, py, id, ramp, v, a, order, speed) {
            id = ((id % NR) + NR) % NR;
            var fx = k.place(px * D, py * D, a, order, R[id], R[id + 1], R[id + 2]);
            if (fx.skip) return;
            x.setTransform(1, 0, 0, 1, 0, 0);
            k.glyph(fx.scr ? k.scrambled(id, 7) : 1 + ((R[id] * 97 + t * (speed || 0.25) * (0.4 + R[id + 1])) | 0) % 10, ramp, v + fx.v, fx.x, fx.y, 1, fx.a);
          },
          // back to CSS px for lines and labels
          vector: function () { x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = 1; }
        });
        x.restore();
      }
    });
  }

  /* =========================================================
     Phase 01: ticks -> realized sigma -> projected bounds
     ========================================================= */
  function Cone(canvas) {
    var r = C.rng(41), N = 150, HZ = 70, hist = [], rets = [], price = 3182.07, regime = 0, ticks = 18240, acc = 0, seq = 0;
    function tick() {
      regime += 0.02;
      var sig = 0.0028 + 0.0016 * (0.5 + 0.5 * Math.sin(regime * 0.7)) + 0.0006 * Math.sin(regime * 2.3), ret = sig * C.gauss(r);
      price *= Math.exp(ret); hist.push(price); rets.push(ret); seq++;
      if (hist.length > N) { hist.shift(); rets.shift(); }
      ticks += 1 + ((r() * 9) | 0);
    }
    function sigma() { var s = 0, n = Math.min(48, rets.length); for (var q = rets.length - n; q < rets.length; q++) s += rets[q] * rets[q]; return Math.sqrt(s / n); }
    while (hist.length < N) tick();
    var sh = sigma(), last = price, lo = 0, hi = 0;

    return Chart(canvas, {
      seed: 21, from: 'left',
      step: function (k) {
        acc += k.dt; while (acc > 0.11) { acc -= 0.11; tick(); }
        sh = lerp(sh, sigma(), 1 - Math.exp(-k.dt * 4)); last = lerp(last, price, 1 - Math.exp(-k.dt * 9));
      },
      draw: function (c) {
        var x = c.x, W = c.W, H = c.H, T = 66, B = 58, L = 20, Rr = 58, ph = H - T - B, xN = L + (W - L - Rr) * 0.54, xE = W - Rr, i, q;
        var a = Math.min.apply(null, hist), b = Math.max.apply(null, hist), reach = 2 * sh * Math.sqrt(HZ);
        a = Math.min(a, last * Math.exp(-reach)); b = Math.max(b, last * Math.exp(reach));
        if (!lo) { lo = a; hi = b; } lo = lerp(lo, a, 0.06); hi = lerp(hi, b, 0.06);
        function y(p) { return T + (1 - (p - lo) / (hi - lo || 1)) * ph; }
        var dx = (xN - L) / (N - 1), slide = c.k.reduced ? 0 : acc / 0.11 * dx;
        function xh(n) { return L + n * dx - slide; }
        function xf(n) { return xN + n / HZ * (xE - xN); }

        var sig = [2, 1, -1, -2].map(function (z) { return { z: z, y: y(last * Math.exp(z * sh * Math.sqrt(HZ))) }; });
        for (i = 0; i <= 4; i++) {
          var gy = T + i / 4 * ph, gap = Math.min.apply(null, sig.map(function (s) { return Math.abs(s.y - gy); }));
          hline(x, L, xE, gy, ink(0.06));
          if (gap > 9) label(x, C.fmt(hi - i / 4 * (hi - lo), 0), xE + 9, gy + 3.5, { color: 'rgba(166,166,174,' + (0.75 * clamp((gap - 9) / 6, 0, 1)) + ')' });
        }

        /* digits under the price line, anchored to their tick so they travel with it */
        var every = Math.max(1, Math.round(c.cell.w * 1.05 / dx));
        for (i = 0; i < hist.length; i++) {
          if ((seq - hist.length + i) % every) continue;
          var py = y(hist[i]), id = (seq - hist.length + i) * 13;
          for (q = 0; q < 9; q++) {
            var yy = py + (q + 1.1) * c.cell.h; if (yy > T + ph) break;
            c.put(xh(i), yy, id + q * 37, K.NEUTRAL, 0.44 * Math.pow(0.8, q) + 0.05, 1, i / N * 0.5, 0.05);
          }
        }

        /* the cone: brightness is the probability of that price at that horizon */
        var cols = Math.floor((xE - xN - 6) / c.cell.w), wave = (c.t * 0.42) % 1.5;
        for (i = 0; i < cols; i++) {
          var cx = xN + 7 + (i + 0.5) * c.cell.w, u = (cx - xN) / (xE - xN), sd = sh * Math.sqrt(u * HZ);
          var yT = y(last * Math.exp(2 * sd)), yB = y(last * Math.exp(-2 * sd)), j0 = Math.ceil((yT - T) / c.cell.h), j1 = Math.floor((yB - T) / c.cell.h);
          for (q = j0; q <= j1; q++) {
            var cy = T + q * c.cell.h, z = Math.log((lo + (1 - (cy - T) / ph) * (hi - lo)) / last) / sd, pdf = Math.exp(-z * z / 2);
            c.put(cx, cy, i * 29 + q * 71, K.CHERRY, 0.1 + 0.66 * pdf * (1 - 0.34 * u) + 0.34 * Math.exp(-Math.pow((u - wave) / 0.07, 2)) * pdf, 1, 0.45 + u * 0.55, 0.9);
          }
        }
        c.vector();

        /* bounds */
        sig.forEach(function (s) {
          var z = s.z, one = Math.abs(z) === 1;
          x.strokeStyle = one ? 'rgba(255,140,156,.85)' : red(0.6); x.lineWidth = 1; x.beginPath();
          for (var n = 0; n <= HZ; n++) x.lineTo(xf(n), y(last * Math.exp(z * sh * Math.sqrt(n))));
          x.stroke();
          label(x, (z > 0 ? '+' : '−') + Math.abs(z) + 'σ', xE + 9, s.y + 3.5, { color: one ? SOFT : '#ec5468' });
        });
        hline(x, xN, xE, y(last), ink(0.4), [3, 4]);
        [[0.12, '1H'], [0.42, '4H'], [0.94, '1D']].forEach(function (h) {
          vline(x, xf(HZ * h[0]), T, T + ph, ink(0.12)); label(x, h[1], xf(HZ * h[0]), T + ph + 17, { align: 'center' });
        });

        /* history */
        x.strokeStyle = '#f2f0f1'; x.lineWidth = 1.5; x.lineJoin = 'round'; x.beginPath();
        for (i = 0; i < hist.length; i++) if (xh(i) >= L) x.lineTo(xh(i), y(hist[i]));
        x.lineTo(xN, y(last)); x.stroke();
        vline(x, xN, T - 10, H - 22, ink(0.32), [2, 3]);
        label(x, 'NOW', xN + 7, T - 2);
        x.fillStyle = '#fff'; x.fillRect(xN - 3, y(last) - 3, 6, 6);

        /* tick returns: the raw input */
        for (i = 0; i < rets.length; i++) {
          if (xh(i) < L) continue;
          var bh = clamp(Math.abs(rets[i]) / (sh * 3) * 16, 1, 16), hot = Math.abs(rets[i]) > 2 * sh;
          x.fillStyle = hot ? CHERRY : ink(0.28); x.fillRect(xh(i) - 0.6, H - 20 - bh, 1.4, bh);
        }
        label(x, 'TICK RETURNS', L, H - 42, { size: 9, color: 'rgba(166,166,174,.75)' });
        readout(x, 'REALIZED σ', (sh * 100 * 151).toFixed(1) + '% ANN.', L);
        readout(x, 'TICKS PARSED', C.fmt(ticks, 0), L + (c.narrow ? 128 : 160));

        if (c.p && c.p.x > xN + 4 && c.p.x < xE) {
          var hk = (c.p.x - xN) / (xE - xN) * HZ, up = last * Math.exp(sh * Math.sqrt(hk)), dn = last * Math.exp(-sh * Math.sqrt(hk));
          vline(x, c.p.x, T, T + ph, ink(0.5));
          label(x, '±1σ  ' + C.fmt(dn, 0) + ' to ' + C.fmt(up, 0), clamp(c.p.x, 96, W - 96), T - 13, { align: 'center', color: '#fff', plate: '#17181b', stroke: red(0.7) });
        }
      }
    });
  }

  /* =========================================================
     Phase 02: the range re-brackets when price nears a trigger
     ========================================================= */
  function Bracket(canvas) {
    var r = C.rng(77), price = 3182.07, drift = 0, acc = 0, count = 0, center = price, span = price * 0.085, shown = price;
    var lo = price * 0.988, hi = price * 1.012, dLo = lo, dHi = hi, ghost = null, ghostT = 0, cool = 0, inR = 0, n = 0, rets = [], flash = 0;
    function tick() {
      if (r() < 0.03) drift = (r() - 0.5) * 0.0016;
      drift *= 0.985;
      var ret = drift + 0.0016 * C.gauss(r);
      price *= Math.exp(ret); rets.push(ret); if (rets.length > 60) rets.shift();
      n++; if (price >= lo && price <= hi) inR++;
      var w = hi - lo, trig = 0.16 * w;
      if (cool <= 0 && (price > hi - trig || price < lo + trig)) {
        var s = 0; rets.forEach(function (v) { s += v * v; });
        var half = clamp(Math.sqrt(s / rets.length) * 9, 0.008, 0.02) * price;
        ghost = { lo: dLo, hi: dHi }; ghostT = 1; lo = price - half; hi = price + half; count++; cool = 1.4; flash = 1;
      }
    }
    for (var i = 0; i < 40; i++) { cool -= 0.09; tick(); } dLo = lo; dHi = hi; center = shown = price; ghost = null; ghostT = 0;

    return Chart(canvas, {
      seed: 22,
      step: function (k) {
        acc += k.dt; cool -= k.dt; while (acc > 0.09) { acc -= 0.09; tick(); }
        var e = 1 - Math.exp(-k.dt * 5);
        dLo = lerp(dLo, lo, e); dHi = lerp(dHi, hi, e); shown = lerp(shown, price, 1 - Math.exp(-k.dt * 12));
        ghostT = Math.max(0, ghostT - k.dt * 0.7); flash = Math.max(0, flash - k.dt * 0.9);
        center = lerp(center, price, 1 - Math.exp(-k.dt * 0.6));
      },
      draw: function (c) {
        var x = c.x, W = c.W, H = c.H, T = 78, B = 42, L = 20, Rr = 20, base = H - B, ph = base - T, pLo = center - span / 2, i, q;
        function X(p) { return L + (p - pLo) / span * (W - L - Rr); }
        var cols = Math.floor((W - L - Rr) / c.cell.w), mid = (dLo + dHi) / 2, hw = (dHi - dLo) / 2, px = X(shown);

        for (i = 0; i < cols; i++) {
          var cx = L + (i + 0.5) * c.cell.w, p = pLo + (cx - L) / (W - L - Rr) * span;
          var pool = clamp(0.25 + 0.55 * Math.exp(-Math.pow((p - shown) / (span * 0.22), 2)) + 0.07 * Math.sin(p * 0.21) * Math.sin(p * 0.083), 0.08, 1) * ph * 0.62;
          var rel = 1 - Math.abs(p - mid) / (hw || 1), own = rel > 0 ? (0.55 + 0.33 * rel) * ph * Math.min(1, rel * 9) : 0, top = Math.max(pool, own);
          // the column number is tied to price, so digits stay with their price as the axis pans
          var id = Math.round(p / span * cols) * 41, near = Math.exp(-Math.pow((cx - px) / 16, 2));
          for (q = 0; (q + 0.8) * c.cell.h < top; q++) {
            var hh = (q + 0.5) * c.cell.h, mine = hh < own, crest = own && hh + c.cell.h * 1.6 > own ? 1 : 0;
            if (mine) c.put(cx, base - hh - 1, id + q * 73, K.CHERRY, 0.3 + 0.34 * hh / ph + 0.26 * crest + 0.36 * near + 0.24 * flash, 1, i / cols, 0.3 + near * 7);
            else c.put(cx, base - hh - 1, id + q * 73, K.NEUTRAL, 0.2 + 0.18 * hh / pool + 0.2 * near, 1, i / cols, 0.12);
          }
        }
        c.vector();

        if (ghost && ghostT > 0) { x.strokeStyle = 'rgba(255,140,156,' + 0.7 * ghostT + ')'; x.setLineDash([3, 3]); x.strokeRect(X(ghost.lo) + 0.5, T + 0.5, X(ghost.hi) - X(ghost.lo), ph); x.setLineDash([]); }
        var w = dHi - dLo;
        [dLo + w * 0.16, dHi - w * 0.16].forEach(function (tp) { vline(x, X(tp), T + 6, base, 'rgba(255,140,156,.7)', [2, 4]); });
        x.strokeStyle = SOFT; x.lineWidth = 1.5;
        [[dLo, 1], [dHi, -1]].forEach(function (e) { var ex = X(e[0]); x.beginPath(); x.moveTo(ex + e[1] * 9, T); x.lineTo(ex, T); x.lineTo(ex, T + 15); x.stroke(); });
        if (!c.narrow) label(x, 'RANGE', X(dHi) + 8, T + 9, { size: 9, color: 'rgba(255,140,156,.85)' });
        vline(x, px, T - 6, base, '#fff');
        label(x, C.fmt(shown, 2), clamp(px, L + 34, W - Rr - 34), T - 12, { align: 'center', color: '#131416', plate: '#f2f0f1', size: 10.5 });

        hline(x, L, W - Rr, base, ink(0.28));
        var st = span / (c.narrow ? 4 : 6);
        for (var v = Math.ceil(pLo / st) * st; v < pLo + span; v += st) if (X(v) > L + 14 && X(v) < W - Rr - 14) { vline(x, X(v), base, base + 5, ink(0.3)); label(x, C.fmt(v, 0), X(v), base + 19, { align: 'center', color: 'rgba(166,166,174,.75)' }); }

        readout(x, 'ACTIVE RANGE', C.fmt(lo, 1) + ' to ' + C.fmt(hi, 1), L, { color: flash > 0.02 ? SOFT : '#fff' });
        if (!c.narrow) readout(x, 'TIME IN RANGE', (inR / n * 100).toFixed(1) + '%', L + 200);
        readout(x, 'RE-BRACKETS', String(count), W - Rr, { align: 'right', color: SOFT });

        if (c.p && c.p.y > T && c.p.y < base) {
          var hp = pLo + (c.p.x - L) / (W - L - Rr) * span, inside = hp >= lo && hp <= hi;
          vline(x, c.p.x, T, base, ink(0.45), [2, 3]);
          label(x, C.fmt(hp, 1) + (inside ? '  IN RANGE' : '  OUT'), clamp(c.p.x, 78, W - 78), base - 10, { align: 'center', color: inside ? SOFT : '#fff', plate: '#17181b', stroke: inside ? red(0.7) : ink(0.3) });
        }
      }
    });
  }

  /* =========================================================
     Phase 03: the hedge mirrors the range's delta
     ========================================================= */
  function Delta(canvas) {
    var r = C.rng(93), N = 170, TOL = 0.06, price = 3182.07, drift = 0, lo = price * 0.95, hi = price * 1.05, hedge = -0.5, S = [], acc = 0, hedges = 0, seq = 0, note = null;
    function lp(p) { return clamp((Math.sqrt(hi) - Math.sqrt(p)) / (Math.sqrt(hi) - Math.sqrt(lo)), 0, 1); }
    function tick() {
      if (r() < 0.025) drift = (r() - 0.5) * 0.0024;
      drift *= 0.99; price *= Math.exp(drift + 0.0016 * C.gauss(r));
      if (price > hi * 1.005 || price < lo * 0.995) { lo = price * 0.95; hi = price * 1.05; }
      var d = lp(price), ev = null;
      if (Math.abs(d + hedge) > TOL) { ev = -d - hedge; hedge = -d; hedges++; note = { a: 1, text: 'HEDGE ' + sgn(ev) + Math.abs(ev * 4).toFixed(2) + ' ETH' }; }
      S.push({ d: d, h: hedge, ev: ev }); seq++; if (S.length > N) S.shift();
    }
    while (S.length < N) tick();

    return Chart(canvas, {
      seed: 23, from: 'left',
      step: function (k) { acc += k.dt; while (acc > 0.1) { acc -= 0.1; tick(); } if (note) note.a = Math.max(0, note.a - k.dt * 0.45); },
      draw: function (c) {
        var x = c.x, W = c.W, H = c.H, T = 72, B = 26, L = 20, Rr = 68, ph = H - T - B, xE = W - Rr, dx = (xE - L) / (N - 1), slide = c.k.reduced ? 0 : acc / 0.1 * dx, i, q;
        function y(v) { return T + (1 - (v + 1.1) / 2.2) * ph; }
        function X(n) { return L + n * dx - slide; }
        var e = S[S.length - 1], yR = clamp(y(e.d), T + 8, H - B) - 10, yH = clamp(y(e.h), T + 8, H - B - 8) + 17;
        [1, 0.5, 0, -0.5, -1].forEach(function (v) {
          var gap = Math.min(Math.abs(y(v) + 3.5 - yR), Math.abs(y(v) + 3.5 - yH));
          hline(x, L, xE, y(v), v ? ink(0.06) : ink(0.34));
          if (gap > 9) label(x, (v > 0 ? '+' : v < 0 ? '−' : '') + (v ? Math.abs(v).toFixed(1) : '0'), xE + 9, y(v) + 3.5, { color: v ? 'rgba(166,166,174,' + 0.75 * clamp((gap - 9) / 5, 0, 1) + ')' : ink(0.8) });
        });

        /* range delta above zero, hedge below it */
        var every = Math.max(1, Math.round(c.cell.w * 1.05 / dx)), y0 = y(0);
        for (i = 0; i < S.length; i++) {
          var abs = seq - S.length + i; if (abs % every || X(i) < L) continue;
          var hu = y0 - y(S[i].d), hd = y(S[i].h) - y0, age = 0.55 + 0.45 * i / N;
          for (q = 0; (q + 0.9) * c.cell.h < hu; q++) c.put(X(i), y0 - (q + 0.65) * c.cell.h, abs * 17 + q * 61, K.NEUTRAL, (0.2 + 0.44 * (q * c.cell.h) / hu) * age, 1, i / N, 0.06);
          for (q = 0; (q + 0.9) * c.cell.h < hd; q++) c.put(X(i), y0 + (q + 0.75) * c.cell.h, abs * 19 + q * 67, K.CHERRY, (0.26 + 0.44 * (q * c.cell.h) / hd) * age, 1, i / N, 0.06);
        }
        c.vector();

        x.fillStyle = 'rgba(19,20,22,.78)'; x.fillRect(L, y(TOL), xE - L, y(-TOL) - y(TOL));
        x.fillStyle = red(0.2); x.fillRect(L, y(TOL), xE - L, y(-TOL) - y(TOL));
        function path(fn, step) {
          x.beginPath();
          for (var n = 0; n < S.length; n++) { if (X(n) < L) continue; if (step && n) x.lineTo(X(n), fn(S[n - 1])); x.lineTo(X(n), fn(S[n])); }
          x.stroke();
        }
        x.lineJoin = 'round'; x.strokeStyle = '#f2f0f1'; x.lineWidth = 1.5; path(function (s) { return y(s.d); });
        x.strokeStyle = CHERRY; x.lineWidth = 1.6; path(function (s) { return y(s.h); }, true);
        x.strokeStyle = SOFT; x.lineWidth = 1; path(function (s) { return y(s.d + s.h); });
        for (i = 0; i < S.length; i++) if (S[i].ev !== null && X(i) > L) { x.fillStyle = SOFT; x.fillRect(X(i) - 2, y(S[i].h) - 2, 4, 4); }

        var net = e.d + e.h;
        label(x, 'RANGE Δ', xE + 9, yR, { color: '#fff' });
        label(x, 'HEDGE', xE + 9, yH, { color: SOFT });
        if (note && note.a > 0) label(x, note.text, xE - 4, T - 8, { align: 'right', color: 'rgba(255,140,156,' + note.a + ')' });
        readout(x, 'NET Δ', sgn(net) + Math.abs(net).toFixed(3), L);
        readout(x, 'TOLERANCE', '±' + TOL.toFixed(2), L + (c.narrow ? 98 : 120));
        readout(x, c.narrow ? 'HEDGES' : 'MICRO-HEDGES', String(hedges), L + (c.narrow ? 196 : 240), { color: SOFT });

        if (c.p && c.p.x > L && c.p.x < xE) {
          var s = S[clamp(Math.round((c.p.x - L + slide) / dx), 0, S.length - 1)];
          vline(x, c.p.x, T, H - B, ink(0.45));
          label(x, 'RANGE ' + s.d.toFixed(2) + '  HEDGE ' + s.h.toFixed(2).replace('-', '−') + '  NET ' + sgn(s.d + s.h) + Math.abs(s.d + s.h).toFixed(3), clamp(c.p.x, 150, W - 150), H - 8, { align: 'center', color: '#fff', plate: '#17181b', stroke: red(0.7) });
        }
      }
    });
  }

  C.GlyphPhase = { cone: Cone, bracket: Bracket, delta: Delta };
})();
