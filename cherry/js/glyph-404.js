/*
 * Glyph404: a big sign written in digits. "404" for the 404 page; the FAQ, risk, terms and
 * privacy pages use the other shapes in SIGNS (data-sign="ask|risk|terms|privacy").
 *
 * The 404 page hero: "404" written in digits, the way the home cherry
 * is written in tickers: the glyphs fly in from an orbit and land in place, but the
 * figure never quite settles. A few glyphs are lost for good and keep circling,
 * the rest take turns drifting out into the ring and back, so the number keeps
 * re-pricing itself. Extruded face for depth (no shadows), a slow sheen, a live
 * "in range" readout. Hover scatters and click bursts come from GlyphKit.
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C && C.GlyphKit;
  if (!K) return;
  var TAU = Math.PI * 2, MONO = K.MONO;
  var DIG = K.encode('0123456789'), DOT = K.encode('·')[0], COLON = K.encode(':')[0];
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function eio(x) { x = clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function frac(x) { return x - Math.floor(x); }

  /* Signs are drawn in a 100-unit-high box, y down, into three colour channels:
     red = neutral digits, green = cherry digits, blue = a cherry ball, shaded as a sphere. */
  function stroke(x, w) { x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#f00'; x.stroke(); }
  function ball(x, cx, cy, r) { x.fillStyle = '#00f'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); return [cx, cy, r]; }
  var SIGNS = {
    // a question mark whose hook is the stem and whose dot is the fruit
    ask: { w: 62, paint: function (x) {
      x.beginPath(); x.moveTo(8, 25); x.bezierCurveTo(10, 4, 27, 1, 34, 1); x.bezierCurveTo(50, 1, 58, 11, 58, 23); x.bezierCurveTo(58, 40, 33, 40, 33, 60);
      stroke(x, 11);
      return ball(x, 33, 84, 16);
    } },
    risk: { w: 40, paint: function (x) {
      x.beginPath(); x.moveTo(24, 3); x.bezierCurveTo(17, 20, 18, 42, 20, 58);
      stroke(x, 11);
      return ball(x, 20, 83, 17);
    } },
    terms: { w: 58, paint: function (x) {
      x.beginPath(); x.moveTo(49, 16); x.bezierCurveTo(46, 5, 36, 1, 29, 1); x.bezierCurveTo(16, 1, 9, 9, 9, 18); x.bezierCurveTo(9, 38, 52, 38, 52, 58); x.bezierCurveTo(52, 66, 47, 71, 41, 73);
      stroke(x, 9);
      x.beginPath(); x.moveTo(9, 84); x.bezierCurveTo(12, 95, 22, 99, 29, 99); x.bezierCurveTo(42, 99, 49, 91, 49, 82); x.bezierCurveTo(49, 62, 6, 62, 6, 42); x.bezierCurveTo(6, 34, 11, 29, 17, 27);
      stroke(x, 9);
      return null;
    } },
    // a padlock with the cherry for a keyhole
    privacy: { w: 74, paint: function (x) {
      x.beginPath(); x.moveTo(17, 46); x.lineTo(17, 26); x.bezierCurveTo(17, 10, 26, 3, 37, 3); x.bezierCurveTo(48, 3, 57, 10, 57, 26); x.lineTo(57, 46); stroke(x, 9);
      x.fillStyle = '#f00'; x.fillRect(3, 44, 68, 54);
      x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(37, 71, 17.5, 0, TAU); x.fill(); x.globalCompositeOperation = 'source-over';
      return ball(x, 37, 71, 13);
    } }
  };

  function Glyph404(canvas, host, name) {
    var sign = SIGNS[name], BV = null;
    var cols = 0, rows = 0, colW = 0, rowH = 0, narrow = false;
    var N = 0, TX, TY, CH, ED, R0, R1, R2, LOST, LAND, mask = null;
    var cx = 0, cy = 0, ringX = 0, ringY = 0, inRange = 1, shown = '', flashT = -9;

    var k = K.Engine(canvas, {
      eventTarget: host || canvas,
      intro: false,
      hover: { r: 110, push: 40 },
      build: function (k) {
        narrow = k.cssW < 520;
        var A = k.font(narrow ? 7.6 : 9.4), D = k.dpr;
        colW = A.adv * 1.12; rowH = A.ch * 0.84;
        cols = Math.floor(k.W / colW); rows = Math.floor(k.H / rowH);
        // desktop: the canvas spans the whole frame, the figure sits top-right above the copy
        cx = k.W * (narrow ? 0.5 : sign ? 0.66 : 0.6); cy = k.H * (narrow ? 0.5 : sign ? 0.5 : 0.39);
        ringX = k.W * (narrow ? 0.4 : sign ? 0.27 : 0.3); ringY = k.H * (narrow ? 0.2 : 0.15);

        // rasterise "404" in cell space (1 unit = one column width), 3x supersampled
        var SS = 3, ar = colW / rowH, uh = rows / ar;
        var off = document.createElement('canvas'); off.width = cols * SS; off.height = rows * SS;
        var x = off.getContext('2d', { willReadFrequently: true }), bl = null;
        x.setTransform(SS, 0, 0, SS * ar, 0, 0);
        if (sign) {
          var q = Math.min(uh * (narrow ? 0.74 : 0.66), cols * 0.5 / sign.w * 100) / 100;
          x.translate(cx / colW - sign.w * q / 2, (cy / rowH) / ar - 50 * q); x.scale(q, q);
          bl = sign.paint(x);
          x.setTransform(1, 0, 0, 1, 0, 0);
        } else {
        var F = 100, chars = ['4', '0', '4'];
        x.font = '700 ' + F + 'px "Instrument Sans", system-ui, sans-serif';
        var gap = F * 0.06, ws = chars.map(function (c) { return x.measureText(c).width; });
        var tw = ws[0] + ws[1] + ws[2] + gap * 2;
        var fit = Math.min(cols * (narrow ? 0.88 : 0.58) / tw, uh * (narrow ? 0.62 : 0.5) / (F * 0.72));
        F *= fit; gap *= fit; ws = ws.map(function (w) { return w * fit; }); tw *= fit;
        x.font = '700 ' + F + 'px "Instrument Sans", system-ui, sans-serif';
        x.textBaseline = 'alphabetic';
        var m = x.measureText('4'), asc = m.actualBoundingBoxAscent || F * 0.72;
        var base = (cy / rowH) / ar + asc / 2, left = (cx / colW) - tw / 2;
        // one colour channel per character, so each cell knows which digit it belongs to
        var fills = ['#f00', '#0f0', '#00f'], px = left;
        for (var c = 0; c < 3; c++) { x.fillStyle = fills[c]; x.fillText(chars[c], px, base); px += ws[c] + gap; }
        }
        var img = x.getImageData(0, 0, off.width, off.height).data;
        mask = new Int8Array(cols * rows).fill(-1);
        for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
          var p = (((j * SS + 1) * off.width) + i * SS + 1) * 4;
          if (img[p + 3] < 128) continue;
          mask[j * cols + i] = img[p] > 127 ? 0 : img[p + 1] > 127 ? 1 : sign ? 3 : 2;
        }
        var list = [];
        for (var mq = 0; mq < cols * rows; mq++) if (mask[mq] >= 0) list.push(mq);
        N = list.length;
        TX = new Float32Array(N); TY = new Float32Array(N); CH = new Uint8Array(N); ED = new Float32Array(N);
        R0 = new Float32Array(N); R1 = new Float32Array(N); R2 = new Float32Array(N);
        LOST = new Uint8Array(N); LAND = new Float32Array(N); BV = new Float32Array(N);
        var r = C.rng ? C.rng(404) : Math.random, mnX = 1e9, mxX = -1e9;
        for (var n = 0; n < N; n++) {
          var id = list[n], ii = id % cols, jj = (id / cols) | 0;
          TX[n] = (ii + 0.5) * colW; TY[n] = (jj + 0.5) * rowH; CH[n] = mask[id];
          mnX = Math.min(mnX, TX[n]); mxX = Math.max(mxX, TX[n]);
          var e = 0;
          if (ii === 0 || mask[id - 1] < 0) e++; if (ii === cols - 1 || mask[id + 1] < 0) e++;
          if (jj === 0 || mask[id - cols] < 0) e++; if (jj === rows - 1 || mask[id + cols] < 0) e++;
          ED[n] = e ? 1 : 0;
          R0[n] = r(); R1[n] = r(); R2[n] = r();
          LOST[n] = R2[n] < 0.1 ? 1 : 0;      // these never find their way back
          if (CH[n] === 3) {                  // the fruit: lit from the upper left, like the home cherry
            var bx = cx - sign.w * q * colW / 2 + bl[0] * q * colW, by = cy - 50 * q * colW + bl[1] * q * colW, br = bl[2] * q * colW;
            var ux = (TX[n] - bx) / br, uy = (TY[n] - by) / br, uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy));
            BV[n] = clamp(0.1 + 0.8 * Math.max(0, -0.46 * ux - 0.58 * uy + 0.67 * uz) + 0.5 * Math.pow(Math.max(0, -0.36 * ux - 0.42 * uy + 0.83 * uz), 18), 0.08, 1.04);
          }
        }
        for (n = 0; n < N; n++) LAND[n] = 0.5 + ((TX[n] - mnX) / (mxX - mnX || 1)) * 0.9 + R0[n] * 1.1;
      },
      draw: function (k) {
        var ctx = k.ctx, D = k.dpr, red = k.reduced, t = red ? 60 : k.t - Math.max(0, k.introT0);
        var tt = k.t, n, i;
        var px = k.parX, py = k.parY;
        // extrusion direction follows the pointer a little: depth from parallax, not a shadow
        var exX = (0.6 - px * 0.9) * colW * 0.85, exY = (0.55 - py * 0.9) * rowH * 0.55, E = narrow ? 3 : 4;
        var ca = Math.cos(-0.12), sa = Math.sin(-0.12), placed = 0;
        // sheen: a soft diagonal band crossing the figure every ~7 s
        var sheen = red ? -9 : frac(tt / 7.2) * 1.8 - 0.4;

        // back layer: the extruded sides, drawn as dim dots where the face does not cover them
        for (n = 0; n < N; n++) {
          if (!ED[n]) continue;
          var bl = blend(n, t);
          if (bl < 0.98) continue;
          for (var d = E; d >= 1; d--) {
            var ex = TX[n] + exX * d, ey = TY[n] + exY * d;
            var ci = (ex / colW) | 0, cj = (ey / rowH) | 0;
            if (ci >= 0 && cj >= 0 && ci < cols && cj < rows && mask[cj * cols + ci] >= 0) continue;
            var fx = k.place(ex, ey, 1, 0, R0[n], R1[n], R2[n]);
            k.glyph(d <= 2 ? COLON : DOT, CH[n] === 1 || CH[n] === 3 ? K.CHERRY : K.NEUTRAL, 0.72 - d * 0.1, fx.x, fx.y, 1, 1 - d * 0.12);
          }
        }

        // ring glyphs behind the figure first, then the face, then the near half of the ring
        for (var pass = 0; pass < 3; pass++) {
          for (n = 0; n < N; n++) {
            var b = blend(n, t), onRing = b < 0.999;
            if (pass === 1 && onRing) continue;
            if (pass !== 1 && !onRing) continue;
            var X = TX[n], Y = TY[n], depth = 1, v, ramp = CH[n] === 1 || CH[n] === 3 ? K.CHERRY : K.NEUTRAL, g;
            if (onRing) {
              // orbit: tilted ellipse around the figure, each glyph on its own lane
              var w = 0.11 + R1[n] * 0.12, ang = R0[n] * TAU + tt * w * (R2[n] < 0.5 ? 1 : 1.25);
              var lane = 0.82 + R1[n] * 0.36, cs = Math.cos(ang), sn = Math.sin(ang);
              var ox = cs * ringX * lane, oy = sn * ringY * lane + (R2[n] - 0.5) * ringY * 0.5;
              var rx = cx + ox * ca - oy * sa, ry = cy + ox * sa + oy * ca;
              depth = sn;                                   // >0: in front of the figure
              if ((pass === 0) !== (depth < 0) && b < 0.5) continue;
              if (pass === 0 && b >= 0.5) continue;        // half-landed glyphs draw with the near ring
              X = rx + (TX[n] - rx) * b; Y = ry + (TY[n] - ry) * b;
            } else placed++;
            var fx2 = k.place(X, Y, 1, 0, R0[n], R1[n], R2[n]);
            if (onRing) {
              g = DIG[(((n * 7 + ((tt * 2.2 + R0[n] * 9) | 0) * 13) >>> 0) % 10)];
              v = 0.36 + 0.4 * (depth * 0.5 + 0.5) + b * 0.3 + fx2.v;
              k.glyph(fx2.scr ? k.scrambled(n, 4) : g, ramp, v, fx2.x, fx2.y, 1, (0.5 + 0.5 * (depth * 0.5 + 0.5)) * Math.min(1, t * 1.5));
              continue;
            }
            // settled face: digits re-print every few seconds, light from the top-left, bright rim
            var cyc = tt * 0.32 + R0[n] * 11, since = frac(cyc);
            g = DIG[((n * 31 + Math.floor(cyc) * 17) >>> 0) % 10];
            var u = (TX[n] / k.W) * 0.7 + (TY[n] / k.H) * 0.5;
            v = 0.3 + 0.36 * (1 - TY[n] / k.H) + (ED[n] ? 0.26 : 0) + 0.4 * Math.exp(-Math.pow((u - sheen) / 0.07, 2)) + fx2.v;
            if (CH[n] === 3) v = BV[n] + 0.25 * Math.exp(-Math.pow((u - sheen) / 0.07, 2)) + fx2.v;
            if (since < 0.04 && !red) v += 0.35;
            var re = landedAge(n, t);
            if (re < 0.14) v = 1.1; else if (re < 0.7) v += (0.7 - re) * 0.7;
            k.glyph(fx2.scr ? k.scrambled(n, 2) : g, ramp, v, fx2.x, fx2.y, 1, 1);
          }
        }
        ctx.globalAlpha = 1;

        if (sign) return;
        // readout: how much of the figure is in range right now
        inRange += (placed / Math.max(1, N) - inRange) * Math.min(1, k.dt * 4 || 1);
        var txt = (inRange * 100).toFixed(1) + '%';
        if (txt !== shown) { if (Math.abs(parseFloat(txt) - parseFloat(shown || '0')) >= 0.1) flashT = tt; shown = txt; }
        ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
        ctx.font = '500 ' + 9 * D + 'px ' + MONO; ctx.fillStyle = 'rgba(242,240,241,.5)';
        ctx.fillText('IN RANGE', k.W - k.edge, 26 * D);
        ctx.font = '500 ' + 15 * D + 'px ' + MONO; ctx.fillStyle = tt - flashT < 0.14 ? '#ff8c9c' : '#fff';
        ctx.fillText(shown, k.W - k.edge, 44 * D);
      }
    });

    // 0 = on the ring, 1 = in place. Lost glyphs never land; the rest land once in
    // the intro, then take turns drifting out for a couple of seconds.
    function cycle(n, a) { var P = 11 + R2[n] * 16, ph = frac(a / P + R1[n]); return { P: P, ph: ph, dur: 2.8 / P, a0: a - ph * P }; }
    function blend(n, t) {
      if (LOST[n]) return 0;
      if (k.reduced) return 1;
      var land = eio((t - LAND[n]) / 0.9);
      if (land < 1) return land;
      var c = cycle(n, t - LAND[n] - 0.9);
      if (c.a0 < 1.6 || c.ph > c.dur) return 1;
      var q = c.ph / c.dur;
      return 1 - eio(Math.min(1, q * 3.2)) * (1 - eio(Math.max(0, (q - 0.55) / 0.45)));
    }
    // seconds since the glyph last arrived in place (for the landing spark)
    function landedAge(n, t) {
      if (k.reduced) return 9;
      var a = t - LAND[n] - 0.9;
      if (a < 0) return 9;
      var c = cycle(n, a), back = 9;
      if (c.ph > c.dur && c.a0 >= 1.6) back = (c.ph - c.dur) * c.P;
      return Math.min(a, back);
    }
    return k;
  }

  C.Glyph404 = Glyph404;
})();
