/*
 * Hero grid: hairline grid that lights up in cherry around the cursor,
 * with a few data packets travelling along the lines.
 */
(function () {
  'use strict';
  var C = window.Cherry;

  function Grid(canvas, opts) {
    opts = opts || {};
    var cellCss = opts.cell || 22;
    var et = opts.eventTarget || canvas;
    var ctx = canvas.getContext('2d');
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var base = document.createElement('canvas'), hi = document.createElement('canvas'), tmp = document.createElement('canvas');
    var bctx = base.getContext('2d'), hctx = hi.getContext('2d'), tctx = tmp.getContext('2d');
    var dpr = 1, W = 0, H = 0, cols = 0, rows = 0, cw = 0, ch = 0;
    var mouse = { x: 0, y: 0, sx: 0, sy: 0, a: 0, inside: false };
    var packets = [], lit = [], t0 = -1, lastT = 0, running = false, raf = 0, visible = true, nextSpawn = 0;

    function lineX(i) { return Math.round(i * cw) + 0.5; }
    function lineY(j) { return Math.round(j * ch) + 0.5; }

    function drawGrid(c, minor, major) {
      c.clearRect(0, 0, W, H);
      c.lineWidth = 1;
      var i, x, y;
      c.beginPath();
      for (i = 1; i < cols; i++) if (i % 4) { x = lineX(i); c.moveTo(x, 0); c.lineTo(x, H); }
      for (i = 1; i < rows; i++) if (i % 4) { y = lineY(i); c.moveTo(0, y); c.lineTo(W, y); }
      c.strokeStyle = minor; c.stroke();
      c.beginPath();
      for (i = 4; i < cols; i += 4) { x = lineX(i); c.moveTo(x, 0); c.lineTo(x, H); }
      for (i = 4; i < rows; i += 4) { y = lineY(i); c.moveTo(0, y); c.lineTo(W, y); }
      c.strokeStyle = major; c.stroke();
    }

    function build() {
      var f = C.fit(canvas);
      dpr = f.dpr; W = f.W; H = f.H;
      [canvas, base, hi, tmp].forEach(function (c) { c.width = W; c.height = H; });
      cols = Math.max(4, Math.round(f.w / cellCss)); rows = Math.max(4, Math.round(f.h / cellCss));
      cw = W / cols; ch = H / rows;
      drawGrid(bctx, 'rgba(255,255,255,0.042)', 'rgba(255,255,255,0.07)');
      drawGrid(hctx, 'rgba(227,36,63,0.5)', 'rgba(255,86,110,0.78)');
      lit = [];
      packets = [];
    }

    function spawnPacket(t) {
      var horiz = Math.random() < 0.5;
      var idx = horiz ? 1 + ((Math.random() * (rows - 1)) | 0) : 1 + ((Math.random() * (cols - 1)) | 0);
      var dir = Math.random() < 0.5 ? 1 : -1;
      var span = horiz ? W : H;
      packets.push({
        h: horiz, i: idx, dir: dir,
        p: dir > 0 ? -0.1 * span : 1.1 * span,
        v: (120 + Math.random() * 260) * dpr * dir,
        len: (50 + Math.random() * 120) * dpr,
        born: t
      });
    }

    function frame(now) {
      raf = 0;
      if (!running) return;
      var t = now / 1000, dt = Math.min(0.05, lastT ? t - lastT : 0.016);
      lastT = t;
      if (t0 < 0) t0 = t;
      var intro = reduced ? 1 : Math.min(1, (t - t0) / 1.4);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // grid reveals outward from the centre on load
      if (intro < 1) {
        ctx.save();
        var rad = Math.hypot(W, H) * 0.5 * (1 - Math.pow(1 - intro, 3)) + 1;
        ctx.beginPath(); ctx.arc(W / 2, H / 2, rad, 0, 6.2832); ctx.clip();
        ctx.drawImage(base, 0, 0);
        ctx.restore();
      } else ctx.drawImage(base, 0, 0);

      // slowly breathing lit lines
      if (!reduced) {
        if (lit.length < 5 && Math.random() < dt * 0.9) lit.push({ h: Math.random() < 0.5, i: 1 + ((Math.random() * 40) | 0), t: t, d: 3 + Math.random() * 4 });
        ctx.lineWidth = 1;
        for (var li = lit.length - 1; li >= 0; li--) {
          var L = lit[li], k = (t - L.t) / L.d;
          if (k >= 1) { lit.splice(li, 1); continue; }
          var a = Math.sin(Math.PI * k) * 0.16 * intro;
          ctx.strokeStyle = 'rgba(227,36,63,' + a.toFixed(3) + ')';
          ctx.beginPath();
          if (L.h) { var yy = lineY(Math.min(rows - 1, L.i)); ctx.moveTo(0, yy); ctx.lineTo(W, yy); }
          else { var xx = lineX(Math.min(cols - 1, L.i)); ctx.moveTo(xx, 0); ctx.lineTo(xx, H); }
          ctx.stroke();
        }
      }

      // cursor spotlight
      mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 10);
      mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 10);
      mouse.a += ((mouse.inside ? 1 : 0) - mouse.a) * Math.min(1, dt * 5);
      if (mouse.a > 0.01) {
        var R = 230 * dpr;
        tctx.globalCompositeOperation = 'source-over';
        tctx.clearRect(0, 0, W, H);
        var g = tctx.createRadialGradient(mouse.sx, mouse.sy, 0, mouse.sx, mouse.sy, R);
        g.addColorStop(0, 'rgba(255,255,255,' + (0.9 * mouse.a).toFixed(3) + ')');
        g.addColorStop(0.45, 'rgba(255,255,255,' + (0.35 * mouse.a).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        tctx.fillStyle = g;
        tctx.fillRect(mouse.sx - R, mouse.sy - R, R * 2, R * 2);
        tctx.globalCompositeOperation = 'source-in';
        tctx.drawImage(hi, 0, 0);
        ctx.drawImage(tmp, 0, 0);
      }

      // data packets
      if (!reduced) {
        if (t > nextSpawn && packets.length < 9) { spawnPacket(t); nextSpawn = t + 0.35 + Math.random() * 0.9; }
        for (var pi = packets.length - 1; pi >= 0; pi--) {
          var p = packets[pi];
          p.p += p.v * dt;
          var span = p.h ? W : H;
          if ((p.dir > 0 && p.p - p.len > span) || (p.dir < 0 && p.p + p.len < 0)) { packets.splice(pi, 1); continue; }
          var head = p.p, tail = p.p - p.len * p.dir, fixed = p.h ? lineY(Math.min(rows - 1, p.i)) : lineX(Math.min(cols - 1, p.i));
          var gx0 = p.h ? tail : fixed, gy0 = p.h ? fixed : tail, gx1 = p.h ? head : fixed, gy1 = p.h ? fixed : head;
          var pg = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
          pg.addColorStop(0, 'rgba(227,36,63,0)');
          pg.addColorStop(0.85, 'rgba(255,61,90,' + (0.75 * intro).toFixed(3) + ')');
          pg.addColorStop(1, 'rgba(255,220,226,' + (0.95 * intro).toFixed(3) + ')');
          ctx.strokeStyle = pg; ctx.lineWidth = Math.max(1, dpr);
          ctx.beginPath(); ctx.moveTo(gx0, gy0); ctx.lineTo(gx1, gy1); ctx.stroke();
        }
      }
      raf = requestAnimationFrame(frame);
    }

    et.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      mouse.x = (e.clientX - r.left) * dpr; mouse.y = (e.clientY - r.top) * dpr;
      if (!mouse.inside) { mouse.sx = mouse.x; mouse.sy = mouse.y; }
      mouse.inside = true;
    });
    et.addEventListener('pointerleave', function () { mouse.inside = false; });

    var covered = false;
    if (C.Flow) C.Flow.cover(canvas, function (c) { covered = c; sync(); });
    function sync() {
      var should = visible && !covered && !document.hidden;
      if (should && !running) { running = true; lastT = 0; raf = requestAnimationFrame(frame); }
      else if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; sync(); }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
    var rs = 0;
    new ResizeObserver(function () { clearTimeout(rs); rs = setTimeout(build, 100); }).observe(canvas);
    C.keepFit(canvas, build);
    build();
    sync();
  }

  C.Grid = Grid;
})();
