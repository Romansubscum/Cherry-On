/*
 * GlyphStack: the monthly research notes as a fanned stack of sheets, each
 * sheet written in glyphs (note header, title, research figures). The front
 * sheet is the note in progress and keeps typing itself.
 *
 * Same handling as the home cherry: glyphs assemble on load, scatter and
 * scramble around the cursor, the stack follows the pointer, drag spins it
 * with inertia and a click sends a burst through the glyphs.
 *
 * Sprites come from a pre-shaded atlas (two ramps: cherry for the draft, neutral
 * for published notes) and go out in one WebGL draw call, or one by one on the
 * 2D canvas where WebGL 2 is missing (Batch in glyph-kit.js).
 */
(function () {
  'use strict';
  var C = window.Cherry;
  var GLYPHS = ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:;%+-/$#*()<>=_|~@!?^σΔ±·';
  var NG = GLYPHS.length, GI = {};
  for (var gi = 0; gi < NG; gi++) GI[GLYPHS[gi]] = gi;
  var MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  var RAMPS = [
    ['#2b0710', '#45091a', '#5f0c22', '#7a0f2a', '#961332', '#b2173a', '#cc1d42', '#e2294c', '#f04b66', '#fb7488', '#ffa3b0', '#ffd9de', '#ffffff'],
    ['#232428', '#2e2f34', '#3a3b40', '#4b4c52', '#5e5f66', '#72737a', '#88898f', '#9e9fa5', '#b4b5ba', '#c9cace', '#dcdde0', '#ecedef', '#ffffff']
  ];
  var NS = 13;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function easeOut(x) { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); }

  // sheet geometry, world units
  var SW = 1.0, SH = 1.32, ROWS = 25, ROW = SH / ROWS, COLS = 31, COL = SW / COLS;
  var NOTES = [
    { n: '06', when: 'OCT 2026', title: 'DRAFT · IN PROGRESS', draft: true },
    { n: '05', when: 'SEP 2026', title: 'PORTFOLIO REVIEW' },
    { n: '04', when: 'AUG 2026', title: 'RANGE MANAGEMENT' },
    { n: '03', when: 'JUL 2026', title: 'ON-CHAIN EXECUTION' },
    { n: '02', when: 'JUN 2026', title: 'RISK LIMITS' }
  ];

  function sheetText(note, r) {
    var W2 = COLS - 2;                                   // col 0 = punch holes, col 1 = margin
    function pick(a) { return a[(r() * a.length) | 0]; }
    function pad(str, n) { str = String(str); while (str.length < n) str += ' '; return str.slice(0, n); }
    function fig() {
      var k = r();
      if (k < 0.16) return 'σ ' + (38 + r() * 30).toFixed(1) + '%';
      if (k < 0.3) return 'range ±' + (2 + r() * 4).toFixed(1) + '%';
      if (k < 0.42) return 'IL -' + (r() * 0.8).toFixed(2) + '%';
      if (k < 0.54) return 'fees +' + (r() * 1.6).toFixed(2) + '%';
      if (k < 0.64) return 'Δ ' + (r() < 0.5 ? '+' : '-') + (r() * 0.06).toFixed(3);
      if (k < 0.74) return pick(['ETH/USDC', 'WBTC/ETH', 'ARB/USDC', 'cbBTC/USDC']) + ' ' + C.fmt(r() < 0.5 ? 3000 + r() * 400 : 0.6 + r() * 0.4, 2);
      if (k < 0.84) return 're-brackets ' + ((4 + r() * 20) | 0);
      return pick(['window 30d', 'hedge open', 'tick', 'calibration', 'vol regime', 'drift', 'depth', 'model', 'observed']);
    }
    function line() { var t2 = ''; while (t2.length < W2 - 4) t2 += fig() + '  '; return t2.slice(0, W2); }
    // sparkline: 4 rows x 3 levels per row ('_' low, '-' mid, '^' high)
    var ser = [], v = 0.35, dv = 0, i;
    for (i = 0; i < W2; i++) { dv = dv * 0.7 + (r() - 0.46) * 0.12; v = clamp(v + dv, 0.02, 0.98); ser.push(v); }
    var spark = ['', '', '', ''].map(function (x, row) {
      var t3 = '';
      for (var c = 0; c < W2; c++) {
        var L = Math.min(11, (ser[c] * 12) | 0), rr = 3 - ((L / 3) | 0);
        t3 += rr === row ? '_-^'[L % 3] : row === 3 ? '.' : ' ';
      }
      return t3;
    });
    var rows = [];
    rows.push('NOTE ' + note.n + ' · ' + note.when);
    rows.push('');
    rows.push(note.title);
    rows.push('______________________________'.slice(0, W2));
    rows.push(line());
    rows.push(line());
    rows.push('');
    rows.push(pad('FEE APR, 30D', W2 - 7) + '+' + (4 + r() * 6).toFixed(1) + '%');
    spark.forEach(function (x) { rows.push(x); });
    rows.push('M01      M02      M03      M04'.slice(0, W2));
    rows.push('');
    rows.push(pad('POOL', 10) + pad('RANGE', 7) + pad('FEES', 6) + 'IL');
    ['ETH/USDC', 'WBTC/ETH', 'ARB/USDC'].forEach(function (pool) {
      rows.push(pad(pool, 10) + pad('±' + (2 + r() * 4).toFixed(1) + '%', 7) + pad('+' + (r() * 1.6).toFixed(2), 6) + '-' + (r() * 0.8).toFixed(2));
    });
    rows.push('');
    rows.push('IL(k) = 2(k)^0.5/(1+k) - 1');
    rows.push('');
    rows.push('p.' + note.n + '      cherry research');
    while (rows.length < ROWS) rows.splice(rows.length - 1, 0, '');
    rows.length = ROWS;
    var HOLES = { 3: 1, 12: 1, 21: 1 };
    return rows.map(function (t4, row) {
      var a = new Uint8Array(COLS);
      if (HOLES[row]) a[0] = GI.o;
      for (var c = 0; c < W2; c++) { var g = GI[t4[c]]; a[c + 2] = c < t4.length ? (g === undefined ? GI['?'] : g) : 0; }
      return a;
    });
  }

  function buildAtlas(fontPx) {
    var c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: !!(C.GlyphBatch && C.GlyphBatch.ready()) });
    var font = '500 ' + fontPx + 'px ' + MONO;
    x.font = font;
    var adv = x.measureText('0').width;
    var cw = Math.ceil(adv + 2), ch = Math.ceil(fontPx * 1.3);
    c.width = cw * NG; c.height = ch * NS * RAMPS.length;
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (var r = 0; r < RAMPS.length; r++) for (var s = 0; s < NS; s++) {
      x.fillStyle = RAMPS[r][s];
      for (var g = 1; g < NG; g++) x.fillText(GLYPHS[g], g * cw + cw / 2, (r * NS + s) * ch + ch / 2 + fontPx * 0.04);
    }
    return { c: c, cw: cw, ch: ch };
  }

  function GlyphStack(canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, calm = 0;
    var et = opts.eventTarget || canvas;
    var dpr = 1, W = 0, H = 0, ppu = 1, ox = 0, oy = 0, atlas = null, ready = false;
    var batch = null; // all glyphs of a sheet in one draw call (Batch in js/glyph-kit.js); null: one by one
    function flush() { if (batch) batch.flush(ctx, atlas, W, H); }
    var sheets = [], t = 0, lastT = 0, running = false, raf = 0, visible = false;
    var st = { yaw: -0.06, pitch: 0.1, userYaw: 0, yawV: 0, parX: 0, parY: 0, introT0: -1 };
    var mouse = { x: -9999, y: -9999, sx: -9999, sy: -9999, inside: false, hov: 0, down: false, lx: 0, moved: 0, t: 0 };
    var burst = { t: -10, x: 0, y: 0 };
    var CAM = 4.2, YAW0 = -0.06, PITCH0 = 0.1, lift = 0;

    function build() {
      var f = C.fit(canvas);
      dpr = f.dpr; W = f.W; H = f.H;
      canvas.width = W; canvas.height = H;
      var narrow = f.w < 520;
      ppu = Math.min(f.h * (narrow ? 0.74 : 0.62), f.w * (narrow ? 0.62 : 0.46)) / SH;
      ox = W * (opts.cx || (narrow ? 0.46 : 0.66)); oy = H * (opts.cy || (narrow ? 0.54 : 0.52));
      if (C.GlyphBatch) C.GlyphBatch.drop(atlas);
      atlas = buildAtlas(Math.max(6, ROW * ppu * dpr * 0.78));
      var r = C.rng(opts.seed || 2026);
      sheets = NOTES.map(function (note, i) {
        var rnd = new Float32Array(ROWS * COLS * 3);
        for (var k = 0; k < rnd.length; k++) rnd[k] = r();
        return { note: note, i: i, rows: sheetText(note, r), rnd: rnd };
      });
      if (narrow) centerFan();
      ready = true;
    }

    // phones: the fan leans to one side, so centre its real outline (rest pose) in the canvas
    function centerFan() {
      var keep = [cy, sy, cp, sp], q = [0, 0, 0, 0], x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      cy = Math.cos(YAW0); sy = Math.sin(YAW0); cp = Math.cos(PITCH0); sp = Math.sin(PITCH0);
      ox = W / 2; oy = H / 2;
      sheets.forEach(function (s) {
        var pose = sheetPose(s.i), ca = Math.cos(pose.ang), sa = Math.sin(pose.ang);
        [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0]].forEach(function (c) {
          sheetPoint(s, pose, ca, sa, c[0], c[1], q);
          x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
        });
      });
      ox += W / 2 - (x0 + x1) / 2; oy += H / 2 - (y0 + y1) / 2;
      cy = keep[0]; sy = keep[1]; cp = keep[2]; sp = keep[3];
    }

    // sheet i: fanned like a hand of cards around a pivot below the stack, set back in depth
    function sheetPose(i) {
      // a staircase in depth: each older note sits further back, to the left and a little higher
      var spread = i * (0.075 + 0.008 * Math.sin(calm * 0.6 + i));
      return { ang: spread, dz: -i * 0.34, dx: -i * 0.17, dy: i * 0.1 };
    }

    var cy, sy, cp, sp;
    function project(x, y, z, out) {
      var x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      var y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      var ps = CAM / (CAM - z2);
      out[0] = ox + x1 * ps * ppu * dpr; out[1] = oy - y2 * ps * ppu * dpr; out[2] = z2; out[3] = ps;
      return out;
    }
    var PT = [0, 0, 0, 0];
    // paper curl; the front sheet now and then lifts its top-right corner like a page being turned
    function curl(s, u, v0) {
      var z = 0.07 * Math.sin(u * 3.1) * (1 - v0) + 0.04 * Math.sin(calm * 0.9 + s.i + u * 2) * u * (1 - v0);
      if (s.i === 0 && lift > 0) { var c = u * (1 - v0); z += lift * 0.34 * c * c * c; }
      return z;
    }
    function sheetPoint(s, pose, ca, sa, u, v0, out) {
      var lx = (u - 0.5) * SW, ly = (0.5 - v0) * SH;
      var lz = curl(s, u, v0);
      var px = lx, py = ly + SH * 0.9;
      return project(px * ca - py * sa + pose.dx, px * sa + py * ca - SH * 0.9 + pose.dy, lz + pose.dz, out);
    }
    // a nearer sheet hides what is behind it: clear its outline (plus a thin gap)
    // before drawing its glyphs. No fill is painted; the page grid shows through.
    var EDGE = [];
    function occlude(s, pose, ca, sa) {
      var M = 0.035, n = 8, k, q = [0, 0, 0, 0];
      EDGE.length = 0;
      for (k = 0; k <= n; k++) { sheetPoint(s, pose, ca, sa, -M + (1 + 2 * M) * k / n, -M, q); EDGE.push(q[0], q[1]); }
      for (k = 1; k <= n; k++) { sheetPoint(s, pose, ca, sa, 1 + M, -M + (1 + 2 * M) * k / n, q); EDGE.push(q[0], q[1]); }
      for (k = n - 1; k >= 0; k--) { sheetPoint(s, pose, ca, sa, -M + (1 + 2 * M) * k / n, 1 + M, q); EDGE.push(q[0], q[1]); }
      for (k = n - 1; k >= 1; k--) { sheetPoint(s, pose, ca, sa, -M, -M + (1 + 2 * M) * k / n, q); EDGE.push(q[0], q[1]); }
      flush();
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.beginPath();
      for (k = 0; k < EDGE.length; k += 2) ctx[k ? 'lineTo' : 'moveTo'](EDGE[k], EDGE[k + 1]);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 7 * dpr; ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    var GX = new Float32Array(ROWS * COLS), GY = new Float32Array(ROWS * COLS), GL = new Float32Array(ROWS * COLS);
    var DOTG = GI['·'];
    // one glyph on the sheet plane at (u, v0), lifted dz off the paper, optionally rotated in-plane
    function sheetGlyph(s, pose, ca, sa, sx0, sy0, u, v0, dz, g, rp, val, alpha, rot) {
      var lx = (u - 0.5) * SW, ly = (0.5 - v0) * SH, lz = curl(s, clamp(u, 0, 1), clamp(v0, 0, 1)) + dz;
      var px = lx, py = ly + SH * 0.9;
      project(px * ca - py * sa + pose.dx, px * sa + py * ca - SH * 0.9 + pose.dy, lz + pose.dz, PT);
      var x = PT[0], y = PT[1];
      // the sheet's screen axes, from the middle of the projected grid
      var m = ((ROWS / 2) | 0) * COLS + ((COLS / 2) | 0);
      var ax = (GX[m + 1] - GX[m - 1]) / 2, ay = (GY[m + 1] - GY[m - 1]) / 2, bx = (GX[m + COLS] - GX[m - COLS]) / 2, by = (GY[m + COLS] - GY[m - COLS]) / 2;
      if (rot) {
        var c = Math.cos(rot), sn = Math.sin(rot), exx = ax / COL, exy = ay / COL, eyx = bx / ROW, eyy = by / ROW;
        ax = (c * exx + sn * eyx) * COL; ay = (c * exy + sn * eyy) * COL;
        bx = (-sn * exx + c * eyx) * ROW; by = (-sn * exy + c * eyy) * ROW;
      }
      // cursor scatter and click burst, like the sheet glyphs
      if (mouse.hov > 0.002) {
        var hr = 120 * dpr, dx = x - mouse.sx, dy = y - mouse.sy, d2 = dx * dx + dy * dy;
        if (d2 < hr * hr) { var d = Math.sqrt(d2) + 0.01, f = 1 - d / hr; f = f * f * mouse.hov; x += dx / d * f * 46 * dpr; y += dy / d * f * 46 * dpr; val += f * 0.6; }
      }
      var bt = t - burst.t;
      if (bt < 1.6) {
        var bxx = x - burst.x, byy = y - burst.y, bd2 = bxx * bxx + byy * byy, fall = Math.exp(-bd2 / (2 * 230 * dpr * 230 * dpr));
        if (fall > 0.01) { var bd = Math.sqrt(bd2) + 0.01, amp = Math.exp(-3.2 * bt) * (1 - Math.exp(-22 * bt)) * 120 * dpr * fall; x += bxx / bd * amp; y += byy / bd * amp; }
      }
      var A = atlas, shade = val > 1.02 ? NS - 1 : clamp((val * (NS - 2)) | 0, 1, NS - 2);
      if (batch) { batch.push(ax / sx0, ay / sx0, bx / sy0, by / sy0, x, y, clamp(alpha, 0, 1), g, rp * NS + shade); return; }
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.setTransform(ax / sx0, ay / sx0, bx / sy0, by / sy0, x, y);
      ctx.drawImage(A.c, g * A.cw, (rp * NS + shade) * A.ch, A.cw, A.ch, -A.cw / 2, -A.ch / 2, A.cw, A.ch);
    }
    function drawDraftDeco(s, pose, ca, sa, sx0, sy0, k) {
      var i, n;
      // paper clip over the top edge: two nested wire loops (stadiums), a glint runs along the wire
      function stadium(cxw, topw, w, h, phase) {
        var r = w / 2, straight = h - w, per = 2 * straight + Math.PI * w, step = COL * 0.5;
        n = Math.ceil(per / step);
        for (i = 0; i < n; i++) {
          var d = per * i / n, x, y;
          if (d < straight) { x = cxw - r; y = topw + r + d; }
          else if (d < straight + Math.PI * r) { var a1 = (d - straight) / r; x = cxw - r * Math.cos(a1); y = topw + r + straight + r * Math.sin(a1); }
          else if (d < 2 * straight + Math.PI * r) { x = cxw + r; y = topw + r + straight - (d - straight - Math.PI * r); }
          else { var a2 = (d - 2 * straight - Math.PI * r) / r; x = cxw + r * Math.cos(a2); y = topw + r - r * Math.sin(a2); }
          var glint = 0.5 + 0.5 * Math.sin(d * 9 - calm * 2.4 + phase);
          sheetGlyph(s, pose, ca, sa, sx0, sy0, 0.88 + x / SW, y / SH, 0.02, DOTG, 1, 0.45 + 0.5 * glint * glint, k, 0);
        }
      }
      stadium(0, -0.075, 0.075, 0.32, 0);
      stadium(0.006, -0.035, 0.046, 0.22, 1.7);
      // DRAFT stamp, bottom right, slightly turned, worn (some border glyphs missing)
      var rot = -0.1, u0 = 0.68, v0s = 0.895, Wc = 15, lines = ['===============', '|  D R A F T  |', '|  NOTE  06   |', '==============='];
      for (var row = 0; row < lines.length; row++) for (var c = 0; c < Wc; c++) {
        var ch = lines[row][c];
        if (!ch || ch === ' ') continue;
        var h = Math.sin((row * 31 + c) * 12.9898) * 43758.5453; h -= Math.floor(h);
        if ((ch === '=' || ch === '|') && h < 0.18) continue;
        var dxw = (c - (Wc - 1) / 2) * COL, dyw = (row - 1.5) * ROW;
        var xw = dxw * Math.cos(rot) - dyw * Math.sin(rot), yw = dxw * Math.sin(rot) + dyw * Math.cos(rot);
        sheetGlyph(s, pose, ca, sa, sx0, sy0, u0 + xw / SW, v0s + yw / SH, 0.004, GI[ch], 0, 0.62 + h * 0.2, k * (0.75 + h * 0.25), rot);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    var LX = -0.38, LY = 0.52, LZ = 0.76;
    var sweepAt = null, SF = { x: 0, y: 0, a: 1, v: 0, scr: 0, skip: false };
    function drawSheet(s, alphaPart) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      var pose = sheetPose(s.i), ca = Math.cos(pose.ang), sa = Math.sin(pose.ang);
      var A = atlas, img = A.c, cw = A.cw, chh = A.ch;
      var ramp = s.note.draft ? 0 : 1;
      var sx0 = COL * ppu * dpr, sy0 = ROW * ppu * dpr;
      // clear brightness steps from front to back
      var depthFade = [1, 0.8, 0.6, 0.44, 0.32][s.i] || 0.26;
      if (st.introT0 >= 0 && t - st.introT0 > 0.9) occlude(s, pose, ca, sa);
      // project the sheet's grid and shade it from the curled surface normal
      var row, col, k, e2 = 0.02;
      for (row = 0; row < ROWS; row++) {
        var v0 = row / (ROWS - 1);
        for (col = 0; col < COLS; col++) {
          var u = col / (COLS - 1);
          sheetPoint(s, pose, ca, sa, u, v0, PT);
          k = row * COLS + col; GX[k] = PT[0]; GY[k] = PT[1];
          var dzx = (curl(s, u + e2, v0) - curl(s, u - e2, v0)) / (2 * e2 * SW);
          var dzy = -(curl(s, u, v0 + e2) - curl(s, u, v0 - e2)) / (2 * e2 * SH);
          var nx0 = -dzx, ny0 = -dzy, nz0 = 1, nl = Math.sqrt(nx0 * nx0 + ny0 * ny0 + 1);
          var nx = (nx0 * ca - ny0 * sa) / nl, ny = (nx0 * sa + ny0 * ca) / nl, nz = nz0 / nl;
          var x1 = nx * cy + nz * sy, z1 = -nx * sy + nz * cy;
          var y2 = ny * cp - z1 * sp, z2 = ny * sp + z1 * cp;
          if (z2 < 0) { x1 = -x1; y2 = -y2; z2 = -z2; }      // seen from behind after a spin
          GL[k] = clamp(x1 * LX + y2 * LY + z2 * LZ, 0, 1);
        }
      }
      // the draft types itself, row by row, on a loop
      var typed = Infinity;
      if (s.note.draft && !reduced) typed = ((t * 55 + 430) % (ROWS * COLS + 260)) | 0;   // starts part-written
      for (row = 0; row < ROWS; row++) {
        var codes = s.rows[row], vr = row / (ROWS - 1);
        var r0 = row > 0 ? row - 1 : row, r1 = row < ROWS - 1 ? row + 1 : row;
        for (col = 0; col < COLS; col++) {
          var g = codes[col];
          var idx = row * COLS + col;
          if (idx > typed) g = 0;                         // not typed yet: bare paper
          var paper = g === 0, edge = row === 0 || row === ROWS - 1 || col === 0 || col === COLS - 1;
          if (paper) { if (!edge && (row + col) % 2) continue; g = DOTG; }
          var x = GX[idx], y = GY[idx];
          // the glyph's own axes on screen: neighbours along the row and down the column
          var c0 = col > 0 ? col - 1 : col, c1 = col < COLS - 1 ? col + 1 : col;
          var ax = (GX[row * COLS + c1] - GX[row * COLS + c0]) / (c1 - c0), ay = (GY[row * COLS + c1] - GY[row * COLS + c0]) / (c1 - c0);
          var bx = (GX[r1 * COLS + col] - GX[r0 * COLS + col]) / (r1 - r0), by = (GY[r1 * COLS + col] - GY[r0 * COLS + col]) / (r1 - r0);
          var ri = idx * 3, a = alphaPart * depthFade, scr = false, boost = 0;
          // intro: glyphs fly in from below
          if (st.introT0 >= 0 && !reduced) {
            var p = (t - st.introT0 - (0.1 + s.i * 0.12 + s.rnd[ri] * 0.7 + vr * 0.3)) / 0.9;
            if (p <= 0) continue;
            if (p < 1) {
              var e = easeOut(p), sx0b = x + (s.rnd[ri + 1] - 0.5) * W * 0.5, sy0b = H * (1.05 + s.rnd[ri + 2] * 0.2);
              x = sx0b + (x - sx0b) * e; y = sy0b + (y - sy0b) * e; a *= Math.min(1, p * 2.5);
              if (p < 0.8) scr = true;
            }
          }
          // hover scatter
          if (mouse.hov > 0.002) {
            var hr = 120 * dpr, dx = x - mouse.sx, dy = y - mouse.sy, d2 = dx * dx + dy * dy;
            if (d2 < hr * hr) {
              var d = Math.sqrt(d2) + 0.01, f = 1 - d / hr; f = f * f * mouse.hov;
              x += dx / d * f * 46 * dpr; y += dy / d * f * 46 * dpr;
              boost += f * 0.9; if (f > 0.1) scr = true;
            }
          }
          // click burst
          var bt = t - burst.t;
          if (bt < 1.6) {
            var bxx = x - burst.x, byy = y - burst.y, bd2 = bxx * bxx + byy * byy, sg = 230 * dpr;
            var fall = Math.exp(-bd2 / (2 * sg * sg));
            if (fall > 0.01) {
              var bd = Math.sqrt(bd2) + 0.01;
              var amp = Math.exp(-3.2 * bt) * (1 - Math.exp(-22 * bt)) * 120 * dpr * fall * (0.6 + s.rnd[ri + 2] * 0.8);
              x += bxx / bd * amp; y += byy / bd * amp;
              if (amp > 6 * dpr) scr = true;
              boost += amp / (120 * dpr) * 0.6;
            }
          }
          if (scr) g = 1 + (((idx * 7919 + s.i * 104729 + ((t * 14) | 0) * 31) >>> 0) % (NG - 2));
          // the next section's edge lifts glyphs off the sheets as it slides over the hero (js/flow.js)
          if (sweepAt) {
            SF.x = x; SF.y = y; SF.a = a; SF.v = 0; SF.scr = 0; SF.skip = false;
            C.Flow.sweep(SF, sweepAt, s.rnd[ri], s.rnd[ri + 1], s.rnd[ri + 2], t, dpr);
            if (SF.skip) continue;
            x = SF.x; y = SF.y; a = SF.a; boost += SF.v;
            if (SF.scr) { scr = true; g = 1 + (((idx * 7919 + s.i * 104729 + ((t * 9) | 0) * 31) >>> 0) % 10); }
          }
          var head = row === 0 || row === 2 ? 0.25 : 0;
          var fresh = s.note.draft && typed - idx < 18 ? (18 - (typed - idx)) / 18 : 0;
          var v, rp = ramp;
          if (paper && !scr) { v = 0.06 + 0.24 * GL[idx] + (edge ? 0.16 : 0) + boost; rp = 1; }
          else {
            if (codes[col] === GI.o && col === 0) rp = 1;   // punch holes are paper, not ink
            v = 0.1 + 0.78 * GL[idx] + head + boost + fresh * 0.6 - (s.note.draft ? 0 : 0.04 + s.i * 0.06);
          }
          var shade = fresh > 0.9 && !paper ? NS - 1 : clamp((v * (NS - 2)) | 0, 1, NS - 2);
          if (batch) { batch.push(ax / sx0, ay / sx0, bx / sy0, by / sy0, x, y, clamp(a, 0, 1), g, rp * NS + shade); continue; }
          ctx.globalAlpha = clamp(a, 0, 1);
          ctx.setTransform(ax / sx0, ay / sx0, bx / sy0, by / sy0, x, y);
          ctx.drawImage(img, g * cw, (rp * NS + shade) * chh, cw, chh, -cw / 2, -chh / 2, cw, chh);
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (s.note.draft && st.introT0 >= 0 && (reduced || t - st.introT0 > 1.1)) drawDraftDeco(s, pose, ca, sa, sx0, sy0, reduced ? 1 : clamp((t - st.introT0 - 1.1) / 0.5, 0, 1));
      // caret at the typing head of the draft
      if (s.note.draft && typed < ROWS * COLS && !reduced) {
        var tr = (typed / COLS) | 0, tc = typed % COLS;
        var u2 = tc / (COLS - 1), v2 = tr / (ROWS - 1);
        var px2 = (u2 - 0.5) * SW + COL * 0.6, py2 = (0.5 - v2) * SH + SH * 0.9;
        project(px2 * ca - py2 * sa + pose.dx, px2 * sa + py2 * ca - SH * 0.9 + pose.dy, pose.dz + curl(s, u2, v2), PT);
        if (Math.sin(t * 9) > -0.2) {
          flush();
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = '#ff5a72';
          ctx.fillRect(PT[0] - 2 * dpr, PT[1] - ROW * ppu * dpr * 0.45, 3.5 * dpr * PT[3], ROW * ppu * dpr * 0.85);
        }
      }
    }

    function frame(now) {
      raf = 0;
      if (!running) return;
      var tt = now / 1000, dt = Math.min(0.05, lastT ? tt - lastT : 0.016);
      lastT = tt; t = tt; calm = reduced ? 0 : tt;           // the clock of the idle drift; stands still for reduced motion
      if (!ready) { schedule(); return; }
      if (st.introT0 < 0) st.introT0 = t;
      var motion = reduced ? 0 : 1;
      mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 14);
      mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 14);
      mouse.hov += ((mouse.inside && !mouse.down ? 1 : 0) - mouse.hov) * Math.min(1, dt * 6);
      if (!mouse.down) { st.userYaw += st.yawV; st.yawV *= Math.pow(0.04, dt); }
      var px = mouse.inside ? mouse.x / W - 0.5 : 0, py = mouse.inside ? mouse.y / H - 0.5 : 0;
      st.parX += (px - st.parX) * Math.min(1, dt * 2.5);
      st.parY += (py - st.parY) * Math.min(1, dt * 2.5);
      st.yaw = YAW0 + motion * 0.07 * Math.sin(t * 0.17) + st.userYaw + st.parX * 0.5 * motion;
      st.pitch = PITCH0 + motion * 0.03 * Math.sin(t * 0.11) + st.parY * 0.22 * motion;
      // every 7s the front page lifts its corner and settles back
      var ph = (t % 7) / 7;
      lift = motion * (ph > 0.55 && ph < 0.95 ? Math.pow(Math.sin((ph - 0.55) / 0.4 * Math.PI), 2) : 0);
      cy = Math.cos(st.yaw); sy = Math.sin(st.yaw); cp = Math.cos(st.pitch); sp = Math.sin(st.pitch);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      sweepAt = C.Flow ? C.Flow.edge(canvas, dpr) : null;
      batch = C.GlyphBatch && C.GlyphBatch.ready() ? C.GlyphBatch : null;
      // back sheets first
      for (var i = sheets.length - 1; i >= 0; i--) drawSheet(sheets[i], 1);
      flush();
      ctx.globalAlpha = 1;
      schedule();
    }
    function schedule() { if (running && !raf) raf = requestAnimationFrame(frame); }

    function local(e) { var r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; }
    et.addEventListener('pointermove', function (e) {
      var p = local(e);
      mouse.x = p[0]; mouse.y = p[1];
      if (!mouse.inside) { mouse.sx = p[0]; mouse.sy = p[1]; }
      mouse.inside = true;
      if (mouse.down) {
        var dx = p[0] - mouse.lx;
        mouse.moved += Math.abs(dx);
        st.userYaw += dx / dpr * 0.0065; st.yawV = dx / dpr * 0.0065 * 0.9;
        mouse.lx = p[0];
      }
    });
    et.addEventListener('pointerleave', function () { mouse.inside = false; mouse.down = false; });
    et.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('a,button,input,label,[data-no-drag]')) return;
      var p = local(e);
      mouse.down = true; mouse.moved = 0; mouse.lx = p[0]; mouse.t = performance.now(); st.yawV = 0;
    });
    window.addEventListener('pointerup', function (e) {
      if (!mouse.down) return;
      mouse.down = false;
      if (mouse.moved < 6 * dpr && performance.now() - mouse.t < 450) {
        var p = local(e);
        burst.t = performance.now() / 1000; burst.x = p[0]; burst.y = p[1];
      }
    });

    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; sync(); }, { rootMargin: '120px' }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
    var covered = false;
    if (C.Flow) C.Flow.cover(canvas, function (c) { covered = c; sync(); });
    function sync() {
      var should = visible && !covered && !document.hidden;
      if (should && !running) { running = true; lastT = 0; schedule(); }
      else if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }
    var rsT = 0;
    new ResizeObserver(function () { clearTimeout(rsT); rsT = setTimeout(function () { if (ready) build(); }, 120); }).observe(canvas);
    C.keepFit(canvas, function () { if (ready) build(); });
    C.fonts('500 12px "Geist Mono"').then(function () { C.turn(canvas, function () { build(); sync(); }); });
  }

  C.GlyphStack = GlyphStack;
})();
