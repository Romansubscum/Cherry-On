/*
 * Glyph heroes for the inner pages, built on GlyphKit so they share the home
 * cherry's handling (assemble on load, scatter + scramble around the cursor,
 * drag to spin, click burst).
 *
 *   C.GlyphSurface - methodology: the implied-volatility surface written in its
 *                    own numbers. Each row is one tenor; the glyphs along it are
 *                    the IV values at those strikes, re-printed as the surface
 *                    breathes, with changed digits flashing.
 *   C.GlyphField   - strategies: pool liquidity across price, time running toward
 *                    the viewer. Each bar is a stack of glyphs spelling its depth
 *                    and price; grey = pool, cherry = the vault's range, which
 *                    flashes when it re-brackets.
 *
 * Values are SIMULATED (same models as VolSurface / LiquidityField in diagrams.js).
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C.GlyphKit;
  if (!K) return;
  var MONO = K.MONO;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function ink(a) { return 'rgba(242,240,241,' + a + ')'; }
  function red(a) { return 'rgba(227,36,63,' + a + ')'; }

  // implied vol at moneyness m (-1..1) and tenor v (0 = 1D .. 1 = 180D)
  function iv(m, v, t) {
    var base = 0.44 + 0.15 * Math.exp(-v * 2.4) + 0.025 * Math.sin(t * 0.55 + v * 3.1);
    var smile = (0.36 - 0.18 * v) * m * m;
    var skew = -0.1 * m * (1 - 0.45 * v);
    var bx = 0.38 * Math.sin(t * 0.33), by = 0.5 + 0.32 * Math.cos(t * 0.27);
    var bump = 0.07 * Math.exp(-((m - bx) * (m - bx)) / 0.06 - ((v - by) * (v - by)) / 0.05);
    return base + smile + skew + bump;
  }
  var HOT = 0.7;            // IV above this is drawn on the cherry ramp

  function label(ctx, text, x, y, o) {
    o = o || {};
    ctx.font = (o.weight || 500) + ' ' + (o.size || 10) * o.dpr + 'px ' + MONO;
    ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'alphabetic';
    if (o.plate) {
      var w = ctx.measureText(text).width, h = ((o.size || 10) + 8) * o.dpr, pad = 6 * o.dpr;
      var bx = o.align === 'right' ? x - w - pad : o.align === 'center' ? x - w / 2 - pad : x - pad;
      ctx.globalAlpha = 1;
      ctx.fillStyle = o.plate; ctx.fillRect(bx, y - h + 4 * o.dpr, w + pad * 2, h);
      if (o.stroke) { ctx.strokeStyle = o.stroke; ctx.lineWidth = o.dpr; ctx.strokeRect(bx + 0.5, y - h + 4.5 * o.dpr, w + pad * 2 - 1, h - 1); }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = o.color || ink(0.6);
    ctx.fillText(text, x, y);
  }

  /* =========================================================
     Methodology: implied-volatility surface in glyphs
     ========================================================= */
  function GlyphSurface(canvas, host) {
    var NX = 0, NY = 0, cx = 0, cy = 0, S = 0, narrow = false;
    var rows = [], vals = null, sx = null, sy = null, sz = null, sf = null;
    var yaw = -0.62, pitch = 0.5, lastPrint = -10, atmShown = '', atmFlash = -10;
    var cyw, syw, cp, sp;

    function proj(x, d, h, out) {
      var x1 = x * cyw - d * syw, d1 = x * syw + d * cyw;
      var y = -h * cp + d1 * sp, depth = d1 * cp + h * sp;
      var f = 3.4 / (3.4 + depth);
      out[0] = cx + x1 * S * f; out[1] = cy + y * S * f; out[2] = depth; out[3] = f;
      return out;
    }
    var Q = [0, 0, 0, 0];

    // rows: one tenor each. Text = IV values at the strikes under each token.
    function printRow(r, t, first) {
      var v = r.v, s = '', TOK = 6;
      while (s.length < NX) {
        var c = s.length + 2, m = (Math.min(NX - 1, c) / (NX - 1)) * 2 - 1;
        s += (iv(m, v, t) * 100).toFixed(1) + '  ';
      }
      var codes = K.encode(s, NX);
      if (!first) for (var i = 0; i < NX; i++) if (codes[i] !== r.codes[i]) r.flash[i] = k.t;
      r.codes = codes;
    }

    var k = K.Engine(canvas, {
      eventTarget: host || canvas,
      intro: { from: 'left', dur: 1.0, spread: 0.55 },
      build: function (k) {
        narrow = k.cssW < 520;
        var D = k.dpr;
        cx = k.W * (narrow ? 0.55 : 0.56); cy = k.H * (narrow ? 0.56 : 0.54);
        S = Math.min(k.W * (narrow ? 0.3 : 0.32), k.H * (narrow ? 0.42 : 0.5));
        var px = narrow ? 8.6 : 10.2;
        var A = k.font(px);
        // as many cells per row as fit the near edge at the rest pose, a touch looser than text
        cyw = Math.cos(-0.62); syw = Math.sin(-0.62); cp = Math.cos(0.5); sp = Math.sin(0.5);
        var a = proj(-1, -1, 0, [0, 0, 0, 0]), b = proj(1, -1, 0, [0, 0, 0, 0]);
        NX = clamp(Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (A.adv * 1.1)), 40, 130);
        NY = narrow ? 18 : 24;
        var r = C.rng(31);
        rows = [];
        for (var j = 0; j < NY; j++) {
          var row = { v: j / (NY - 1), codes: null, flash: new Float32Array(NX).fill(-10), rnd: new Float32Array(NX * 3) };
          for (var q = 0; q < NX * 3; q++) row.rnd[q] = r();
          printRow(row, k.t || 0, true);
          rows.push(row);
        }
        vals = new Float32Array(NX * NY); sx = new Float32Array(NX * NY); sy = new Float32Array(NX * NY);
        sz = new Float32Array(NX * NY); sf = new Float32Array(NX * NY);
      },
      step: function (k) {
        var idle = Math.sin(k.t * 0.16) * 0.2 * k.motion;
        yaw = -0.62 + idle + k.parX * 0.7 * k.motion + k.userYaw;
        pitch = 0.5 + k.parY * 0.28 * k.motion;
      },
      draw: function (k) {
        var ctx = k.ctx, A = k.atlas, t = k.reduced ? 12 : k.t, D = k.dpr, i, j, n;
        if (k.reduced) { yaw = -0.62 + k.userYaw; pitch = 0.5; }
        cyw = Math.cos(yaw); syw = Math.sin(yaw); cp = Math.cos(pitch); sp = Math.sin(pitch);
        // re-print the numbers a few times a second, so changed digits flash like a live quote
        if (t - lastPrint > 0.45) { lastPrint = t; for (j = 0; j < NY; j++) printRow(rows[j], t, false); }
        for (j = 0; j < NY; j++) for (i = 0; i < NX; i++) {
          n = j * NX + i;
          var m = (i / (NX - 1)) * 2 - 1, v = j / (NY - 1), val = iv(m, v, t);
          proj(m, v * 2 - 1, (val - 0.62) * 1.25, Q);
          vals[n] = val; sx[n] = Q[0]; sy[n] = Q[1]; sz[n] = Q[2]; sf[n] = Q[3];
        }
        // floor: hairline strike grid and tenor rails, the surface's shadow plane
        ctx.lineWidth = D;
        for (j = 0; j <= 4; j++) {
          var d = (j / 4) * 2 - 1, a0 = proj(-1, d, -0.62, [0, 0, 0, 0]), a1 = proj(1, d, -0.62, [0, 0, 0, 0]);
          ctx.strokeStyle = ink(0.07); ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.stroke();
        }
        for (i = 0; i <= 8; i++) {
          var mm = (i / 8) * 2 - 1, b0 = proj(mm, -1, -0.62, [0, 0, 0, 0]), b1 = proj(mm, 1, -0.62, [0, 0, 0, 0]);
          ctx.strokeStyle = ink(0.05); ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.stroke();
        }
        // mesh: hairlines along every tenor and every 4th strike, so the sheet reads as one surface
        for (j = 0; j < NY; j++) {
          ctx.beginPath();
          for (i = 0; i < NX; i++) { n = j * NX + i; if (i) ctx.lineTo(sx[n], sy[n]); else ctx.moveTo(sx[n], sy[n]); }
          ctx.strokeStyle = ink(0.035 + 0.03 * (1 - j / NY)); ctx.stroke();
        }
        for (i = 0; i < NX; i += 4) {
          ctx.beginPath();
          for (j = 0; j < NY; j++) { n = j * NX + i; if (j) ctx.lineTo(sx[n], sy[n]); else ctx.moveTo(sx[n], sy[n]); }
          ctx.strokeStyle = ink(0.04); ctx.stroke();
        }
        // scan: a tenor slice sweeps from front to back, like the model re-pricing the surface
        var scan = k.reduced ? -9 : ((t * 2.4) % (NY + 10)) - 4;
        // rows back to front
        var order = [];
        for (j = 0; j < NY; j++) order.push([j, sz[j * NX + (NX >> 1)]]);
        order.sort(function (p, q) { return q[1] - p[1]; });
        var L0 = -0.45, L1 = -0.55, L2 = 0.7;   // light direction (world)
        for (var oi = 0; oi < NY; oi++) {
          j = order[oi][0];
          var row = rows[j], codes = row.codes;
          for (i = 0; i < NX; i++) {
            var g = codes[i]; n = j * NX + i;
            var depthA = clamp(0.98 - sz[n] * 0.22, 0.3, 1);
            var e = k.place(sx[n], sy[n], depthA, i / NX * 0.9 + j / NY * 0.15, row.rnd[i * 3], row.rnd[i * 3 + 1], row.rnd[i * 3 + 2]);
            if (e.skip || e.a < 0.02) continue;
            if (e.scr) g = k.scrambled(n, j); else if (g === 0) continue;
            // shading: slope against a fixed light, plus height
            var il = i > 0 ? n - 1 : n, ir = i < NX - 1 ? n + 1 : n, jl = j > 0 ? n - NX : n, jr = j < NY - 1 ? n + NX : n;
            // height slope along strike (cell step 2/(NX-1)) and along tenor (2/(NY-1))
            var hm = 1.25 * (vals[ir] - vals[il]) / (((ir - il) || 1) * 2 / (NX - 1));
            var hd = 1.25 * (vals[jr] - vals[jl]) / ((((jr - jl) / NX) || 1) * 2 / (NY - 1));
            var nl = 1 / Math.sqrt(hm * hm + hd * hd + 1);
            var lam = clamp((-hm * L0 - hd * L1 + L2) * nl, 0, 1);
            var hot = vals[n] > HOT + (row.rnd[i * 3 + 2] - 0.5) * 0.05;
            var vv = 0.16 + 0.5 * lam + 0.55 * ss(0.48, 0.9, vals[n]) + e.v;
            var fa = t - row.flash[i];
            if (fa < 0.8) vv += (0.8 - fa) * 0.6;
            if (fa < 0.12) vv = 1.1;
            // printed on the surface: each glyph is stretched to its cell, along the row
            // (width = distance to the next strike) and across it (height = gap to the next tenor)
            var ia = i < NX - 1 ? n + 1 : n, ib = i < NX - 1 ? n : n - 1;
            var ux = sx[ia] - sx[ib], uy = sy[ia] - sy[ib], ul = Math.sqrt(ux * ux + uy * uy) || 1;
            var ja = j < NY - 1 ? n + NX : n, jb = j < NY - 1 ? n : n - NX;
            var wx = sx[ja] - sx[jb], wy = sy[ja] - sy[jb];
            var across = Math.abs(ux * wy - uy * wx) / ul;          // row gap measured across the row
            // where the sheet turns steep, cells get smaller than a glyph: thin them out instead of piling up
            var dens = Math.min(ul / A.adv, across / (A.ch * 0.62));
            if (dens < 0.74 && (i + j) % 2) continue;
            if (dens < 0.34 && (i % 4) > 1) continue;
            var sc = Math.abs(j - scan); if (sc < 1.6) vv += 0.42 * (1 - sc / 1.6);
            var kx = clamp(ul / (A.adv * 1.06), 0.5, 1.6);
            var ky = clamp(across / (A.ch * 0.72), 0.32, 1.25);
            var co = ux / ul, si = uy / ul;
            ctx.setTransform(co * kx, si * kx, -si * ky, co * ky, e.x, e.y);
            k.glyph(g, hot ? K.CHERRY : K.NEUTRAL, vv, 0, 0, 1, e.a * (0.45 + 0.55 * ss(0.32, 0.7, ky)));
          }
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        // axis names
        if (!narrow) {
          // on the floor, outside the surface: strike runs along the far edge, tenor along the left,
          // close to the front corner, where the page title does not reach
          var ax = proj(0.45, 1.28, -0.62, [0, 0, 0, 0]), ad = proj(-1.22, 0.86, -0.62, [0, 0, 0, 0]);
          label(ctx, 'STRIKE / SPOT  0.6 → 1.4', ax[0], ax[1] + 14 * D, { color: ink(0.42), size: 9, dpr: D, align: 'center' });
          label(ctx, 'TENOR 1D → 180D', ad[0], ad[1], { color: ink(0.42), size: 9, dpr: D, align: 'right' });
        }
        // probe: nearest node to the cursor, read out with strike, tenor and IV
        var p = k.mouse.inside ? k.mouse : null;
        if (p) {
          var best = -1, bd = 1600 * D * D;
          for (n = 0; n < NX * NY; n++) {
            var dx = sx[n] - p.sx, dy = sy[n] - p.sy, d2 = dx * dx + dy * dy;
            if (d2 < bd) { bd = d2; best = n; }
          }
          if (best >= 0) {
            var bi = best % NX, bj = (best / NX) | 0, fl = proj((bi / (NX - 1)) * 2 - 1, (bj / (NY - 1)) * 2 - 1, -0.62, [0, 0, 0, 0]);
            ctx.strokeStyle = red(0.55); ctx.lineWidth = D; ctx.setLineDash([2 * D, 3 * D]);
            ctx.beginPath(); ctx.moveTo(sx[best], sy[best]); ctx.lineTo(fl[0], fl[1]); ctx.stroke(); ctx.setLineDash([]);
            ctx.fillStyle = '#ff8c9c'; ctx.fillRect(sx[best] - 2.5 * D, sy[best] - 2.5 * D, 5 * D, 5 * D);
            ctx.fillStyle = red(0.8); ctx.fillRect(fl[0] - 2 * D, fl[1] - 2 * D, 4 * D, 4 * D);
            var tenor = Math.round(1 + (bj / (NY - 1)) * 179), strike = 1 + ((bi / (NX - 1)) * 2 - 1) * 0.4;
            var below = sy[best] < k.H * 0.5;
            label(ctx, 'K ' + strike.toFixed(2) + '   ' + tenor + 'D   IV ' + (vals[best] * 100).toFixed(1) + '%',
              sx[best], sy[best] + (below ? 44 : -22) * D, { align: 'center', color: '#fff', plate: 'rgba(19,20,22,.92)', stroke: red(0.6), dpr: D });
          }
        }
        // ATM 30D readout, flashes when the printed value changes
        var atm = (iv(0, 0.17, t) * 100).toFixed(1) + '%';
        if (atm !== atmShown) { atmShown = atm; atmFlash = t; }
        label(ctx, 'ATM 30D', k.W - k.edge, 26 * D, { align: 'right', color: ink(0.5), size: 9, dpr: D });
        label(ctx, atm, k.W - k.edge, 44 * D, { align: 'right', color: t - atmFlash < 0.14 ? '#ff8c9c' : '#fff', size: 15, dpr: D });
      }
    });
    return k;
  }

  /* =========================================================
     Strategies: pool liquidity across price, time running toward the
     viewer. Every bar is a stack of glyphs: the pool's depth in grey,
     the vault's range in cherry, written as the bucket's price. The
     range re-brackets as price nears an edge.
     ========================================================= */
  function GlyphField(canvas, host) {
    var NX = 34, NZ = 18, STEP = 0.7;
    var r = C.rng(512), P0 = 3182.07, BUCKET = 0.0024, DOT = K.encode('·')[0];
    var px = 0, vel = 0, lo = -4, hi = 4, slices = [], acc = 0, rebrT = -9, count = 0, uid = 0;
    var cx = 0, cy = 0, S = 0, narrow = false, yaw = -0.5, pitch = 0.5, cyw, syw, cp, sp;
    function usd(b) { return P0 * (1 + b * BUCKET); }
    function slice() {
      vel = vel * 0.86 + C.gauss(r) * 0.55 - px * 0.025;
      px += vel * 0.45;
      var w = hi - lo, rb = false;
      if (px > hi - 0.2 * w || px < lo + 0.2 * w) {
        var half = clamp(3.2 + Math.abs(vel) * 2.2, 3, 6);
        lo = px - half; hi = px + half; rb = true; count++;
      }
      var pool = [], vault = [], txt = [];
      for (var i = 0; i < NX; i++) {
        var b = i - (NX - 1) / 2;
        pool.push(0.08 + 0.26 * Math.exp(-Math.pow(b - px, 2) / 70) + 0.04 * Math.sin(i * 1.7 + uid));
        vault.push(b >= lo && b <= hi ? 0.26 + 0.14 * Math.cos((b - (lo + hi) / 2) / ((hi - lo) / 2 || 1) * 1.2) : 0);
        // a bar reads bottom-up: its liquidity, then (inside the range) the bucket price
        txt.push(K.encode(C.fmt(pool[i] * 9.4, 2) + 'M·' + C.fmt(usd(b), 0) + '·' + C.fmt(usd(b), 0) + '·', 24));
      }
      // the ridge reads left to right: the slice's pool depth per bucket, $M
      var rs = '';
      for (i = 0; rs.length < NX; i += 4) rs += C.fmt(pool[Math.min(NX - 1, i)] * 9.4, 1) + ' ';
      var rnd = new Float32Array(NX * 3);
      for (var q = 0; q < rnd.length; q++) rnd[q] = r();
      return { p: px, lo: lo, hi: hi, rb: rb, pool: pool, vault: vault, txt: txt, ridge: K.encode(rs.replace(/ /g, '·'), NX), rnd: rnd, id: uid++ };
    }
    for (var z = 0; z < NZ; z++) slices.push(slice());
    function proj(x, d, h, out) {
      var x1 = x * cyw - d * syw, d1 = x * syw + d * cyw;
      var y = -h * cp + d1 * sp, depth = d1 * cp + h * sp;
      var f = 3.4 / (3.4 + depth);
      out[0] = cx + x1 * S * f; out[1] = cy + y * S * f; out[2] = depth; out[3] = f;
      return out;
    }
    var Q = [0, 0, 0, 0], Q2 = [0, 0, 0, 0], DH = 0.05;
    function X(i) { return (i / (NX - 1)) * 2 - 1; }

    var k = K.Engine(canvas, {
      eventTarget: host || canvas,
      intro: { from: 'below', dur: 1.0, spread: 0.5 },
      build: function (k) {
        narrow = k.cssW < 520;
        cx = k.W * (narrow ? 0.5 : 0.6); cy = k.H * (narrow ? 0.66 : 0.6);
        S = Math.min(k.W * (narrow ? 0.27 : 0.29), k.H * (narrow ? 0.42 : 0.44));
        var A = k.font(narrow ? 7.6 : 8.6);
        DH = A.ch * 0.78 / S;                   // world height of one glyph row at the front
      },
      step: function (k) {
        acc += k.dt;
        if (acc > STEP) { acc -= STEP; slices.shift(); var s = slice(); slices.push(s); if (s.rb) rebrT = k.t; }
        yaw = -0.5 + Math.sin(k.t * 0.14) * 0.16 * k.motion + k.parX * 0.6 * k.motion + k.userYaw;
        pitch = 0.5 + k.parY * 0.24 * k.motion;
      },
      draw: function (k) {
        var ctx = k.ctx, D = k.dpr, t = k.t, i, j, s, last = slices.length - 1;
        if (k.reduced) { yaw = -0.5 + k.userYaw; pitch = 0.5; }
        cyw = Math.cos(yaw); syw = Math.sin(yaw); cp = Math.cos(pitch); sp = Math.sin(pitch);
        var glide = k.reduced ? 0.5 : acc / STEP;
        function Dz(jj) { return 1 - ((jj - glide) / (NZ - 1)) * 2; }   // 0 = oldest, far
        var since = t - rebrT;
        for (j = 0; j < slices.length; j++) {
          s = slices[j];
          var d = Dz(j), fade = clamp(0.22 + (j - glide) / NZ * 0.9, 0.18, 1);
          if (j === 0) fade *= 1 - glide;
          if (j === last) fade *= Math.min(1, glide * 2);
          if (fade < 0.02) continue;
          var front = (j - glide) / (NZ - 1);   // 0 far .. 1 front
          // the nearest slices are written out in full; further back only the ridge
          // (each bar's cap, spelling the slice's depth row) and the vault band stay
          // legible, with the pool body thinned to a dotted column
          var full = front > 0.78;
          for (i = 0; i < NX; i++) {
            var top = s.pool[i] + s.vault[i], nG = Math.max(1, Math.round(top / DH)), poolG = Math.round(s.pool[i] / DH);
            var codes = s.txt[i], ri = i * 3;
            for (var g = 0; g < nG; g++) {
              var inVault = g >= poolG, cap = g === nG - 1;
              if (!full && !cap && (inVault ? (g + s.id) % 2 : (g + i) % 3)) continue;
              proj(X(i), d, (g + 0.5) * DH, Q);
              var e = k.place(Q[0], Q[1], fade, (s.id % NZ) / NZ * 0.1 + i / NX * 0.25 + g / 30, s.rnd[ri], s.rnd[ri + 1], s.rnd[(ri + 2 + g) % s.rnd.length]);
              if (e.skip || e.a < 0.02) continue;
              var code = cap ? s.ridge[i] : !full && !inVault ? DOT : codes[g % codes.length];
              if (e.scr) code = k.scrambled(s.id * 977 + i * 31 + g, 7); else if (code === 0) continue;
              var v;
              if (inVault) {
                v = Math.min(0.98, 0.24 + 0.48 * front + 0.24 * (g - poolG) / Math.max(1, nG - poolG)) + e.v;
                if (j === last && since < 0.9) v += (0.9 - since) * 0.9;       // re-bracket flash on the newest slice
              } else v = Math.min(0.9, (cap ? 0.3 : 0.06) + 0.36 * front + (full ? 0.2 * g / Math.max(1, nG) : 0)) + e.v;
              k.glyph(code, inVault ? K.CHERRY : K.NEUTRAL, v, e.x, e.y, Q[3] * 1.04, e.a * (cap || inVault || full ? 1 : 0.7));
            }
          }
        }
        // price trace across time, ending at the eased front reading
        var prev = slices[last - 1], cur = slices[last], kk = glide;
        var fp = prev.p + (cur.p - prev.p) * kk, flo = prev.lo + (cur.lo - prev.lo) * kk, fhi = prev.hi + (cur.hi - prev.hi) * kk;
        function topAt(sl, pIdx) { var bi = clamp(Math.round(pIdx + (NX - 1) / 2), 0, NX - 1); return sl.pool[bi] + sl.vault[bi] + DH * 1.2; }
        ctx.strokeStyle = '#ff8c9c'; ctx.lineWidth = 1.2 * D; ctx.beginPath();
        for (j = 0; j < last; j++) {
          s = slices[j];
          proj(clamp(s.p / ((NX - 1) / 2), -1, 1), Dz(j), topAt(s, s.p), Q);
          ctx[j ? 'lineTo' : 'moveTo'](Q[0], Q[1]);
        }
        proj(clamp(fp / ((NX - 1) / 2), -1, 1), -1, topAt(prev, prev.p) + (topAt(cur, cur.p) - topAt(prev, prev.p)) * kk, Q);
        ctx.lineTo(Q[0], Q[1]); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.fillRect(Q[0] - 2.5 * D, Q[1] - 2.5 * D, 5 * D, 5 * D);
        label(ctx, C.fmt(usd(fp), 2), Q[0], Q[1] - 12 * D, { align: 'center', color: '#131416', plate: '#f2f0f1', size: 10, dpr: D });
        // the range edges on the front slice
        [flo, fhi].forEach(function (edge, n) {
          var ex = clamp(edge / ((NX - 1) / 2), -1, 1);
          proj(ex, -1, 0, Q); proj(ex, -1, 0.95, Q2);
          ctx.strokeStyle = red(0.6); ctx.lineWidth = D; ctx.setLineDash([2 * D, 3 * D]);
          ctx.beginPath(); ctx.moveTo(Q[0], Q[1]); ctx.lineTo(Q2[0], Q2[1]); ctx.stroke(); ctx.setLineDash([]);
          if (!narrow) label(ctx, n ? 'HI' : 'LO', Q2[0], Q2[1] - 6 * D, { align: 'center', color: '#ff8c9c', size: 9, dpr: D });
        });
        // price axis along the fixed front edge
        for (i = 0; i < NX; i += narrow ? 9 : 6) {
          proj(X(i), -1, 0, Q);
          label(ctx, C.fmt(usd(i - (NX - 1) / 2), 0), Q[0], Q[1] + 16 * D, { align: 'center', color: ink(0.38), size: 9, dpr: D });
        }
        if (!narrow) { proj(1.06, 1, 0, Q); label(ctx, 'EARLIER', Q[0], Q[1], { color: ink(0.32), size: 9, dpr: D }); }
        // readout, top right; a re-bracket replaces the last line briefly
        label(ctx, 'VAULT RANGE', k.W - k.edge, 26 * D, { align: 'right', color: ink(0.5), size: 9, dpr: D });
        label(ctx, C.fmt(usd(cur.lo), 0) + ' to ' + C.fmt(usd(cur.hi), 0), k.W - k.edge, 44 * D, { align: 'right', color: since < 0.3 ? '#ff8c9c' : '#fff', size: 15, dpr: D });
        if (since < 1.8) label(ctx, 'RE-BRACKET  ' + C.fmt(usd(cur.lo), 1) + ' to ' + C.fmt(usd(cur.hi), 1), k.W - k.edge, 62 * D, { align: 'right', color: 'rgba(255,140,156,' + (0.4 + 0.6 * (1 - since / 1.8)) + ')', size: 9, dpr: D });
        else label(ctx, 'RE-BRACKETS  ' + count, k.W - k.edge, 62 * D, { align: 'right', color: '#ff8c9c', size: 9, dpr: D });
      }
    });
    return k;
  }

  /* =========================================================
     Track record: the vault event feed as a glyph terminal. Each new event
     arrives scrambled and decodes column by column, the resolving character
     flashing; on first show the feed decodes top-down. Around the cursor the
     glyphs part and scramble, a click sends a burst through the rows.
     ========================================================= */
  function GlyphTape(canvas) {
    var r = C.rng(Date.now() & 0xffff);
    var CHAINS = [
      { k: 'ETH', b0: 23350000, bt: 12, pairs: ['ETH/USDC', 'WBTC/ETH'] },
      { k: 'ARB', b0: 380000000, bt: 0.25, pairs: ['ETH/USDC', 'ARB/USDC'] },
      { k: 'BASE', b0: 35000000, bt: 2, pairs: ['AERO/USDC', 'cbBTC/USDC'] }
    ];
    var start = C.trackStart || Date.now() - 30 * 864e5;
    var rows = [], next = 1.6, slide = 1, ROW = 26, HEAD = 30, narrow = false, uid = 0, started = false;
    function hms(ms) { var d = new Date(ms); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ':' + String(d.getUTCSeconds()).padStart(2, '0'); }
    // ramp + base brightness per event type
    var TYPE = { FEES: [K.GREEN, 0.86], REBALANCE: [K.CHERRY, 0.84], 'HEDGE ADJ': [K.NEUTRAL, 0.88], DEPOSIT: [K.NEUTRAL, 0.6], WITHDRAW: [K.NEUTRAL, 0.6] };
    function make(time) {
      var ch = CHAINS[(r() * 3) | 0], pair = ch.pairs[(r() * 2) | 0], roll = r();
      var m = C.feed.get(pair) || C.feed.pools[0], type, detail;
      if (roll < 0.36) { type = 'FEES'; detail = pair + '  +$' + C.fmt(300 + r() * 2400, 2); }
      else if (roll < 0.62) { type = 'REBALANCE'; detail = pair + '  ' + C.feed.quote(m, 'range').replace('-', ' - '); }
      else if (roll < 0.8) { type = 'HEDGE ADJ'; detail = (ch.k === 'ARB' ? 'Perp ' : 'Aave borrow ') + (r() < 0.5 ? '+' : '-') + (0.1 + r() * 2).toFixed(2) + ' ' + pair.split('/')[0]; }
      else if (roll < 0.92) { type = 'DEPOSIT'; detail = 'USDC  +' + C.fmt(25000 + ((r() * 40) | 0) * 5000, 0); }
      else { type = 'WITHDRAW'; detail = 'USDT  -' + C.fmt(10000 + ((r() * 30) | 0) * 5000, 0); }
      var e = {
        id: uid++, type: type,
        cells: [ch.k + ' ' + C.fmt(Math.floor(ch.b0 + (time - start) / 1000 / ch.bt), 0), hms(time), type, detail,
          C.fragments.shortHex(C.fragments.address(r), 4, 4).replace('…', '..')],
        born: -10, dec: -10
      };
      e.codes = e.cells.map(function (s) { return K.encode(s); });
      e.rnd = new Float32Array(96);
      for (var q = 0; q < 96; q++) e.rnd[q] = r();
      return e;
    }
    var now = Date.now(), back = 0;
    for (var i = 0; i < 14; i++) { back += 60e3 + r() * 240e3; rows.push(make(now - back)); }   // newest first
    // shared with the block chain in the hero (js/glyph-objects-more.js); push() is for when this panel is hidden
    C.vaultLog = { rows: rows, push: function () { rows.unshift(make(Date.now())); if (rows.length > 30) rows.pop(); } };

    var k = K.Engine(canvas, {
      intro: false, drag: false, hover: { r: 70, push: 16 }, burst: 0.45,
      build: function (k) { narrow = k.cssW < 520; k.font(10); },
      step: function (k) {
        if (!started) {   // first show: the feed decodes top-down
          started = true;
          rows.forEach(function (e, n) { e.dec = k.t + 0.15 + n * 0.07; });
        }
        next -= k.dt;
        if (next <= 0) {
          var e = make(Date.now()); e.born = e.dec = k.t + 0.12;
          rows.unshift(e); if (rows.length > 30) rows.pop();
          slide = 0; next = 2.2 + Math.random() * 2.4;
        }
        slide = Math.min(1, slide + k.dt * 3);
      },
      draw: function (k) {
        var ctx = k.ctx, D = k.dpr, t = k.t, A = k.atlas, W = k.W, H = k.H;
        var padL = 18 * D, padR = 18 * D, rowH = ROW * D, headH = HEAD * D, adv = A.adv * 1.0;
        var cols = narrow ? [0, 0.46, 0.74] : [0, 0.19, 0.31, 0.46, 0.85];
        var show = narrow ? [0, 2, 4] : [0, 1, 2, 3, 4];
        var heads = narrow ? ['CHAIN · BLOCK', 'EVENT', 'TX'] : ['CHAIN · BLOCK', 'TIME UTC', 'EVENT', 'DETAIL', 'TX'];
        var cw = W - padL - padR, p = k.pointer(), py = p ? p.y * D : -1;
        heads.forEach(function (h, n) { label(ctx, h, padL + cols[n] * cw, 19 * D, { color: ink(0.36), size: 8.5, dpr: D }); });
        ctx.fillStyle = ink(0.1); ctx.fillRect(0, headH - D, W, D);
        var y0 = headH + (k.reduced ? 0 : (slide - 1) * rowH);
        ctx.save();
        ctx.beginPath(); ctx.rect(0, headH, W, H - headH); ctx.clip();
        for (var n = 0; n < rows.length; n++) {
          var e = rows[n], y = y0 + n * rowH;
          if (y > H) break;
          var fresh = clamp(1 - (t - e.born) / 1.8, 0, 1);
          var a = clamp(1 - (y - headH) / (H - headH) * 0.5, 0.35, 1), over = py > y && py < y + rowH;
          ctx.globalAlpha = 1;
          if (over) { ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.fillRect(0, y, W, rowH); a = 1; }
          if (fresh > 0) { ctx.fillStyle = red(0.14 * fresh); ctx.fillRect(0, y, W, rowH); ctx.fillStyle = red(fresh); ctx.fillRect(0, y, 2 * D, rowH); }
          var cy = y + rowH / 2 + D, ty = TYPE[e.type];
          for (var c = 0; c < show.length; c++) {
            var ci = show[c], codes = e.codes[ci], x0 = padL + cols[c] * cw + adv / 2;
            var ramp = ci === 2 ? ty[0] : K.NEUTRAL;
            var base = ci === 2 ? Math.max(ty[1] * a, ty[1] * fresh) : ci === 0 ? 0.74 * a : ci === 3 ? 0.8 * a : 0.5 * a;
            for (var g = 0; g < codes.length; g++) {
              var code = codes[g];
              if (code === 0) continue;
              // decode: scrambled until this character's turn, then a short flash
              var rt = k.reduced ? 9 : t - (e.dec + c * 0.09 + g * 0.016);
              var gx = x0 + g * adv;
              var fx = k.place(gx, cy, 1, 0, 0, 0, e.rnd[(g + c * 17) % 96]);
              var v = base + fx.v;
              if (rt < 0) {
                if (rt < -0.35) continue;                       // not reached yet: blank
                code = k.scrambled(e.id * 131 + c * 29 + g, 3); v = ci === 2 ? ty[1] : 0.5;
              } else if (rt < 0.09) v = 1.1;                    // the character that just resolved
              else if (fx.scr) code = k.scrambled(e.id * 131 + c * 29 + g, 5);
              k.glyph(code, ramp, v, fx.x, fx.y, 1, 1);
            }
          }
          ctx.globalAlpha = 1;
          ctx.fillStyle = ink(0.05); ctx.fillRect(padL, y + rowH, W - padL - padR, D);
        }
        ctx.restore();
        // rows dissolve toward the bottom edge of the panel
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'destination-out';
        var gr = ctx.createLinearGradient(0, H - 70 * D, 0, H);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
        ctx.fillStyle = gr; ctx.fillRect(0, H - 70 * D, W, 70 * D);
        ctx.globalCompositeOperation = 'source-over';
      }
    });
    return k;
  }

  C.GlyphSurface = GlyphSurface;
  C.GlyphField = GlyphField;
  C.GlyphTape = GlyphTape;
})();
