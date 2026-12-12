/*
 * Cherry app charts: theme-aware canvas line charts, sparklines and the
 * price-vs-range chart. Colours are read from CSS custom properties, so the
 * charts follow the light / dark theme ('cherry:theme' event redraws them).
 */
(function () {
  'use strict';
  var C = window.Cherry, A = C.app;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  var HOUR = 36e5, DAY = 864e5;

  function theme() {
    var cs = getComputedStyle(document.documentElement);
    var ink = (cs.getPropertyValue('--chart-ink') || '242, 240, 241').trim();
    return {
      ink: function (a) { return 'rgba(' + ink + ',' + a + ')'; },
      cherry: '#e3243f', soft: (cs.getPropertyValue('--cherry-soft') || '#ff8c9c').trim(),
      plate: (cs.getPropertyValue('--bg-2') || '#17181b').trim(),
      ok: (cs.getPropertyValue('--ok-text') || '#6ee7a0').trim()
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // canvas host: DPR sizing, resize, theme redraws, pointer tracking, reveal on first view
  function host(canvas, draw) {
    var ctx = canvas.getContext('2d'), dpr = 1, W = 0, H = 0, ptr = null, reveal = reduced ? 1 : 0, raf = 0, shown = false;
    function paint() {
      if (W < 2 || H < 2) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      draw(ctx, W, H, theme(), ptr, reveal);
    }
    function size() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width; H = r.height;
      canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
      paint();
    }
    function animate() {
      var t0 = performance.now();
      (function step(now) {
        reveal = Math.min(1, (now - t0) / 1100);
        reveal = 1 - Math.pow(1 - reveal, 3);
        paint();
        if (reveal < 1) raf = requestAnimationFrame(step);
      })(t0);
    }
    new ResizeObserver(function () { size(); }).observe(canvas);
    new IntersectionObserver(function (es) {
      if (es[0].isIntersecting && !shown) { shown = true; if (!reduced) animate(); }
    }, { threshold: 0.2 }).observe(canvas);
    canvas.addEventListener('pointermove', function (e) { var r = canvas.getBoundingClientRect(); ptr = { x: e.clientX - r.left, y: e.clientY - r.top }; paint(); });
    canvas.addEventListener('pointerleave', function () { ptr = null; paint(); });
    document.addEventListener('cherry:theme', paint);
    var fontsP = document.fonts && document.fonts.load ? document.fonts.load('500 10px "Geist Mono"') : Promise.resolve();
    fontsP.then(size, size);
    return { paint: paint, replay: function () { if (reduced) { paint(); return; } cancelAnimationFrame(raf); reveal = 0.3; animate(); } };
  }

  function label(ctx, text, x, y, o) {
    o = o || {};
    ctx.font = (o.w || 500) + ' ' + (o.size || 10) + 'px ' + MONO;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = 'alphabetic';
    if (o.plate) {
      var w = ctx.measureText(text).width, h = (o.size || 10) + 9;
      var bx = o.align === 'center' ? x - w / 2 - 7 : o.align === 'right' ? x - w - 7 : x - 7;
      ctx.fillStyle = o.plate; ctx.fillRect(bx, y - h + 5, w + 14, h);
      if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, y - h + 5.5, w + 13, h - 1); }
    }
    ctx.fillStyle = o.color;
    ctx.fillText(text, x, y);
  }
  function niceTicks(lo, hi, n) {
    var span = hi - lo || 1, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = span / n / step;
    step *= err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1;
    var out = [];
    for (var v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(v);
    return out;
  }
  function windowed(series, view) {
    if (!series.length) return series;
    var end = series[series.length - 1].t;
    var from = view === '7D' ? end - 7 * DAY : view === '30D' ? end - 30 * DAY : series[0].t;
    return series.filter(function (d) { return d.t >= from; });
  }

  /* ---------- line chart with period views and hover readout ---------- */
  function line(canvas, o) {
    var view = o.view || '30D';
    var h = host(canvas, function (ctx, W, H, th, ptr, rev) {
      var data = windowed(o.series(), view);
      if (data.length < 2) return;
      var padT = 16, padB = 28, padL = o.padL || 62, padR = 14, pw = W - padL - padR, ph = H - padT - padB;
      var lo = Infinity, hi = -Infinity;
      data.forEach(function (d) { if (d.v < lo) lo = d.v; if (d.v > hi) hi = d.v; });
      var pad = (hi - lo) * 0.14 || Math.abs(hi) * 0.01 || 1; lo -= pad; hi += pad;
      var t0 = data[0].t, t1 = data[data.length - 1].t;
      function x(t) { return padL + (t - t0) / (t1 - t0) * pw; }
      function y(v) { return padT + (1 - (v - lo) / (hi - lo)) * ph; }
      ctx.lineWidth = 1;
      niceTicks(lo, hi, 3).forEach(function (v) {
        ctx.strokeStyle = th.ink(0.07); ctx.beginPath(); ctx.moveTo(padL, y(v) + 0.5); ctx.lineTo(W - padR, y(v) + 0.5); ctx.stroke();
        label(ctx, o.fmtY(v), padL - 10, y(v) + 3, { align: 'right', color: th.ink(0.42), size: 9.5 });
      });
      // x labels: a handful of dates
      var steps = view === '7D' ? 7 : view === '30D' ? 5 : 6;
      for (var k = 0; k <= steps; k++) {
        var tt = t0 + (t1 - t0) * k / steps, tx = x(tt);
        if (k === steps) continue;
        label(ctx, A.fmt.dateShort(tt).toUpperCase(), tx, H - 8, { color: th.ink(0.42), size: 9 });
      }
      ctx.strokeStyle = th.ink(0.16); ctx.beginPath(); ctx.moveTo(padL, padT + ph + 0.5); ctx.lineTo(W - padR, padT + ph + 0.5); ctx.stroke();
      // reveal clip
      ctx.save();
      ctx.beginPath(); ctx.rect(padL, 0, pw * rev + 1, H); ctx.clip();
      var stride = Math.max(1, Math.floor(data.length / (pw * 1.5)));
      // area
      var g = ctx.createLinearGradient(0, padT, 0, padT + ph);
      g.addColorStop(0, 'rgba(227,36,63,0.24)'); g.addColorStop(1, 'rgba(227,36,63,0)');
      ctx.beginPath(); ctx.moveTo(x(t0), padT + ph);
      for (var i = 0; i < data.length; i += stride) ctx.lineTo(x(data[i].t), y(data[i].v));
      ctx.lineTo(x(t1), y(data[data.length - 1].v)); ctx.lineTo(x(t1), padT + ph); ctx.closePath();
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = th.cherry; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (i = 0; i < data.length; i += stride) ctx.lineTo(x(data[i].t), y(data[i].v));
      ctx.lineTo(x(t1), y(data[data.length - 1].v));
      ctx.stroke(); ctx.lineWidth = 1;
      ctx.restore();
      // last value plate
      if (rev >= 1) {
        var last = data[data.length - 1];
        ctx.fillStyle = th.cherry; ctx.fillRect(x(last.t) - 2.5, y(last.v) - 2.5, 5, 5);
      }
      // hover
      if (ptr && ptr.x >= padL && ptr.x <= W - padR && rev >= 1) {
        var ht = t0 + (ptr.x - padL) / pw * (t1 - t0), best = data[0];
        for (i = 0; i < data.length; i++) if (Math.abs(data[i].t - ht) < Math.abs(best.t - ht)) best = data[i];
        var bx = x(best.t), by = y(best.v);
        ctx.strokeStyle = th.ink(0.32); ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(bx + 0.5, padT); ctx.lineTo(bx + 0.5, padT + ph); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = th.ink(1); ctx.fillRect(bx - 3, by - 3, 6, 6);
        var txt = A.fmt.dateShort(best.t).toUpperCase() + '  ·  ' + o.fmtTip(best.v);
        ctx.font = '500 10px ' + MONO;
        var tw = ctx.measureText(txt).width / 2 + 10;
        label(ctx, txt, clamp(bx, padL + tw, W - padR - tw), padT + 14, { align: 'center', color: th.ink(1), plate: th.plate, stroke: 'rgba(227,36,63,0.55)' });
      }
    });
    return { setView: function (v) { view = v; h.replay(); }, paint: h.paint };
  }

  /* ---------- sparkline ---------- */
  function spark(canvas, series) {
    host(canvas, function (ctx, W, H, th, ptr, rev) {
      var data = series();
      if (data.length < 2) return;
      var stride = Math.max(1, Math.floor(data.length / (W * 1.2)));
      var lo = Infinity, hi = -Infinity;
      data.forEach(function (d) { if (d.v < lo) lo = d.v; if (d.v > hi) hi = d.v; });
      var pad = (hi - lo) * 0.12 || 0.001; lo -= pad; hi += pad;
      function x(i) { return i / (data.length - 1) * W; }
      function y(v) { return 3 + (1 - (v - lo) / (hi - lo)) * (H - 6); }
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * rev + 1, H); ctx.clip();
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(227,36,63,0.2)'); g.addColorStop(1, 'rgba(227,36,63,0)');
      ctx.beginPath(); ctx.moveTo(0, H);
      for (var i = 0; i < data.length; i += stride) ctx.lineTo(x(i), y(data[i].v));
      ctx.lineTo(W, y(data[data.length - 1].v)); ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = th.cherry; ctx.lineWidth = 1.4; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (i = 0; i < data.length; i += stride) ctx.lineTo(x(i), y(data[i].v));
      ctx.lineTo(W, y(data[data.length - 1].v)); ctx.stroke();
      ctx.restore();
    });
  }

  /* ---------- price vs the vault's range ---------- */
  function range(canvas, inst, onHover) {
    host(canvas, function (ctx, W, H, th, ptr, rev) {
      var data = A.rangeSeries(inst), dp = inst.price < 10 ? 4 : 0;
      var padT = 16, padB = 28, padL = 62, padR = 14, pw = W - padL - padR, ph = H - padT - padB;
      var lo = Infinity, hi = -Infinity;
      data.forEach(function (d) { lo = Math.min(lo, d.v, d.lo); hi = Math.max(hi, d.v, d.hi); });
      var pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
      var t0 = data[0].t, t1 = data[data.length - 1].t;
      function x(t) { return padL + (t - t0) / (t1 - t0) * pw; }
      function y(v) { return padT + (1 - (v - lo) / (hi - lo)) * ph; }
      niceTicks(lo, hi, 3).forEach(function (v) {
        ctx.strokeStyle = th.ink(0.07); ctx.beginPath(); ctx.moveTo(padL, y(v) + 0.5); ctx.lineTo(W - padR, y(v) + 0.5); ctx.stroke();
        label(ctx, A.fmt.num(v, dp), padL - 10, y(v) + 3, { align: 'right', color: th.ink(0.42), size: 9.5 });
      });
      for (var k = 0; k < 5; k++) { var tt = t0 + (t1 - t0) * k / 5; label(ctx, A.fmt.dateShort(tt).toUpperCase(), x(tt), H - 8, { color: th.ink(0.42), size: 9 }); }
      ctx.save(); ctx.beginPath(); ctx.rect(padL, 0, pw * rev + 1, H); ctx.clip();
      // the range as one stepped band
      ctx.fillStyle = 'rgba(227,36,63,0.13)';
      ctx.beginPath();
      for (var i = 0; i < data.length - 1; i++) { ctx.lineTo(x(data[i].t), y(data[i].hi)); ctx.lineTo(x(data[i + 1].t), y(data[i].hi)); }
      for (i = data.length - 2; i >= 0; i--) { ctx.lineTo(x(data[i + 1].t), y(data[i].lo)); ctx.lineTo(x(data[i].t), y(data[i].lo)); }
      ctx.closePath(); ctx.fill();
      ['hi', 'lo'].forEach(function (key) {
        ctx.strokeStyle = 'rgba(227,36,63,0.55)'; ctx.lineWidth = 1;
        ctx.beginPath();
        for (var j = 0; j < data.length - 1; j++) { ctx.lineTo(x(data[j].t), y(data[j][key])); ctx.lineTo(x(data[j + 1].t), y(data[j][key])); }
        ctx.stroke();
      });
      ctx.strokeStyle = th.ink(0.9); ctx.lineWidth = 1.3; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (i = 0; i < data.length; i += 2) ctx.lineTo(x(data[i].t), y(data[i].v));
      ctx.lineTo(x(t1), y(data[data.length - 1].v)); ctx.stroke(); ctx.lineWidth = 1;
      ctx.restore();
      var last = data[data.length - 1], inR = last.v >= last.lo && last.v <= last.hi;
      if (rev >= 1) { ctx.fillStyle = inR ? th.ok : th.cherry; ctx.fillRect(x(last.t) - 3, y(last.v) - 3, 6, 6); }
      var focus = last;
      if (ptr && ptr.x >= padL && ptr.x <= W - padR && rev >= 1) {
        var ht = t0 + (ptr.x - padL) / pw * (t1 - t0);
        focus = data[clamp(Math.round((ht - t0) / (t1 - t0) * (data.length - 1)), 0, data.length - 1)];
        var bx = x(focus.t);
        ctx.strokeStyle = th.ink(0.32); ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(bx + 0.5, padT); ctx.lineTo(bx + 0.5, padT + ph); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = th.ink(1); ctx.fillRect(bx - 3, y(focus.v) - 3, 6, 6);
      }
      if (onHover) onHover(focus);
    });
  }

  C.appCharts = { line: line, spark: spark, range: range, theme: theme };
})();
