/*
 * GlyphOutro: the closing part of every page.
 *
 *   GlyphCta       market tape running behind "Request access". When the button is hovered,
 *                  focused or opened, digits leave the tape and gather into a ring around it,
 *                  the same tilted ring the hero cherry settles from. What is typed into the
 *                  form shows up in the ring; a sent request turns the ring into a cherry.
 *   GlyphWordmark  the footer logo written in market data, with the hero's hover and burst.
 *
 * Built on js/glyph-kit.js. Reduced motion shows the still tape and the still wordmark.
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C && C.GlyphKit;
  if (!K) return;
  var TAU = Math.PI * 2;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function frac(x) { return x - Math.floor(x); }

  /* ---------- the cherry as a point set (unit box, y down) ---------- */
  function cherryPoints(n, ar) {
    var S = 120, c = document.createElement('canvas'); c.width = c.height = S;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#f00'; x.strokeStyle = '#0f0'; x.lineCap = 'round';
    x.lineWidth = 4.4;
    x.beginPath(); x.moveTo(34, 74); x.quadraticCurveTo(40, 34, 74, 16); x.stroke();
    x.beginPath(); x.moveTo(84, 80); x.quadraticCurveTo(82, 44, 74, 16); x.stroke();
    x.fillStyle = '#00f';
    x.beginPath(); x.moveTo(74, 17); x.quadraticCurveTo(86, -4, 114, 8); x.quadraticCurveTo(100, 32, 74, 17); x.fill();
    x.fillStyle = '#f00';
    x.beginPath(); x.arc(34, 88, 25, 0, TAU); x.fill();
    x.beginPath(); x.arc(84, 93, 22, 0, TAU); x.fill();
    var d = x.getImageData(0, 0, S, S).data, out = [];
    // a lattice dense enough for about n points
    var step = Math.sqrt(S * S * 0.42 / n / ar), sy = step * ar;
    for (var j = sy / 2; j < S; j += sy) for (var i = step / 2; i < S; i += step) {
      var p = ((j | 0) * S + (i | 0)) * 4;
      if (d[p + 3] < 110) continue;
      var part = d[p] > 127 ? 0 : 1;
      // lit from the upper left, like the hero fruit
      var cx = i < 60 ? 34 : 84, cy = i < 60 ? 88 : 93, r = i < 60 ? 25 : 22;
      var v = part ? 0.78 : clamp(0.98 - Math.hypot(i - cx + r * 0.36, j - cy + r * 0.4) / r * 0.62, 0.16, 1);
      out.push(i / S, j / S, part, v);
    }
    return out;
  }

  function GlyphCta(canvas, section) {
    var wrap = section.querySelector('[data-cta]'), btn = section.querySelector('[data-cta-open]'), form = section.querySelector('[data-form]');
    var N = 0, X, ROW, G, RED, R0, R1, R2, A0, rowV, rowY, span = 1, cw = 8, rh = 14;
    var pull = 0, want = 0, sent = 0, sentAt = -1, typed = null, tick = 0;
    var box = { x: 0, y: 0, w: 180, h: 52 }, ring = { x: 0, y: 0, rx: 180, ry: 58 }, pts = null, NP = 0;

    function frag(r) {
      var roll = r(), m = C.feed.pools[(r() * C.feed.pools.length) | 0];
      if (roll < 0.42) return m.sym + ' ' + C.feed.quote(m, 'price');
      if (roll < 0.6) return 'RANGE ' + C.feed.quote(m, 'range');
      if (roll < 0.76) return C.fragments.shortHex(C.fragments.address(r), 4, 4).replace('…', '..');
      return 'APY ' + (8 + r() * 20).toFixed(2) + '%';
    }
    // the element the ring stands around: the button, or the form once it is open
    function measure(k) {
      var el = form && !form.hidden ? form : btn;
      if (!el) return;
      var c = canvas.getBoundingClientRect(), r = el.getBoundingClientRect();
      box.x = (r.left + r.width / 2 - c.left) * k.dpr; box.y = (r.top + r.height / 2 - c.top) * k.dpr;
      box.w = r.width * k.dpr; box.h = r.height * k.dpr;
    }

    var k = K.Engine(canvas, {
      eventTarget: section,
      intro: false,
      hover: { r: 96, push: 30 }, burst: 0.8, drag: false, batch: true,
      build: function (k) {
        var A = k.font(k.cssW < 560 ? 9 : 10.5), r = C.rng(555), D = k.dpr, n = 0, i, j;
        cw = A.adv; rh = (k.cssW < 560 ? 30 : 34) * D;
        var rows = Math.max(3, Math.floor(k.H / rh)), slots = Math.ceil(k.W / cw) + 24;
        span = slots * cw;
        var max = rows * slots;
        X = new Float32Array(max); ROW = new Uint8Array(max); G = new Uint8Array(max); RED = new Uint8Array(max); A0 = new Float32Array(max);
        R0 = new Float32Array(max); R1 = new Float32Array(max); R2 = new Float32Array(max);
        rowV = []; rowY = [];
        for (j = 0; j < rows; j++) {
          rowV.push((j % 2 ? -1 : 1) * (5 + r() * 9) * D);
          rowY.push((j + 0.5) * (k.H / rows));
          for (i = (r() * 14) | 0; i < slots - 8;) {
            var s = frag(r), codes = K.encode(s), red = r() < 0.3 ? 1 : 0, a = 0.4 + r() * 0.6;
            if (i + s.length > slots - 2) break;
            for (var c = 0; c < s.length; c++) if (codes[c]) {
              X[n] = (i + c) * cw; ROW[n] = j; G[n] = codes[c]; RED[n] = red; A0[n] = a;
              R0[n] = r(); R1[n] = r(); R2[n] = r(); n++;
            }
            i += s.length + 5 + ((r() * 13) | 0);
          }
        }
        N = n;
        pts = cherryPoints(k.cssW < 560 ? 300 : 460, 1.55); NP = pts.length / 4;
        measure(k); ring.x = box.x; ring.y = box.y;
      },
      step: function (k) {
        if (++tick % 6 === 0) measure(k);
        var e = Math.min(1, k.dt * 3.2);
        pull += (want - pull) * Math.min(1, k.dt * (want > pull ? 2.6 : 1.7));
        sent += ((sentAt >= 0 ? 1 : 0) - sent) * Math.min(1, k.dt * 1.9);
        var D = k.dpr, rx = box.w / 2 + (k.cssW < 560 ? 26 : 92) * D, ry = box.h / 2 + 34 * D;
        ring.x += (box.x - ring.x) * e * 2; ring.y += (box.y - ring.y) * e * 2;
        ring.rx += (rx - ring.rx) * e; ring.ry += (ry - ring.ry) * e;
      },
      draw: function (k) {
        var t = k.reduced ? 0 : k.t, D = k.dpr, W = k.W, H = k.H, fx, n;
        var ca = Math.cos(-0.1), sa = Math.sin(-0.1), nt = typed && typed.length;
        // the finished cherry hangs above the headline
        var cs = Math.min(150 * D, H * 0.27), cxx = W / 2 - cs / 2, cyy = Math.max(6 * D, H * 0.035);
        for (n = 0; n < N; n++) {
          var r0 = R0[n], r1 = R1[n], r2 = R2[n], j = ROW[n];
          var x = X[n] + rowV[j] * t; x = x - Math.floor(x / span) * span - 12 * cw;
          var y = rowY[j];
          // quiet zone around the headline and the button
          var dx = (x - W / 2) / (W * 0.5), dy = (y - H / 2) / (H * 0.5);
          var far = Math.sqrt(dx * dx + dy * dy), a = A0[n] * ss(0.3, 0.86, far) * (RED[n] ? 0.62 : 0.4) * ss(-1, 5, x / (22 * D)) * ss(-1, 5, (W - x) / (22 * D));
          var v = RED[n] ? 0.55 : 0.62, ramp = RED[n] ? K.CHERRY : K.NEUTRAL, g = G[n];
          var join = r2 < 0.34, w = 0;
          if (join && pull > 0.002) {
            w = ss(r0 * 0.5, 0.5 + r0 * 0.5, pull);
            if (w > 0) {
              var lane = 0.93 + r1 * 0.2, an = r0 * 13.7 * TAU + t * (0.5 / lane) * (1 + 0.8 * (1 - w)), cs1 = Math.cos(an), sn = Math.sin(an);
              var ex = cs1 * ring.rx * lane, ey = sn * ring.ry * lane + (r1 - 0.5) * 7 * D;
              var tx = ring.x + ex * ca - ey * sa, ty = ring.y + ex * sa + ey * ca, near = 0.5 + 0.5 * sn;
              // digits fly in on an arc, not on a straight line
              var bow = Math.sin(Math.PI * w) * (r1 - 0.5) * 160 * D;
              x += (tx - x) * w; y += (ty - y) * w + bow;
              a += ((0.34 + 0.66 * near) - a) * w; v += (0.42 + 0.5 * near - v) * w; ramp = K.CHERRY;
              if (w > 0.1) g = nt && r1 < 0.55 ? typed[(n * 7) % nt] : 1 + ((r1 * 91 + t * (w < 0.95 ? 9 : 1.4)) | 0) % 10;
            }
          }
          if (sent > 0.002 && join) {
            // the ring lands on the cherry, one glyph per slot
            var id = (n * 7919) % NP, q = ss(r1 * 0.45, 0.55 + r1 * 0.45, sent) , o = id * 4;
            if (q > 0) {
              var px = cxx + pts[o] * cs, py = cyy + pts[o + 1] * cs;
              x += (px - x) * q; y += (py - y) * q - Math.sin(Math.PI * q) * 50 * D * r0;
              a += (1 - a) * q; v += (pts[o + 3] - v) * q;
              if (pts[o + 2] && q > 0.6) ramp = K.NEUTRAL;
            }
          }
          if (a < 0.012 || x < -20 || x > W + 20) continue;
          fx = k.place(x, y, a, 0, r0, r1, r2);
          if (fx.skip) continue;
          if (fx.scr) g = k.scrambled(n, 13);
          k.glyph(g, ramp, v + fx.v, fx.x, fx.y, 1, fx.a);
        }
      }
    });

    /* ---------- what the visitor does ---------- */
    var hover = false, focus = false;
    function sync() { want = (hover || focus || (form && !form.hidden)) ? 1 : 0; if (k.reduced) { pull = want; k.redraw(); } }
    if (btn) {
      btn.addEventListener('pointerenter', function () { hover = true; sync(); });
      btn.addEventListener('pointerleave', function () { hover = false; sync(); });
      btn.addEventListener('focus', function () { focus = true; sync(); });
      btn.addEventListener('blur', function () { focus = false; sync(); });
      btn.addEventListener('click', function () { setTimeout(function () { sync(); }, 0); });
    }
    if (form) {
      form.addEventListener('input', function (e) {
        var s = (e.target.value || '').replace(/\s/g, '');
        typed = s ? K.encode(s) : null;
      });
      // js/main.js announces the accepted request
      form.addEventListener('cherry:sent', function () { typed = null; sentAt = k.t; if (k.reduced) { sent = 1; k.redraw(); } });
    }
    return k;
  }

  /* ---------- footer wordmark ---------- */
  function GlyphWordmark(canvas, host) {
    var svg = document.querySelector('[data-logo]');
    if (!svg) return null;
    var img = null, base = null, N = 0, X, Y, ROW, COL, R, text = [], rows = 0;
    var src = new XMLSerializer().serializeToString(svg).replace(/currentColor/g, '#fff').replace(/<svg /, '<svg width="1136" height="196" ');
    var k = K.Engine(canvas, {
      eventTarget: host || canvas,
      intro: { from: 'below', dur: 1, spread: 0.55 }, margin: '0px 0px -4% 0px',
      hover: { r: 104, push: 52 }, drag: false, batch: true,
      build: function (k) {
        N = 0;
        if (!img) return;
        var A = k.font(k.cssW < 700 ? 5.6 : 7.4), D = k.dpr;
        var lw = k.W * 0.92, lh = lw * 49 / 284, lx = (k.W - lw) / 2, ly = k.W * 0.008;
        var m = document.createElement('canvas'); m.width = k.W; m.height = k.H;
        var x = m.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, lx, ly, lw, lh);
        var d = x.getImageData(0, 0, k.W, k.H).data;
        // the letters stay readable from a dim fill, the data sits on top of it
        base = document.createElement('canvas'); base.width = k.W; base.height = k.H;
        var b = base.getContext('2d');
        b.drawImage(m, 0, 0); b.globalCompositeOperation = 'source-in';
        var gr = b.createLinearGradient(0, 0, 0, k.H); gr.addColorStop(0, '#5a0b1a'); gr.addColorStop(1, '#3a0711');
        b.fillStyle = gr; b.fillRect(0, 0, k.W, k.H);
        var cw = A.adv * 1.06, rh = A.ch * 0.8, r = C.rng(31), xs = [], ys = [], rs = [], cs = [];
        rows = Math.ceil(k.H / rh); var cols = Math.ceil(k.W / cw);
        for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
          var px = (i + 0.5) * cw, py = (j + 0.5) * rh, hit = 0;
          for (var s = 0; s < 5; s++) {
            var qx = clamp(Math.round(px + [0, -0.3, 0.3, 0, 0][s] * cw), 0, k.W - 1), qy = clamp(Math.round(py + [0, 0, 0, -0.28, 0.28][s] * rh), 0, k.H - 1);
            if (d[(qy * k.W + qx) * 4 + 3] > 120) hit++;
          }
          if (hit >= 3) { xs.push(px); ys.push(py); rs.push(j); cs.push(i); }
        }
        N = xs.length; X = Float32Array.from(xs); Y = Float32Array.from(ys); ROW = Uint8Array.from(rs); COL = Uint16Array.from(cs);
        R = new Float32Array(N * 3); for (i = 0; i < R.length; i++) R[i] = r();
        text = [];
        for (j = 0; j < rows; j++) {
          var line = '';
          while (line.length < cols + 60) {
            var roll = r(), mk = C.feed.pools[(r() * C.feed.pools.length) | 0];
            line += (roll < 0.5 ? mk.sym + ' ' + C.feed.quote(mk, 'price') : roll < 0.68 ? C.feed.quote(mk, 'range') : roll < 0.84 ? C.fragments.address(r).slice(0, 14) : (r() * 6).toFixed(4)) + ' ';
          }
          text.push(K.encode(line));
        }
      },
      draw: function (k) {
        if (!N) return;
        var t = k.reduced ? 0 : k.t, ctx = k.ctx, a = k.reduced ? 1 : ss(0.1, 1.2, k.t - k.introT0);
        ctx.globalAlpha = a; ctx.drawImage(base, 0, 0); ctx.globalAlpha = 1;
        // light passes over the name every nine seconds
        var sheen = k.reduced ? -9 : frac(t / 9) * 1.7 - 0.35;
        for (var n = 0; n < N; n++) {
          var u = X[n] / k.W, line = text[ROW[n]], fx = k.place(X[n], Y[n], 1, u, R[n * 3], R[n * 3 + 1], R[n * 3 + 2]);
          if (fx.skip) continue;
          var g = fx.scr ? k.scrambled(n, 17) : line[(COL[n] + Math.floor(t * (1.2 + (ROW[n] % 3) * 0.5))) % line.length] || 1 + (n % 10);
          var sh = Math.max(0, 1 - Math.abs(u + Y[n] / k.H * 0.05 - sheen) * 9);
          k.glyph(g, K.CHERRY, 0.86 - 0.42 * Y[n] / k.H + 0.3 * sh * sh + fx.v, fx.x, fx.y, 1, fx.a);
        }
      }
    });
    var im = new Image();
    im.onload = function () { img = im; k.rebuild(); };
    im.src = 'data:image/svg+xml,' + encodeURIComponent(src);
    return k;
  }

  C.cherryPoints = cherryPoints;
  C.GlyphCta = GlyphCta;
  C.GlyphWordmark = GlyphWordmark;
})();
