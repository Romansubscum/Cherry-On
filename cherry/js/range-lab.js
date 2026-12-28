/*
 * RangeLab: the concentrated-liquidity trade-off, hands on (methodology page).
 *
 * Threads of price digits leave today's price and wander to the horizon; each thread is
 * one simulated path. Inside the bracket a path earns fees and glows cherry, outside it
 * goes grey and idle. On the right the paths pile up into the distribution at the horizon.
 * Drag the brackets on the chart or use the sliders.
 *
 * The figures are textbook formulas for a zero-drift lognormal price and a position that is
 * symmetric in log price. They explain the trade-off; they are not Cherry's production model.
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C && C.GlyphKit;
  if (!K) return;
  var P0 = 3418.6, YEAR = 365, DOT = K.encode('·')[0], MONO = K.MONO;
  var W_MIN = 0.01, W_MAX = 0.4;

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function frac(x) { return x - Math.floor(x); }
  // normal CDF (Abramowitz & Stegun 26.2.17)
  function Phi(x) {
    var t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989422804 * Math.exp(-x * x / 2);
    var p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x >= 0 ? 1 - p : p;
  }

  // sig: annual volatility, days: horizon, w: half-width (0.08 = from P/1.08 to P*1.08)
  function solve(sig, days, w) {
    var T = days / YEAR, r = 1 + w, a = Math.log(r), q = Math.sqrt(r), n = 48, inside = 0;
    for (var i = 0; i < n; i++) {
      var s = sig * Math.sqrt(T * (i + 0.5) / n), m = -s * s / 2;
      inside += Phi((a - m) / s) - Phi((-a - m) / s);
    }
    inside /= n;
    var eff = 1 / (1 - 1 / q);
    // Brownian exit time from +-b is b^2/sigma^2; the bracket is re-centred 85% of the way across it
    var b = 0.7 * a, recentre = T * sig * sig / (b * b);
    // position against simply holding, at the moment price touches the edge
    var pos = q - 1 / q, hold = (1 - 1 / q) * (r + 1);
    return { inside: inside, eff: eff, fees: eff * inside, recentre: recentre, loss: pos / hold - 1 };
  }

  function RangeLab(root) {
    var canvas = root.querySelector('[data-lab-canvas]');
    if (!canvas) return null;
    var el = {}, outs = {};
    ['vol', 'days', 'width'].forEach(function (n) { el[n] = root.querySelector('[data-lab-in="' + n + '"]'); outs[n] = root.querySelector('[data-lab-val="' + n + '"]'); });
    var stat = {};
    ['inside', 'eff', 'fees', 'recentre', 'loss'].forEach(function (n) { stat[n] = root.querySelector('[data-lab-stat="' + n + '"]'); });
    var grips = Array.prototype.slice.call(root.querySelectorAll('[data-lab-grip]')), fit = root.querySelector('[data-lab-fit]');

    // targets (what the controls say) and the eased values the picture uses
    var P = { sig: 0.62, days: 7, w: 0.08 }, S = { sig: 0.62, days: 7, a: Math.log(1.08), Lm: 0.24 };
    var shown = solve(P.sig, P.days, P.w), goal = shown, held = 0;

    function widthOf(v) { return W_MIN * Math.pow(W_MAX / W_MIN, v / 100); }
    function sliderOf(w) { return 100 * Math.log(w / W_MIN) / Math.log(W_MAX / W_MIN); }
    function pct(x, dp) { return (x * 100).toFixed(dp) + '%'; }
    function read() {
      P.sig = +el.vol.value / 100; P.days = +el.days.value; P.w = widthOf(+el.width.value);
      sync();
    }
    function setWidth(w) { P.w = clamp(w, W_MIN, W_MAX); el.width.value = sliderOf(P.w); sync(); }
    function put(input, text, spoken) {
      var lo = +input.min, hi = +input.max;
      input.style.setProperty('--p', ((+input.value - lo) / (hi - lo) * 100).toFixed(2) + '%');
      input.setAttribute('aria-valuetext', spoken);
      return text;
    }
    function sync() {
      var wTxt = '±' + pct(P.w, P.w < 0.1 ? 1 : 0);
      outs.vol.textContent = put(el.vol, pct(P.sig, 0), pct(P.sig, 0) + ' a year');
      outs.days.textContent = put(el.days, P.days + (P.days === 1 ? ' day' : ' days'), P.days + ' days');
      outs.width.textContent = put(el.width, wTxt, 'plus or minus ' + pct(P.w, 1));
      goal = solve(P.sig, P.days, P.w);
      var one = Math.exp(P.sig * Math.sqrt(P.days / YEAR)) - 1;
      fit.classList.toggle('is-set', Math.abs(P.w - clamp(one, W_MIN, W_MAX)) < 0.0015);
      if (k && k.reduced) { ease(1); k.redraw(); }
    }
    function stats() {
      stat.inside.textContent = pct(shown.inside, 0);
      stat.eff.textContent = shown.eff.toFixed(shown.eff < 20 ? 1 : 0) + '×';
      stat.fees.textContent = shown.fees.toFixed(shown.fees < 20 ? 1 : 0) + '×';
      stat.recentre.textContent = shown.recentre < 0.05 ? '<0.1' : shown.recentre.toFixed(shown.recentre < 10 ? 1 : 0);
      stat.loss.textContent = '−' + pct(-shown.loss, 1);
    }
    function ease(q) {
      S.sig += (P.sig - S.sig) * q; S.days += (P.days - S.days) * q;
      S.a += (Math.log(1 + P.w) - S.a) * q;
      // the axis follows volatility only partly, so a wilder market still looks wider
      var sd = P.sig * Math.sqrt(P.days / YEAR), a = Math.log(1 + P.w);
      var L = held ? Math.max(held, a * 1.1) : Math.max(0.045 + 2.2 * sd, a * 1.3);
      S.Lm += (L - S.Lm) * q;
      for (var n in shown) shown[n] += (goal[n] - shown[n]) * Math.min(1, q * 1.4);
      stats();
    }

    /* ---------- picture ---------- */
    var M = 0, TAIL = 46, cols = 0, rows = 0, histN = 0, cw = 6, rh = 9, x0 = 0, x1 = 0, hx = 0, cy = 0, hh = 0, axisX = 0;
    var Z = null, cyc = null, ph = null, R = null, len = null, flash = null, rnd = C.rng(97);
    function walk(i) {
      var o = i * (cols + 1), s = 1 / Math.sqrt(cols), z = 0;
      Z[o] = 0;
      for (var c = 1; c <= cols; c++) { z += C.gauss(rnd) * s; Z[o + c] = z; }
    }
    var k = K.Engine(canvas, {
      eventTarget: canvas, drag: false,
      intro: { from: 'left', dur: 0.9, spread: 0.5 }, margin: '0px 0px -12% 0px',
      hover: { r: 84, push: 26 }, burst: 0.7, batch: true,
      build: function (k) {
        var D = k.dpr, narrow = k.cssW < 640, A = k.font(narrow ? 7.4 : 8.8);
        cw = A.adv * 1.08; rh = A.ch * 0.82;
        x0 = (narrow ? 12 : 22) * D; axisX = k.W - (narrow ? 10 : 18) * D;
        hx = Math.round(k.W * (narrow ? 0.66 : 0.755)); x1 = hx - 14 * D;
        var top = 16 * D, bot = 34 * D;
        cy = top + (k.H - top - bot) / 2; hh = (k.H - top - bot) / 2;
        cols = Math.floor((x1 - x0) / cw); rows = Math.floor(hh * 2 / rh);
        histN = Math.floor((axisX - (narrow ? 44 : 58) * D - hx) / cw);
        M = narrow ? 26 : Math.round(clamp(k.cssW / 21, 34, 62)); TAIL = narrow ? 30 : 46;
        Z = new Float32Array(M * (cols + 1)); cyc = new Int32Array(M).fill(-1); ph = new Float32Array(M);
        len = new Float32Array(rows); flash = new Float32Array(rows);
        R = new Float32Array(3000); for (var i = 0; i < R.length; i++) R[i] = rnd();
        for (i = 0; i < M; i++) { ph[i] = frac(i * 0.6180339 + 0.13); walk(i); }
      },
      step: function (k) { ease(Math.min(1, k.dt * 7)); },
      draw: function (k) {
        var D = k.dpr, x = k.ctx, t = k.reduced ? 0 : k.t, sd = S.sig * Math.sqrt(S.days / YEAR), a = S.a, Lm = S.Lm, i, c, j, fx;
        var on = k.reduced ? 1 : clamp((k.t - k.introT0 - 0.2) / 0.7, 0, 1), yU = cy - a / Lm * hh, yD = cy + a / Lm * hh;
        if (on < 1) on = on * on * (3 - 2 * on);

        // bracket: the band where the position earns
        x.globalAlpha = on;
        x.fillStyle = 'rgba(227,36,63,.07)'; x.fillRect(0, yU, k.W, yD - yU);
        x.fillStyle = 'rgba(255,90,112,.85)';
        x.fillRect(0, Math.round(yU), k.W * on, Math.max(1, Math.round(D))); x.fillRect(0, Math.round(yD), k.W * on, Math.max(1, Math.round(D)));
        // axes
        x.font = '500 ' + 9.5 * D + 'px ' + MONO; x.textBaseline = 'middle'; x.textAlign = 'right';
        var span = P0 * (Math.exp(Lm) - Math.exp(-Lm)), st = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].filter(function (s) { return span / s <= 11; })[0] || 2000;
        for (var pr = Math.ceil(P0 * Math.exp(-Lm) / st) * st; pr < P0 * Math.exp(Lm); pr += st) {
          var gy = cy - Math.log(pr / P0) / Lm * hh;
          x.fillStyle = 'rgba(255,255,255,.04)'; x.fillRect(0, Math.round(gy), axisX - 50 * D, 1);
          if (Math.abs(gy - yU) < 15 * D || Math.abs(gy - yD) < 15 * D) continue;
          x.fillStyle = 'rgba(166,166,174,.7)'; x.fillText(C.fmt(pr, 0), axisX, gy);
        }
        x.textBaseline = 'alphabetic'; x.fillStyle = 'rgba(166,166,174,.75)';
        var nT = k.cssW < 640 ? 2 : Math.min(7, Math.max(2, Math.round(P.days)));
        for (i = 0; i <= nT; i++) {
          x.textAlign = i === 0 ? 'left' : i === nT ? 'right' : 'center';
          var d = P.days * i / nT, lbl = i === 0 ? 'NOW' : 'DAY ' + (Math.abs(d - Math.round(d)) < 0.05 ? Math.round(d) : d.toFixed(1));
          x.fillText(lbl, x0 + (x1 - x0) * i / nT, k.H - 12 * D);
        }
        x.textAlign = 'left'; x.fillText('AT HORIZON', hx, k.H - 12 * D);
        x.globalAlpha = 1;

        // the volatility cone, one and two sigma
        for (j = 1; j <= 2; j++) for (c = 2; c <= cols; c += 3) {
          var e = j * sd * Math.sqrt(c / cols) / Lm * hh;
          for (var sg = -1; sg <= 1; sg += 2) {
            if (e > hh) continue;
            fx = k.place(x0 + c * cw, cy + sg * e, 1, c / cols * 0.7, R[c], R[c + 200], R[c + 400]);
            if (!fx.skip) k.glyph(DOT, K.NEUTRAL, (j === 1 ? 0.62 : 0.4) + fx.v, fx.x, fx.y, 1, fx.a * 0.8);
          }
        }

        // price paths
        var per = cols + TAIL, sp = cols / 5.2;
        for (i = 0; i < M; i++) {
          var o = i * (cols + 1), u = t * sp / per + ph[i], ci = Math.floor(u), head = frac(u) * per;
          if (k.reduced) { head = cols; }
          else if (ci !== cyc[i]) { if (cyc[i] >= 0) walk(i); cyc[i] = ci; }
          var c0 = Math.max(1, Math.ceil(head - (k.reduced ? cols : TAIL))), c1 = Math.min(cols, Math.floor(head)), tok = 0, tokAt = -9;
          if (k.reduced && i % 2) continue;
          for (c = c0; c <= c1; c++) {
            if (c % 5 === 4) continue;
            var l = sd * Z[o + c] - sd * sd / 2 * c / cols, y = cy - l / Lm * hh;
            if (y < 4 * D || y > cy + hh + 4 * D) continue;
            var ts = c - c % 5; if (ts !== tokAt) { tokAt = ts; tok = Math.round(P0 * Math.exp(sd * Z[o + ts])); }
            var g = 1 + Math.floor(tok / [1000, 100, 10, 1][c % 5]) % 10;
            var f = k.reduced ? 0.35 : 1 - (head - c) / TAIL, inR = Math.abs(l) <= a, id = (i * 37 + c * 3) % 2900;
            fx = k.place(x0 + c * cw, y, 1, c / cols * 0.5, R[id], R[id + 1], R[id + 2]);
            if (fx.skip) continue;
            if (fx.scr) g = k.scrambled(id, 3);
            var hot = !k.reduced && head - c < 1.6 && head <= cols + 1;
            if (inR) k.glyph(g, K.CHERRY, hot ? 1.05 : 0.3 + 0.62 * f * f + fx.v, fx.x, fx.y, 1, fx.a * Math.min(1, 0.12 + f * 1.3));
            else k.glyph(g, K.NEUTRAL, hot ? 0.95 : 0.16 + 0.4 * f * f + fx.v, fx.x, fx.y, 1, fx.a * Math.min(1, 0.05 + f));
          }
          // landed: the row it ends on lights up
          if (!k.reduced && head > cols && head - cols < sp * k.dt * 1.5 + 0.01) {
            var le = sd * Z[o + cols] - sd * sd / 2, rj = Math.floor((cy + hh - (cy - le / Lm * hh)) / rh);
            if (rj >= 0 && rj < rows) flash[rj] = 1;
          }
        }

        // where the paths end: the distribution at the horizon, one row of digits per price step
        var peak = Math.pow(clamp(Lm / (3.1 * sd), 0.2, 1), 0.7) * histN;
        for (j = 0; j < rows; j++) {
          var ry = cy + hh - (j + 0.5) * rh, rl = (cy - ry) / hh * Lm, zz = (rl + sd * sd / 2) / sd;
          var want = peak * Math.exp(-zz * zz / 2);
          len[j] += (want - len[j]) * (k.reduced ? 1 : Math.min(1, k.dt * 9)); flash[j] *= Math.pow(0.02, k.dt || 0.016);
          var ins = Math.abs(rl) <= a, digits = String(Math.round(P0 * Math.exp(rl))), nn = len[j] + flash[j] * 1.5;
          if (nn < 0.35) continue;
          for (c = 0; c < nn; c++) {
            if (c % 5 === 4) continue;
            var id2 = (j * 61 + c * 3) % 2900, tip = c + 1 >= nn;
            fx = k.place(hx + (c + 0.5) * cw, ry, Math.min(1, nn - c), 0.75 + 0.25 * c / histN, R[id2], R[id2 + 1], R[id2 + 2]);
            if (fx.skip) continue;
            var gg = fx.scr ? k.scrambled(id2, 7) : 1 + (+digits[c % 5] || 0);
            k.glyph(gg, ins ? K.CHERRY : K.NEUTRAL, (ins ? 0.5 : 0.24) + (tip ? 0.24 : 0) + flash[j] * 0.4 + fx.v, fx.x, fx.y, 1, fx.a);
          }
        }

        // price tags on the brackets, and what each side of the line means
        k.flush();
        tag(k, yU, P0 * Math.exp(a), on); tag(k, yD, P0 * Math.exp(-a), on);
        x.globalAlpha = on; x.textAlign = 'left'; x.font = '500 ' + 9 * D + 'px ' + MONO;
        if (yU > 30 * D) { x.fillStyle = 'rgba(166,166,174,.8)'; x.textBaseline = 'bottom'; x.fillText(k.cssW < 520 ? 'IDLE' : 'OUT OF RANGE · IDLE', x0, yU - 6 * D); }
        if (yD - yU > 74 * D) { x.fillStyle = '#ff8c9c'; x.textBaseline = 'top'; x.fillText(k.cssW < 520 ? 'EARNING' : 'IN RANGE · EARNING', x0, yU + 8 * D); }
        x.globalAlpha = 1;
        var gx = (hx - 7 * D) / D;
        if (grips[0]) grips[0].style.transform = 'translate3d(' + gx + 'px,' + (yU / D).toFixed(2) + 'px,0) translate(-50%,-50%)';
        if (grips[1]) grips[1].style.transform = 'translate3d(' + gx + 'px,' + (yD / D).toFixed(2) + 'px,0) translate(-50%,-50%)';
      }
    });
    function tag(k, y, price, on) {
      var x = k.ctx, D = k.dpr, s = C.fmt(price, 0);
      x.globalAlpha = on; x.font = '500 ' + 10 * D + 'px ' + MONO; x.textAlign = 'right'; x.textBaseline = 'middle';
      var w = x.measureText(s).width + 12 * D;
      x.fillStyle = '#e3243f'; x.fillRect(Math.round(axisX - w + 6 * D), Math.round(y - 9 * D), Math.round(w), Math.round(18 * D));
      x.fillStyle = '#fff'; x.fillText(s, axisX, y + 0.5 * D);
      x.globalAlpha = 1;
    }

    /* ---------- controls ---------- */
    ['vol', 'days', 'width'].forEach(function (n) { el[n].addEventListener('input', read); });
    grips.forEach(function (g) {
      g.addEventListener('pointerdown', function (e) {
        e.preventDefault(); g.setPointerCapture(e.pointerId); held = S.Lm; root.classList.add('is-held');
        function move(ev) {
          var r = canvas.getBoundingClientRect(), y = (ev.clientY - r.top) * k.dpr;
          setWidth(Math.exp(Math.abs(cy - y) / hh * S.Lm) - 1);
        }
        function up() { held = 0; root.classList.remove('is-held'); g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); sync(); }
        g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
      });
    });
    fit.addEventListener('click', function () { setWidth(Math.exp(P.sig * Math.sqrt(P.days / YEAR)) - 1); });
    el.width.value = sliderOf(P.w);
    read(); ease(1);
    return k;
  }
  RangeLab.solve = solve;
  C.RangeLab = RangeLab;
})();
