/*
 * Approach diagram: the wireframe edition of the metaphor.
 *
 * One price stroke (ETH/USDC, illustrative) runs through a volatility band
 * and a series of managed liquidity ranges that re-centre when price drifts
 * toward an edge. Downside legs get hedge markers. At the top of the move the
 * same stroke keeps going and traces the cherry: fruit, stems, leaf.
 *
 * Desktop: progress is scrubbed by scroll (section is pinned).
 * Mobile / no pin: progress plays once when the diagram comes into view.
 */
(function () {
  'use strict';
  var C = window.Cherry;
  var MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

  /* ---------- deterministic simulation ---------- */
  function simulate() {
    var r = C.rng(4242), n = 240, price = new Float64Array(n + 1);
    var A = [[0, 2980], [0.14, 2918], [0.3, 3015], [0.42, 2981], [0.58, 3152], [0.7, 3104], [0.86, 3291], [1, 3418.6]];
    for (var s = 0; s < A.length - 1; s++) {
      var i0 = Math.round(A[s][0] * n), i1 = Math.round(A[s + 1][0] * n), len = i1 - i0, w = [0];
      for (var k = 1; k <= len; k++) w.push(w[k - 1] + C.gauss(r) * (0.6 + r() * 0.9));
      for (k = 0; k <= len; k++) {
        var f = k / len, e = f * f * (3 - 2 * f);
        price[i0 + k] = A[s][1] + (A[s + 1][1] - A[s][1]) * e + (w[k] - f * w[len]) * 4.2;
      }
    }
    // realised volatility (rolling abs log-returns, smoothed)
    var vol = new Float64Array(n + 1), acc = 0.004;
    for (var i = 1; i <= n; i++) {
      var ret = Math.abs(Math.log(price[i] / price[i - 1]));
      acc = acc * 0.9 + ret * 0.1;
      vol[i] = acc;
    }
    vol[0] = vol[1];
    // managed ranges: re-centre when price reaches the outer 15% of the bracket
    var ranges = [], rebal = [], hedges = [], fees = new Float64Array(n + 1);
    function width(i) { return price[i] * clamp(vol[i] * 7.5, 0.012, 0.034); }
    var cur = { i0: 0, i1: n, c: price[0], h: width(0) };
    var feeAcc = 0;
    for (i = 1; i <= n; i++) {
      var lo = cur.c - cur.h, hi = cur.c + cur.h, pos = (price[i] - lo) / (hi - lo);
      if (pos > 0.85 || pos < 0.15 || (i - cur.i0 > 60)) {
        cur.i1 = i; ranges.push(cur);
        rebal.push(i);
        cur = { i0: i, i1: n, c: price[i], h: width(i) };
        lo = cur.c - cur.h; hi = cur.c + cur.h;
      }
      if (price[i] >= lo && price[i] <= hi) feeAcc += 0.00042 * (1 + vol[i] * 90) * (0.026 / (cur.h / price[i] + 0.01));
      fees[i] = feeAcc;
      if (i > 10 && price[i] / price[i - 10] < 0.982 && (!hedges.length || i - hedges[hedges.length - 1] > 18)) hedges.push(i);
    }
    cur.i1 = n; ranges.push(cur);
    return { n: n, price: price, vol: vol, ranges: ranges, rebal: rebal, hedges: hedges, fees: fees };
  }

  function Approach(section) {
    var canvas = section.querySelector('[data-approach-canvas]');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var out = {
      price: section.querySelector('[data-r-price]'),
      range: section.querySelector('[data-r-range]'),
      fees: section.querySelector('[data-r-fees]')
    };
    var phases = Array.prototype.slice.call(section.querySelectorAll('[data-phase]'));
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var pinMq = matchMedia('(min-width: 901px)');

    var S = simulate(), N = S.n;
    var pMin = Infinity, pMax = -Infinity;
    for (var i = 0; i <= N; i++) {
      var w = S.price[i] * clamp(S.vol[i] * 7.5, 0.012, 0.034);
      pMin = Math.min(pMin, S.price[i] - w); pMax = Math.max(pMax, S.price[i]);
    }

    var dpr = 1, cw = 0, ch = 0, L = {}, pts = [], lens = [], seriesEnd = 0, total = 0, ghost = [];
    var shown = 0, playT0 = -1, running = false, raf = 0, visible = false, mark = null;

    function priceToY(p) { return L.yLo + (p - L.pLo) / (L.pHi - L.pLo) * (L.yHi - L.yLo); }
    function yToPrice(y) { return L.pLo + (y - L.yLo) / (L.yHi - L.yLo) * (L.pHi - L.pLo); }
    function xAt(i) { return L.x0 + (L.xP - L.x0) * (i / N); }

    function layout() {
      var f = C.fit(canvas);
      cw = Math.max(1, f.w); ch = Math.max(1, f.h); dpr = f.dpr;
      canvas.width = f.W; canvas.height = f.H;
      var narrow = cw < 560;
      L.x0 = cw * 0.05;
      L.xP = cw * (narrow ? 0.56 : 0.64);
      L.axisX = cw - 14;
      L.bottom = ch - 34;
      L.pLo = pMin; L.pHi = pMax;
      L.yLo = L.bottom - 8; L.yHi = ch * (narrow ? 0.56 : 0.5);
      var rA = Math.min(ch * 0.1, (cw - L.xP) * 0.17);
      // the leaf ends 3.44 radii after the price line: on a phone the drawing moves left, so that its tip stops short of the price tag
      L.xP = Math.min(L.xP, cw - 83 - rA * 3.44);
      L.days = (L.xP - L.x0) / 6 < 26 ? 10 : 5;
      pts = [];
      for (var k = 0; k <= N; k++) pts.push([xAt(k), priceToY(S.price[k])]);
      var P = pts[N];
      var A = [P[0] + rA * 0.7071, P[1] - rA * 0.7071];
      var rB = rA * 0.92;
      var B = [A[0] + rA + rB + rA * 0.2, A[1] + rA * 0.24];
      var J = [A[0] + (B[0] - A[0]) * 0.6, A[1] - rA * 2.5];
      seriesEnd = pts.length;
      var cherry = [];
      ellipse(cherry, A, rA, Math.PI * 0.75, Math.PI * 3.5, 110);
      cubic(cherry, [A[0], A[1] - rA * 0.86], [A[0] + rA * 0.08, A[1] - rA * 1.6], [J[0] - rA * 0.55, J[1] + rA * 0.6], J, 28);
      cubic(cherry, J, [J[0] + rA * 0.3, J[1] + rA * 0.62], [B[0] - rA * 0.05, B[1] - rB * 1.65], [B[0], B[1] - rB * 0.86], 28);
      ellipse(cherry, B, rB, Math.PI * 1.5, Math.PI * 3.5, 96);
      cubic(cherry, [B[0], B[1] - rB * 0.86], [B[0] - rA * 0.05, B[1] - rB * 1.65], [J[0] + rA * 0.3, J[1] + rA * 0.62], J, 28);
      leaf(cherry, J, rA);
      for (k = 0; k < cherry.length; k++) pts.push(cherry[k]);
      ghost = cherry;
      lens = [0];
      for (k = 1; k < pts.length; k++) lens.push(lens[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      total = lens[lens.length - 1];
      mark = freeSpot();
      draw(shown);
    }
    // the RE-CENTRE label goes to the first event with room for it, clear of the price line and the brackets
    function freeSpot() {
      var w = 62, h = 12, best = null;
      for (var q = 1; q < S.ranges.length; q++) {
        var g = S.ranges[q], x = xAt(g.i0) + 6;
        for (var side = 0; side < 2; side++) {
          var y = side ? priceToY(g.c - g.h) + 6 : priceToY(g.c + g.h) - 6, y0 = side ? y : y - h, y1 = y0 + h, clash = 0;
          for (var i = 0; i <= N; i++) if (pts[i][0] > x - 4 && pts[i][0] < x + w && pts[i][1] > y0 - 4 && pts[i][1] < y1 + 4) clash++;
          S.ranges.forEach(function (o) {
            if (xAt(o.i1) < x || xAt(o.i0) > x + w) return;
            [priceToY(o.c + o.h), priceToY(o.c - o.h)].forEach(function (ly) { if (ly > y0 - 2 && ly < y1 + 2) clash++; });
          });
          if (!best || clash < best.clash) best = { x: x, y: y, i: g.i0, below: !!side, clash: clash };
          if (!clash) return best;
        }
      }
      return best;
    }
    function ellipse(o, c, r, a0, a1, steps) {
      for (var k = 0; k <= steps; k++) {
        var a = a0 + (a1 - a0) * (k / steps);
        var near = Math.abs(Math.sin((a - Math.PI * 1.5) / 2)), dip = near < 0.13 ? r * 0.1 * (1 - near / 0.13) : 0;
        o.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * 0.96 + dip]);
      }
    }
    function cubic(o, p0, p1, p2, p3, steps) {
      for (var k = 1; k <= steps; k++) {
        var t = k / steps, u = 1 - t;
        o.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
                u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
      }
    }
    function leaf(o, J, rA) {
      var ang = -0.5, D = [Math.cos(ang), Math.sin(ang)], Nn = [-D[1], D[0]], len = rA * 1.7, w = rA * 0.46;
      function hw(u) { return u <= 0 || u >= 1 ? 0 : w * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.85); }
      var k, u;
      for (k = 1; k <= 28; k++) { u = k / 28; o.push([J[0] + D[0] * u * len + Nn[0] * hw(u), J[1] + D[1] * u * len + Nn[1] * hw(u)]); }
      for (k = 27; k >= 0; k--) { u = k / 28; o.push([J[0] + D[0] * u * len - Nn[0] * hw(u), J[1] + D[1] * u * len - Nn[1] * hw(u)]); }
      for (k = 1; k <= 28; k++) { u = k / 28; o.push([J[0] + D[0] * u * len * 0.98, J[1] + D[1] * u * len * 0.98]); }
    }

    function scrollProgress() {
      // the last screen of the section is spent under the next one, sliding over it
      var r = section.getBoundingClientRect(), span = r.height - window.innerHeight * (C.Flow && C.Flow.on ? 2 : 1);
      if (span <= 0) return 1;
      return clamp(-r.top / span, 0, 1);
    }

    function draw(p) {
      if (!pts.length) return;
      var drawP = reduced ? 1 : ss(0.02, 0.94, p);
      var seriesLen = lens[seriesEnd - 1];
      var target = drawP < 0.66 ? (drawP / 0.66) * seriesLen : seriesLen + ((drawP - 0.66) / 0.34) * (total - seriesLen);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      ctx.lineWidth = 1;

      // head position
      var hi = 1;
      while (hi < pts.length && lens[hi] < target) hi++;
      var hx, hy;
      if (hi >= pts.length) { hi = pts.length - 1; hx = pts[hi][0]; hy = pts[hi][1]; }
      else {
        var f = (target - lens[hi - 1]) / (lens[hi] - lens[hi - 1] || 1);
        hx = pts[hi - 1][0] + (pts[hi][0] - pts[hi - 1][0]) * f;
        hy = pts[hi - 1][1] + (pts[hi][1] - pts[hi - 1][1]) * f;
      }
      var inSeries = hi < seriesEnd;
      var idx = inSeries ? Math.max(0, hi - 1) : N;

      // grid + price axis
      ctx.font = '500 10px ' + MONO;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      // keep axis labels at least ~24px apart
      var ppp = (L.yLo - L.yHi) / (L.pHi - L.pLo);
      var step = [25, 50, 100, 200, 250, 500, 1000].filter(function (s) { return s * ppp >= 24; })[0] || 1000;
      for (var pr = Math.ceil(L.pLo / step) * step; pr <= yToPrice(ch * 0.04); pr += step) {
        var gy = Math.round(priceToY(pr)) + 0.5;
        if (gy > L.bottom || gy < 14) continue;
        ctx.strokeStyle = 'rgba(255,255,255,0.045)';
        ctx.beginPath(); ctx.moveTo(L.x0, gy); ctx.lineTo(L.axisX - 52, gy); ctx.stroke();
        // the price tag rides over the axis: the figure under it fades out of the way
        var clear = Math.min(1, Math.max(0, (Math.abs(gy - hy) - 9) / 8));
        ctx.fillStyle = 'rgba(166,166,174,' + (0.65 * clear).toFixed(3) + ')';
        ctx.fillText(C.fmt(pr, 0), L.axisX, gy);
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (var d = 0; d <= 30; d += 5) {
        var gx = Math.round(xAt(d / 30 * N)) + 0.5;
        ctx.strokeStyle = 'rgba(255,255,255,0.035)';
        ctx.beginPath(); ctx.moveTo(gx, L.yHi - 24); ctx.lineTo(gx, L.bottom); ctx.stroke();
        ctx.fillStyle = 'rgba(166,166,174,0.65)';
        if (d % L.days === 0) ctx.fillText('D' + String(Math.max(1, d)).padStart(2, '0'), gx, L.bottom + 12);
      }

      // ghost of the finished cherry
      ctx.setLineDash([2, 6]);
      ctx.strokeStyle = 'rgba(227,36,63,' + (0.18 * (1 - ss(0.62, 1, drawP))).toFixed(3) + ')';
      ctx.beginPath();
      for (var g = 0; g < ghost.length; g++) { if (g === 0) ctx.moveTo(ghost[g][0], ghost[g][1]); else ctx.lineTo(ghost[g][0], ghost[g][1]); }
      ctx.stroke();
      ctx.setLineDash([]);

      var last = Math.min(idx, N);
      // 1. volatility priced: sigma band around price
      if (last > 1) {
        ctx.fillStyle = 'rgba(227,36,63,0.08)';
        ctx.beginPath();
        for (var a = 0; a <= last; a++) { var bw = S.price[a] * clamp(S.vol[a] * 7.5, 0.012, 0.034) * 0.85; ctx.lineTo(xAt(a), priceToY(S.price[a] + bw)); }
        for (a = last; a >= 0; a--) { var bw2 = S.price[a] * clamp(S.vol[a] * 7.5, 0.012, 0.034) * 0.85; ctx.lineTo(xAt(a), priceToY(S.price[a] - bw2)); }
        ctx.closePath(); ctx.fill();
      }
      // 2. ranges managed: brackets + re-centring events
      var rangeA = ss(0.12, 0.3, drawP), activeRange = null, rebalCount = 0;
      if (rangeA > 0) {
        for (var q = 0; q < S.ranges.length; q++) {
          var R = S.ranges[q];
          if (R.i0 > last) break;
          var x0 = xAt(R.i0), x1 = xAt(Math.min(R.i1, last)), yT = priceToY(R.c + R.h), yB = priceToY(R.c - R.h);
          ctx.globalAlpha = rangeA;
          ctx.fillStyle = 'rgba(242,240,241,0.045)';
          ctx.fillRect(x0, yT, Math.max(0, x1 - x0), yB - yT);
          ctx.strokeStyle = 'rgba(242,240,241,0.42)';
          ctx.beginPath(); ctx.moveTo(x0, yT); ctx.lineTo(x1, yT); ctx.moveTo(x0, yB); ctx.lineTo(x1, yB); ctx.stroke();
          if (q > 0) {
            rebalCount++;
            ctx.strokeStyle = 'rgba(255,61,90,0.85)';
            ctx.beginPath(); ctx.moveTo(x0 + 0.5, yT - 4); ctx.lineTo(x0 + 0.5, yB + 4); ctx.stroke();
          }
          activeRange = R;
        }
        ctx.globalAlpha = 1;
        if (mark && mark.i <= last) label(mark.x, mark.y, 'RE-CENTRE', rangeA, 'left', mark.below);
      }
      // 3. exposure hedged: markers on downside legs
      var hedgeA = ss(0.34, 0.5, drawP);
      if (hedgeA > 0) {
        for (var hI = 0; hI < S.hedges.length; hI++) {
          var hj = S.hedges[hI];
          if (hj > last) break;
          var mx = xAt(hj), my = priceToY(S.price[hj]) + 16;
          ctx.globalAlpha = hedgeA;
          ctx.fillStyle = '#131416'; ctx.strokeStyle = '#ff8c9c';
          ctx.beginPath(); ctx.moveTo(mx, my - 4.5); ctx.lineTo(mx + 4.5, my); ctx.lineTo(mx, my + 4.5); ctx.lineTo(mx - 4.5, my); ctx.closePath(); ctx.fill(); ctx.stroke();
          if (hI === 0) label(mx, my + 9, 'HEDGE', hedgeA, 'center', true);
        }
        ctx.globalAlpha = 1;
      }

      // the stroke
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      var sg = ctx.createLinearGradient(L.x0, 0, L.xP, 0);
      sg.addColorStop(0, 'rgba(242,240,241,0.92)'); sg.addColorStop(1, '#ff3d5a');
      ctx.strokeStyle = sg; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (var s2 = 1; s2 < Math.min(hi, seriesEnd); s2++) ctx.lineTo(pts[s2][0], pts[s2][1]);
      if (inSeries) ctx.lineTo(hx, hy);
      ctx.stroke();
      if (!inSeries) {
        ctx.strokeStyle = '#ff3d5a'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(pts[seriesEnd - 1][0], pts[seriesEnd - 1][1]);
        for (var c2 = seriesEnd; c2 < hi; c2++) ctx.lineTo(pts[c2][0], pts[c2][1]);
        ctx.lineTo(hx, hy); ctx.stroke();
      }

      // head + guide + axis tag
      var price = inSeries ? S.price[idx] : yToPrice(hy);
      ctx.setLineDash([3, 5]); ctx.strokeStyle = 'rgba(242,240,241,0.26)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx + 8, hy); ctx.lineTo(L.axisX - 58, hy); ctx.stroke();
      ctx.setLineDash([]);
      var tag = C.fmt(price, 2);
      ctx.font = '500 10px ' + MONO; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      var tw = ctx.measureText(tag).width + 14;
      ctx.fillStyle = '#e3243f'; pill(L.axisX - tw + 7, hy - 10, tw, 20, 10); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(tag, L.axisX, hy + 0.5);
      ctx.beginPath(); ctx.arc(hx, hy, 3.2, 0, 6.2832); ctx.fill();
      var pulse = (performance.now() / 1000 * 1.1) % 1;
      ctx.strokeStyle = 'rgba(255,61,90,' + ((1 - pulse) * 0.6).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(hx, hy, 4 + pulse * 12, 0, 6.2832); ctx.stroke();

      var done = ss(0.985, 1, target / total);
      if (done > 0) label(hx - 12, hy - 8, 'TOP OF THE MOVE', done, 'right', false, '#ff8c9c');

      // readout + phases
      if (out.price) out.price.textContent = C.fmt(price, 2);
      if (out.range) out.range.textContent = activeRange && rangeA > 0.5 ? C.fmt(activeRange.c - activeRange.h, 0) + '-' + C.fmt(activeRange.c + activeRange.h, 0) : '-';
      if (out.fees) out.fees.textContent = '+' + (S.fees[last] * 100).toFixed(2) + '%';
      var ph = drawP < 0.24 ? 0 : drawP < 0.48 ? 1 : drawP < 0.98 ? 2 : 3;
      phases.forEach(function (el, k) { el.classList.toggle('is-active', k === ph || (ph === 3 && k === 2)); el.classList.toggle('is-done', k < ph); });
    }

    function label(x, y, text, alpha, align, below, color) {
      ctx.globalAlpha = alpha;
      ctx.font = '500 9.5px ' + MONO;
      ctx.fillStyle = color || 'rgba(242,240,241,0.72)';
      ctx.textAlign = align || 'left';
      ctx.textBaseline = below ? 'top' : 'bottom';
      ctx.fillText(text, x, y);
      ctx.globalAlpha = 1;
    }
    function pill(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
      ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
      ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
      ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
    }

    function frame(now) {
      raf = 0;
      if (!running) return;
      var p;
      if (pinMq.matches && !reduced) p = scrollProgress();
      else { if (playT0 < 0) playT0 = now; p = reduced ? 1 : Math.min(1, (now - playT0) / 7000); }
      shown += (p - shown) * (reduced ? 1 : 0.14);
      if (Math.abs(p - shown) < 0.0002) shown = p;
      draw(shown);
      raf = requestAnimationFrame(frame);
    }
    var covered = false;
    if (C.Flow) C.Flow.cover(canvas, function (c) { covered = c; sync(); });
    function sync() {
      var should = visible && !covered && !document.hidden;
      if (should && !running) { running = true; raf = requestAnimationFrame(frame); }
      else if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; sync(); }, { rootMargin: '160px' }).observe(section);
    document.addEventListener('visibilitychange', sync);
    var rs = 0;
    new ResizeObserver(function () { clearTimeout(rs); rs = setTimeout(layout, 100); }).observe(canvas);
    C.keepFit(canvas, layout);
    layout();
    if (document.fonts && document.fonts.load) document.fonts.load('500 10px "Geist Mono"').then(function () { layout(); }, function () {});
  }

  C.Approach = Approach;
})();
