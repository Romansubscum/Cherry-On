/*
 * GlyphCherry: a 3D cherry pair assembled from financial fragments.
 *
 *   body  = ticker tapes (symbols, prices, % moves) wrapped around two spheres
 *   stems = hex addresses and hashes written along the stem curves
 *   leaf  = rates and decimals written along the leaf
 *
 * Wire mode turns the same geometry into line art and draws one continuous
 * price path that climbs from the left edge and resolves into the cherry
 * contour, ending at the leaf tip: the top of the move.
 *
 * Glyphs come from a pre-shaded sprite atlas, so a frame needs no text layout.
 * With WebGL 2 the few thousand sprites go out in one draw call (Batch in
 * glyph-kit.js); without it, each one is a drawImage on the 2D canvas.
 */
(function () {
  'use strict';
  var C = window.Cherry;

  var GLYPHS = ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:;%+-/$#*()<>=_|~@!?…σΔ';
  var NG = GLYPHS.length;
  var GI = {};
  for (var gi = 0; gi < NG; gi++) GI[GLYPHS[gi]] = gi;
  function encode(str) {
    var a = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) { var c = GI[str[i]]; a[i] = c === undefined ? GI['?'] : c; }
    return a;
  }

  var MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

  var PALETTES = {
    hero: {
      body: ['#2b0710', '#45091a', '#5f0c22', '#7a0f2a', '#961332', '#b2173a', '#cc1d42', '#e2294c', '#f04b66', '#fb7488', '#ffa3b0', '#ffd9de', '#ffffff'],
      neutral: ['#2a2b2f', '#3a3b40', '#4b4c52', '#5e5f66', '#72737a', '#88898f', '#9e9fa5', '#b4b5ba', '#c9cace', '#dcdde0', '#ecedef', '#f7f7f8', '#ffffff'],
      fill: null,        // no backing disc: the fruit is glyphs only
      leafFill: null,
      rim: null,
      wire: '227,36,63',
      wireNeutral: '236,237,239',
      path: ['rgba(242,240,241,0.92)', '#ff3d5a'],
      label: 'rgba(242,240,241,0.86)'
    },
    card: {
      body: ['#8e1327', '#9c172d', '#ab1c34', '#bb233c', '#cb2d46', '#da3a52', '#e74d63', '#f06779', '#f68794', '#faa9b2', '#fdcdd2', '#fff0f2', '#ffffff'],
      neutral: ['#9b1d31', '#a92a3e', '#b8394c', '#c84b5d', '#d65f70', '#e37784', '#ee929d', '#f6b0b8', '#fbcdd2', '#fde4e7', '#fff3f4', '#ffffff', '#ffffff'],
      fill: ['rgba(255,255,255,0.20)', 'rgba(255,255,255,0.03)'],
      rim: 'rgba(255,255,255,0.42)',
      wire: '255,255,255',
      wireNeutral: '255,255,255',
      path: ['rgba(255,255,255,0.9)', '#ffffff'],
      label: 'rgba(255,255,255,0.9)'
    }
  };
  var NS = 13; // shades per ramp, last one is the flash colour

  /* ---------- small math helpers ---------- */
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function easeOut(x) { x = clamp(x, 0, 1); return 1 - (1 - x) * (1 - x) * (1 - x); }
  function easeInOut(x) { x = clamp(x, 0, 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function add(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // light in view space (top-left, slightly in front)
  var L = norm([-0.55, 0.42, 0.72]);
  var HV = norm([L[0], L[1], L[2] + 1]);
  var CAM = 5.2; // camera distance in model units

  /* ---------- model geometry (model units, y up) ---------- */
  var GEO = {
    cherries: [
      { c: [-0.6, -0.42, 0.1], r: 0.67 },
      { c: [0.62, -0.6, -0.14], r: 0.62 }
    ],
    J: [0.16, 1.1, -0.04],
    leafDir: norm([0.86, 0.36, 0.22]),
    leafLen: 0.86,
    leafW: 0.26
  };
  var SHIFT_Y = -0.12; // centres the composition vertically

  function cherryTop(ch) { return [ch.c[0], ch.c[1] + ch.r * 0.74, ch.c[2]]; }
  function bezier(p0, p1, p2, p3, t) {
    var u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1], a * p0[2] + b * p1[2] + c * p2[2] + d * p3[2]];
  }
  // stem curve resampled to uniform arc length
  function stemLUT(p0, p1, p2, p3, n) {
    var raw = [], cum = [0], i;
    for (i = 0; i <= 200; i++) raw.push(bezier(p0, p1, p2, p3, i / 200));
    for (i = 1; i <= 200; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1], raw[i][2] - raw[i - 1][2]));
    var len = cum[200], pts = new Float32Array(n * 3), tan = new Float32Array(n * 3), j = 0;
    for (i = 0; i < n; i++) {
      var target = (i / (n - 1)) * len;
      while (j < 199 && cum[j + 1] < target) j++;
      var f = (target - cum[j]) / (cum[j + 1] - cum[j] || 1);
      var a = raw[j], b = raw[j + 1];
      pts[i * 3] = a[0] + (b[0] - a[0]) * f; pts[i * 3 + 1] = a[1] + (b[1] - a[1]) * f; pts[i * 3 + 2] = a[2] + (b[2] - a[2]) * f;
      var t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      tan[i * 3] = t[0]; tan[i * 3 + 1] = t[1]; tan[i * 3 + 2] = t[2];
    }
    return { pts: pts, tan: tan, len: len, n: n };
  }
  var STEMS = (function () {
    var J = GEO.J, A = cherryTop(GEO.cherries[0]), B = cherryTop(GEO.cherries[1]);
    return [
      stemLUT(A, add(A, [0.04, 0.42, 0.02], 1), add(J, [-0.30, -0.30, 0.03], 1), J, 96),
      stemLUT(B, add(B, [-0.03, 0.48, -0.02], 1), add(J, [0.20, -0.34, -0.02], 1), J, 96)
    ];
  })();
  var LEAF = (function () {
    var D = GEO.leafDir;
    var W = norm(add([-D[1], D[0], 0], [0, 0, 1], 0.35));
    var N = norm(cross(D, W));
    return { D: D, W: W, N: N };
  })();
  function leafHalfWidth(u) { return u <= 0 || u >= 1 ? 0 : GEO.leafW * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.85); }
  function leafPoint(u, off, out) {
    var J = GEO.J, D = LEAF.D, W = LEAF.W, N = LEAF.N, len = GEO.leafLen;
    var lift = 0.35 * Math.abs(off) - 0.12 * u * u;
    out[0] = J[0] + D[0] * u * len + W[0] * off + N[0] * lift;
    out[1] = J[1] + D[1] * u * len + W[1] * off + N[1] * lift;
    out[2] = J[2] + D[2] * u * len + W[2] * off + N[2] * lift;
    return out;
  }

  /* ---------- glyph atlas ---------- */
  function buildAtlas(pal, fontPx) {
    // for WebGL the sheet is drawn in memory: reading it back from the GPU would stall the loader
    var c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: !!(C.GlyphBatch && C.GlyphBatch.ready()) });
    var font = '500 ' + fontPx + 'px ' + MONO;
    x.font = font;
    var adv = x.measureText('0').width;
    var cw = Math.ceil(adv + 2), ch = Math.ceil(fontPx * 1.3);
    var ramps = [pal.body, pal.neutral];
    c.width = cw * NG; c.height = ch * NS * ramps.length;
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (var r = 0; r < ramps.length; r++) {
      for (var s = 0; s < NS; s++) {
        x.fillStyle = ramps[r][s];
        var y = (r * NS + s) * ch + ch / 2 + fontPx * 0.04;
        for (var g = 1; g < NG; g++) x.fillText(GLYPHS[g], g * cw + cw / 2, y);
      }
    }
    return { c: c, cw: cw, ch: ch, adv: adv };
  }

  /* =================================================================== */
  function GlyphCherry(canvas, opts) {
    opts = opts || {};
    var o = {
      palette: opts.palette || 'hero',
      size: opts.size || 0.8,           // composition height relative to canvas height
      maxWidth: opts.maxWidth || 0.9,   // composition width relative to canvas width
      cx: opts.cx == null ? 0.5 : opts.cx,
      cy: opts.cy == null ? 0.5 : opts.cy,
      line: opts.line || 13.5,          // CSS px between ticker rings
      avoid: opts.avoid || null,        // boxes of copy the orbiting digits keep clear of, canvas CSS px
      interactive: opts.interactive !== false,
      intro: opts.intro !== false,
      assemble: !!opts.assemble,        // page-loader intro: glyphs orbit in and land on their own slots
      spin: opts.spin == null ? 1 : opts.spin,
      seed: opts.seed || 7,
      eventTarget: opts.eventTarget || canvas,
      wireRight: opts.wireRight == null ? 1 : opts.wireRight
    };
    // opts.layout: returns { cx, cy, size, maxWidth, line, avoid } for the page as it is now. It is asked at
    // every build, so copy that wraps differently (fonts arriving, a resize) never leaves the cherry in an old place
    function take(l) { ['cx', 'cy', 'size', 'maxWidth', 'line', 'avoid'].forEach(function (k) { if (l[k] != null) o[k] = l[k]; }); }
    var ownCtx = canvas.getContext('2d'), ctx = ownCtx;
    var stage = null, unstageNext = false, hox = 0, hoy = 0;
    var pal = PALETTES[o.palette];
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

    var dpr = 1, W = 0, H = 0, cssW = 0, cssH = 0, ppu = 1, ox = 0, oy = 0;
    var atlas = null, fontReady = false, built = false;
    var batch = null; // all glyphs of a frame in a few draw calls (Batch in js/glyph-kit.js); null: one by one
    function flush() { if (batch) batch.flush(ctx, atlas, ctx.canvas.width, ctx.canvas.height); }
    var rings = [[], []], stems = [], leafRows = [], leafLine = null, marketRings = {};
    var glyphCount = 0, advW = 0.03, lsW = 0.06;
    var source = null, pendingSource, swapT = -10;
    var running = false, raf = 0, lastT = 0, pace = C.pace(), visible = true;

    var st = {
      yaw: 0, pitch: -0.1, userYaw: 0, yawV: 0, parX: 0, parY: 0,
      wire: 0, wireTarget: 0, pathT0: -10,
      introT0: -1, introDone: !o.intro || reduced,
      partA: [1, 1, 1, 1, 1], partT: [1, 1, 1, 1, 1]
    };
    var mouse = { x: -9999, y: -9999, sx: -9999, sy: -9999, inside: false, hov: 0, down: false, lx: 0, ly: 0, moved: 0, t: 0, vx: 0, vy: 0, pt: 0 };
    var burst = { t: -10, x: 0, y: 0 };

    /* ---------- build ---------- */
    function measure() {
      if (opts.layout) take(opts.layout());
      var f = C.fit(canvas);
      cssW = Math.max(1, f.w); cssH = Math.max(1, f.h); dpr = f.dpr; W = f.W; H = f.H;
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
      ppu = Math.min(cssH * o.size / 2.8, cssW * o.maxWidth / 2.5);
      hox = ox = cssW * o.cx * dpr; hoy = oy = cssH * o.cy * dpr;
    }

    function build() {
      measure();
      var line = clamp(o.line * (cssW < 640 ? 0.92 : 1), 9, 20);
      var fontCss = line * 0.8;
      if (C.GlyphBatch) C.GlyphBatch.drop(atlas);
      atlas = buildAtlas(pal, Math.round(fontCss * dpr * 10) / 10);
      lsW = line / ppu;
      advW = (atlas.adv / dpr) * 1.06 / ppu;
      buildTexts(true);
      built = true;
    }

    function buildTexts(fresh) {
      var r = C.rng(o.seed + (source ? hashStr(source) : 0));
      var only = source ? C.feed.get(source) : null;
      var old = rings;
      rings = [[], []]; marketRings = {}; glyphCount = 0;
      GEO.cherries.forEach(function (ch, ci) {
        var R = ch.r, th0 = 0.5, th1 = Math.PI - 0.16;
        var rows = Math.max(8, Math.round((th1 - th0) * R / lsW));
        // i = -1 is a dim cap row around the stem: rounds the top and reads as the stem dimple
        for (var i = -1; i < rows; i++) {
          var cap = i < 0;
          var th = cap ? 0.31 : th0 + (th1 - th0) * (i / (rows - 1));
          var ct = Math.cos(th), sn = Math.sin(th);
          // narrow slightly toward the stem, but keep ring heights monotonic so top rows never stack
          var k = 1 - 0.12 * ss(0.75, 1.0, ct);
          var rr = R * sn * k * 1.04;
          var N = Math.max(4, Math.round(2 * Math.PI * rr / advW));
          var toks = C.fragments.stream('body', r, Math.ceil(N * 1.5) + 12, only);
          var text = C.fragments.render(toks);
          var prev = !fresh && old[ci] && old[ci][i + 1];
          var ring = {
            ct: ct, st: sn, y: R * ct * 0.95, rr: rr, fade: cap ? 0.6 : ss(0.3, 0.62, sn), dim: cap ? 0.48 : 1, N: N, dphi: 2 * Math.PI / N,
            phase: Math.PI / 2 + r() * 0.6, speed: (0.55 + r() * 0.8) * (r() < 0.5 ? 1 : 0.8),
            scroll: prev ? prev.scroll : r() * 50,
            toks: toks, text: text, codes: encode(text), flash: new Float32Array(text.length).fill(-10),
            rnd: new Float32Array(N * 3)
          };
          for (var q = 0; q < N * 3; q++) ring.rnd[q] = r();
          toks.forEach(function (t) {
            if (t.m === undefined) return;
            (marketRings[t.m] || (marketRings[t.m] = [])).indexOf(ring) < 0 && marketRings[t.m].push(ring);
          });
          rings[ci].push(ring);
          glyphCount += N;
        }
      });
      stems = STEMS.map(function (lut, si) {
        var N = Math.floor(lut.len / advW);
        var text = C.fragments.render(C.fragments.stream('stem', r, N * 2 + 10));
        var rnd = new Float32Array(N * 3);
        for (var q = 0; q < N * 3; q++) rnd[q] = r();
        glyphCount += N;
        return { lut: lut, N: N, codes: encode(text), L: text.length, scroll: r() * 20, speed: 1.1 + si * 0.25, rnd: rnd };
      });
      // leaf contour + midrib: dashes laid along the tangent, so the blade has a crisp edge
      var nE = Math.ceil(GEO.leafLen / (advW * 0.62));
      leafLine = { n: nE, rnd: new Float32Array(nE * 3 * 3) };
      for (var q2 = 0; q2 < leafLine.rnd.length; q2++) leafLine.rnd[q2] = r();
      glyphCount += nE * 3;
      leafRows = [];
      var maxRow = Math.floor((GEO.leafW * 0.92) / (lsW * 0.82));
      for (var j = -maxRow; j <= maxRow; j++) {
        var off = j * lsW * 0.82;
        var N = Math.ceil(GEO.leafLen / advW) + 1;
        var text = C.fragments.render(C.fragments.stream('leaf', r, N * 2 + 8));
        var rnd = new Float32Array(N * 3);
        for (var q = 0; q < N * 3; q++) rnd[q] = r();
        var count = 0;
        for (var kk = 0; kk < N; kk++) if (leafHalfWidth(kk / N) > Math.abs(off)) count++;
        glyphCount += count;
        leafRows.push({ off: off, N: N, codes: encode(text), L: text.length, scroll: r() * 10, speed: 0.7 + r() * 0.5, rnd: rnd });
      }
    }

    // live quotes: re-render only rings that carry a market that moved, flash changed digits
    var unsub = C.feed.on(function (changed) {
      if (!built) return;
      var now = performance.now() / 1000;
      for (var i = 0; i < changed.length; i++) {
        var list = marketRings[changed[i].market.idx];
        if (!list) continue;
        for (var j = 0; j < list.length; j++) {
          var ring = list[j], next = C.fragments.render(ring.toks);
          if (next === ring.text) continue;
          if (next.length === ring.text.length) {
            for (var c = 0; c < next.length; c++) if (next[c] !== ring.text[c]) ring.flash[c] = now;
            ring.codes = encode(next);
          } else {
            ring.codes = encode(next);
            ring.flash = new Float32Array(next.length).fill(-10);
          }
          ring.text = next;
        }
      }
    });

    /* ---------- per-frame state ---------- */
    var cyw, syw, cpt, spt;     // rotation
    var curFillA = 0;           // body/leaf fill opacity for the current frame
    var rc = [[0, 0, 0], [0, 0, 0]]; // rotated cherry centres
    var t = 0;
    var FX = { x: 0, y: 0, v: 0, a: 1, scr: false, skip: false };
    // pointer wake: up to 16 samples of [x, y, ax, ay, weight] rebuilt every frame
    var HOLE_R = 96, WAKE_SIG = 64, WAKE_MAX = 16;
    var trail = [], WK = new Float32Array(WAKE_MAX * 5), wakeN = 0, WAKE_K = 0, WAKE_CUT = 0;
    var sweepAt = null; // where the next section's edge crosses this canvas (js/flow.js)
    var fine = !window.matchMedia || matchMedia('(hover: hover) and (pointer: fine)').matches;
    function buildWake() {
      wakeN = 0;
      if (reduced || !trail.length) return;
      var sg = WAKE_SIG * dpr;
      WAKE_K = 1 / (2 * sg * sg); WAKE_CUT = 9 * sg * sg;
      var now = t, cap = 120 * dpr;
      for (var i = trail.length - 1; i >= 0; i--) {
        var s = trail[i], age = now - s.t;
        if (age > 1.6) { trail.splice(0, i + 1); break; }
        // rises over ~60ms, then relaxes like a spring settling
        var w = (1 - Math.exp(-age * 28)) * Math.exp(-age * 2.9);
        var ax = s.vx * 0.07, ay = s.vy * 0.07, m = Math.hypot(ax, ay);
        if (m > cap) { ax *= cap / m; ay *= cap / m; m = cap; }
        if (m * w < 0.6 * dpr || wakeN >= WAKE_MAX) continue;
        var o5 = wakeN * 5;
        WK[o5] = s.x; WK[o5 + 1] = s.y; WK[o5 + 2] = ax; WK[o5 + 3] = ay; WK[o5 + 4] = w * 0.55;
        wakeN++;
      }
    }

    function rot(p, out) {
      var x = p[0], y = p[1] + SHIFT_Y, z = p[2];
      var x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
      out[0] = x1; out[1] = y * cpt - z1 * spt; out[2] = y * spt + z1 * cpt;
      return out;
    }
    function persp(z) { return CAM / (CAM - z); }

    // shared screen-space effects: intro flight, hover scatter, click burst, source swap
    /* ---------- assembly (page loader intro) ----------
     * Every glyph starts at the centre, bursts onto an orbit, then lands on its own
     * slot. About a third are 'late': they circle the cherry as a thin ring and keep
     * landing one by one for ~15s while the orbits slow down, so the cherry settles
     * into its final form instead of switching to it. */
    var asm = { on: o.assemble && !reduced, tA: -1, speed: 1, sp: 1, k: 1, part: 0 };
    var ASM_END = 17.5, ORB_CY = -0.22;
    function frac(x) { return x - Math.floor(x); }
    function nearText(x, y) {
      var m = 0;
      for (var i = 0; i < o.avoid.length; i++) {
        var q = o.avoid[i], dx = Math.max(q[0] - x, 0, x - q[2]), dy = Math.max(q[1] - y, 0, y - q[3]);
        var c = 1 - ss(6, 64, Math.sqrt(dx * dx + dy * dy)); if (c > m) m = c;
      }
      return m;
    }
    function assemble(sx, sy, rnd, ri, alpha) {
      var r0 = rnd[ri], r1 = rnd[ri + 1], r2 = rnd[ri + 2], tA = asm.tA;
      var late = frac(r1 * 13.7 + r2 * 5.3) < 0.3;
      var ex = easeOut((tA - 0.04 - r0 * 0.42) / 0.95);
      if (ex <= 0) { FX.skip = true; return; }
      var c0, fly;
      if (late) { c0 = 3.0 + Math.pow(frac(r0 * 31.1 + r1 * 7.7), 1.5) * 11.2; fly = 1.9; }
      else { c0 = 0.45 + frac(r2 * 17.3) * 0.75 + asm.part; fly = 0.85; }
      var b = easeInOut((tA - c0) / fly);
      if (b >= 1) { var land = tA - c0 - fly; if (land < 0.14) FX.flash = true; return; }
      var R = late ? 1.5 + Math.pow(r1, 1.6) * 0.55 : 0.75 + Math.pow(r1, 0.7) * 1.45;
      var w = (late ? 1.0 : 1.5) / Math.sqrt(R) * (0.85 + r2 * 0.3);
      var tau = 7 * (1 - Math.exp(-tA / 7)); // orbits slow down as the cherry settles
      var an = frac(r0 * 7.31) * 6.2832 + w * tau * (1 + 0.6 * (1 - ex));
      var Re = R * ex * (1 - 0.5 * b);
      var oxx = Re * Math.cos(an), ozz = Re * Math.sin(an), h = (frac(r2 * 3.3) - 0.5) * (late ? 0.06 : 0.42) * R * ex;
      var inc = late ? 0.27 + (frac(r0 * 5.1) - 0.5) * 0.08 : 0.32 + (frac(r0 * 5.1) - 0.5) * 0.7;
      var roll = late ? -0.22 + (frac(r1 * 9.1) - 0.5) * 0.06 : -0.32 + (frac(r1 * 9.1) - 0.5) * 0.5;
      var ci = Math.cos(inc), si = Math.sin(inc), y1 = h * ci - ozz * si, z1 = h * si + ozz * ci;
      var cr = Math.cos(roll), sr = Math.sin(roll);
      var X = (oxx * cr - y1 * sr) * asm.k, Y = (oxx * sr + y1 * cr) * asm.k + ORB_CY, Z = z1 * asm.k;
      var ps = CAM / (CAM - Z), px = ox + X * ps * ppu * dpr, py = oy - Y * ps * ppu * dpr;
      var depth = clamp(Z / (R + 0.01) * 0.5 + 0.5, 0, 1);
      var aF = ((late ? 0.5 : 0.35) + (late ? 0.5 : 0.65) * depth) * Math.min(1, ex * 2.4) * (1 - st.wire * 0.93);
      // the ring dims where it passes behind the fruit
      if (late && Z < 0 && Math.abs(X) < 1.25) aF *= 1 - 0.75 * ss(1.0, 1.9, tA) * ss(0, 0.5, -Z);
      // once the copy is on screen the ring thins out in front of it
      if (o.avoid && tA > 2.7) aF *= 1 - 0.97 * nearText(px / dpr, py / dpr) * ss(2.7, 4.3, tA);
      FX.x = px + (sx - px) * b; FX.y = py + (sy - py) * b;
      FX.a = aF + (alpha - aF) * b;
      FX.v += (1 - b) * 0.15;
      FX.scr = late && b < 0.05 ? 2 : 3; // digits only: slow on the ring, ticking fast in flight
      FX.b = b;
    }

    function effects(sx, sy, rnd, ri, alpha) {
      FX.x = sx; FX.y = sy; FX.v = 0; FX.a = alpha; FX.scr = false; FX.skip = false; FX.flash = false; FX.b = 1;
      if (asm.on) { assemble(sx, sy, rnd, ri, alpha); if (FX.skip) return; }
      if (!st.introDone) {
        var p = (t - st.introT0 - (0.1 + (sx / W) * 0.95 + rnd[ri] * 0.65)) / 1.05;
        if (p <= 0) { FX.skip = true; return; }
        if (p < 1) {
          var e = easeOut(p);
          var stx = (rnd[ri + 1] * 0.62 - 0.16) * W;
          var sty = H * (0.7 + (rnd[ri + 2] - 0.5) * 0.22 - rnd[ri + 1] * 0.18);
          FX.x = stx + (sx - stx) * e; FX.y = sty + (sy - sty) * e;
          FX.a *= Math.min(1, p * 2.5);
          if (p < 0.82) FX.scr = true;
        }
      }
      if (swapT > 0) {
        var q = (t - swapT - rnd[ri] * 0.35) / 1.25;
        if (q > 0 && q < 1) {
          var b = Math.sin(Math.PI * q); b = b * b;
          var ang = rnd[ri + 1] * 6.283;
          var mag = (60 + rnd[ri + 2] * 150) * dpr * b;
          FX.x += Math.cos(ang) * mag; FX.y += Math.sin(ang) * mag;
          FX.a *= 1 - 0.75 * b; if (b > 0.2) FX.scr = true;
        }
      }
      // wake: recent pointer samples drag nearby glyphs along the stroke, then let them settle
      if (wakeN) {
        var wx = 0, wy = 0, curl = rnd[ri] - 0.5;
        for (var wi = 0; wi < wakeN; wi++) {
          var o4 = wi * 5, ex = FX.x - WK[o4], ey = FX.y - WK[o4 + 1], e2 = ex * ex + ey * ey;
          if (e2 > WAKE_CUT) continue;
          var gw = Math.exp(-e2 * WAKE_K) * WK[o4 + 4];
          wx += (WK[o4 + 2] - WK[o4 + 3] * curl * 1.4) * gw;
          wy += (WK[o4 + 3] + WK[o4 + 2] * curl * 1.4) * gw;
        }
        if (wx || wy) {
          FX.x += wx; FX.y += wy;
          var wm = Math.abs(wx) + Math.abs(wy);
          if (wm > 5 * dpr) FX.scr = true;
          FX.v += Math.min(0.55, wm / (90 * dpr));
        }
      }
      // hole: glyphs under the pointer are pushed out to a ring around it
      if (mouse.hov > 0.002) {
        var hr = HOLE_R * dpr, dx = FX.x - mouse.sx, dy = FX.y - mouse.sy, d2 = dx * dx + dy * dy;
        if (d2 < hr * hr) {
          var d = Math.sqrt(d2) + 0.01, f = 1 - d / hr, push = hr * 0.8 * Math.pow(f, 1.25) * mouse.hov;
          FX.x += dx / d * push; FX.y += dy / d * push;
          FX.v += f * 0.6 * mouse.hov; if (f > 0.04) FX.scr = true;
        }
      }
      var bt = t - burst.t;
      if (bt < 1.6) {
        var bx = FX.x - burst.x, by = FX.y - burst.y, bd2 = bx * bx + by * by, sg = 230 * dpr;
        var fall = Math.exp(-bd2 / (2 * sg * sg));
        if (fall > 0.01) {
          var bd = Math.sqrt(bd2) + 0.01;
          var amp = Math.exp(-3.2 * bt) * (1 - Math.exp(-22 * bt)) * 120 * dpr * fall * (0.6 + rnd[ri + 2] * 0.8);
          FX.x += bx / bd * amp; FX.y += by / bd * amp;
          if (amp > 6 * dpr) FX.scr = true;
          FX.v += amp / (120 * dpr) * 0.6;
        }
      }
      // the next section's edge lifts glyphs off their slots as it slides over the hero
      if (sweepAt && !FX.skip) C.Flow.sweep(FX, sweepAt, rnd[ri], rnd[ri + 1], rnd[ri + 2], t, dpr);
    }
    function scrambled(k, salt) {
      if (FX.scr >= 2) return 1 + (((k * 7919 + salt * 104729 + ((t * (FX.scr === 2 ? 2.2 : 9)) | 0) * 31) >>> 0) % 10); // digits only
      return 1 + (((k * 7919 + salt * 104729 + ((t * 14) | 0) * 31) >>> 0) % (NG - 1));
    }

    /* ---------- drawing: body ---------- */
    function drawFill(ci, alpha) {
      if (!pal.fill || alpha < 0.01) return;
      flush();
      var ch = GEO.cherries[ci], c = rc[ci], ps = persp(c[2]);
      var sx = ox + c[0] * ps * ppu * dpr, sy = oy - c[1] * ps * ppu * dpr, R = ch.r * ps * ppu * dpr;
      var g = ctx.createRadialGradient(sx - R * 0.35, sy - R * 0.42, R * 0.08, sx, sy, R * 1.04);
      g.addColorStop(0, pal.fill[0]); g.addColorStop(1, pal.fill[1]);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(sx, sy, R * 1.03, R * 0.94, 0, 0, 6.2832); ctx.fill();
      if (pal.rim) { ctx.strokeStyle = pal.rim; ctx.lineWidth = dpr; ctx.stroke(); }
    }

    function drawRings(ci, partAlpha) {
      if (partAlpha < 0.01) return;
      asm.part = 0;
      var cen = rc[ci], list = rings[ci], A = atlas, cw = A.cw, chh = A.ch, img = A.c;
      var ppuD = ppu * dpr;
      for (var ri = 0; ri < list.length; ri++) {
        var rg = list[ri], s = rg.scroll, fl = Math.floor(s), fr = s - fl;
        var N = rg.N, Lc = rg.codes.length, codes = rg.codes, flash = rg.flash, rnd = rg.rnd;
        var ry = rg.y, rr = rg.rr, ct = rg.ct, sn = rg.st;
        for (var k = 0; k < N; k++) {
          var phi = rg.phase - (k + fr) * rg.dphi;
          var cp = Math.cos(phi), sp = Math.sin(phi);
          var nx = sn * cp, nz = sn * sp;
          var nx1 = nx * cyw + nz * syw, nz1 = -nx * syw + nz * cyw;
          var ny2 = ct * cpt - nz1 * spt, nz2 = ct * spt + nz1 * cpt;
          if (nz2 < -0.02 && !asm.on) continue;
          var ti = (k - fl) % Lc; if (ti < 0) ti += Lc;
          var g = codes[ti];
          if (g === 0 && st.introDone && swapT < 0 && !asm.on) continue;
          var lx = rr * cp, lz = rr * sp;
          var px1 = lx * cyw + lz * syw, pz1 = -lx * syw + lz * cyw;
          var Y = cen[1] + ry * cpt - pz1 * spt, Z = cen[2] + ry * spt + pz1 * cpt, X = cen[0] + px1;
          var ps = CAM / (CAM - Z);
          var sx = ox + X * ps * ppuD, sy = oy - Y * ps * ppuD;
          var a = ss(0.08, 0.62, nz2) * rg.fade * partAlpha;
          var ri3 = k * 3;
          effects(sx, sy, rnd, ri3, a);
          if (g === 0 && asm.on) FX.a *= 1 - FX.b;
          if (FX.skip || FX.a < 0.01) continue;
          var lam = nx1 * L[0] + ny2 * L[1] + nz2 * L[2]; if (lam < 0) lam = 0;
          var h = nx1 * HV[0] + ny2 * HV[1] + nz2 * HV[2]; if (h < 0) h = 0;
          h *= h; h *= h; h *= h; h *= h; var h16 = h; h *= h; h *= h; // h16 soft sheen, h ^64 hot core
          var rim = (1 - nz2) * (1 - nz2);
          // key light + soft sheen + hot specular + a faint reflected light on the shadow edge
          var v = (0.06 + 0.68 * lam * lam + 0.2 * h16 + 1.1 * h + rim * (0.08 + 0.2 * (1 - lam))) * rg.dim + FX.v;
          var fa = t - flash[ti];
          if (fa < 0.9) v += (0.9 - fa) * 0.7;
          var row = fa < 0.18 || FX.flash ? NS - 1 : clamp((v * (NS - 2)) | 0, 0, NS - 2);
          if (FX.scr) g = scrambled(k, ri + ci * 97);
          else if (g === 0) continue;
          var tx = -sp, tz = cp;
          var tx1 = tx * cyw + tz * syw, tz1 = -tx * syw + tz * cyw, ty2 = -tz1 * spt;
          var wsc = Math.sqrt(tx1 * tx1 + ty2 * ty2); if (wsc < 0.2) wsc = 0.2;
          var dw = cw * ps * wsc, dh = chh * ps;
          if (batch) { batch.push(ps * wsc, 0, 0, ps, FX.x, FX.y, FX.a, g, row); continue; }
          ctx.globalAlpha = FX.a;
          ctx.drawImage(img, g * cw, row * chh, cw, chh, FX.x - dw * 0.5, FX.y - dh * 0.5, dw, dh);
        }
      }
    }

    /* ---------- drawing: stems + leaf (rotated glyphs) ---------- */
    var P = [0, 0, 0], Q = [0, 0, 0], T3 = [0, 0, 0];
    function glyphRot(g, row, x, y, ang, sc, alpha) {
      var A = atlas, c = Math.cos(ang) * sc, s = Math.sin(ang) * sc;
      if (batch) { batch.push(c, s, -s, c, x, y, alpha, g, row); return; }
      ctx.globalAlpha = alpha;
      ctx.setTransform(c, s, -s, c, x, y);
      ctx.drawImage(A.c, g * A.cw, row * A.ch, A.cw, A.ch, -A.cw / 2, -A.ch / 2, A.cw, A.ch);
    }
    function drawStem(si, partAlpha) {
      if (partAlpha < 0.01) return;
      asm.part = 0.38;
      var sm = stems[si], lut = sm.lut, n = lut.n, s = sm.scroll, fl = Math.floor(s), fr = s - fl;
      var ppuD = ppu * dpr, base = NS; // neutral ramp
      for (var k = 0; k < sm.N; k++) {
        var u = (k + fr) * advW; if (u >= lut.len) continue;
        var fi = u / lut.len * (n - 1), i0 = fi | 0, f = fi - i0, i1 = Math.min(n - 1, i0 + 1);
        P[0] = lut.pts[i0 * 3] + (lut.pts[i1 * 3] - lut.pts[i0 * 3]) * f;
        P[1] = lut.pts[i0 * 3 + 1] + (lut.pts[i1 * 3 + 1] - lut.pts[i0 * 3 + 1]) * f;
        P[2] = lut.pts[i0 * 3 + 2] + (lut.pts[i1 * 3 + 2] - lut.pts[i0 * 3 + 2]) * f;
        rot(P, Q);
        T3[0] = lut.tan[i0 * 3]; T3[1] = lut.tan[i0 * 3 + 1]; T3[2] = lut.tan[i0 * 3 + 2];
        var tx1 = T3[0] * cyw + T3[2] * syw, tz1 = -T3[0] * syw + T3[2] * cyw, ty2 = T3[1] * cpt - tz1 * spt;
        var ps = persp(Q[2]);
        var sx = ox + Q[0] * ps * ppuD, sy = oy - Q[1] * ps * ppuD;
        var ti = (k - fl) % sm.L; if (ti < 0) ti += sm.L;
        var g = sm.codes[ti];
        effects(sx, sy, sm.rnd, k * 3, partAlpha * (0.55 + 0.45 * ss(-0.6, 0.4, Q[2])));
        if (g === 0 && asm.on) FX.a *= 1 - FX.b;
        if (FX.skip || FX.a < 0.01) continue;
        if (FX.scr) g = scrambled(k, 500 + si); else if (g === 0) continue;
        var v = 0.62 + 0.25 * clamp(Q[2], -1, 1) + FX.v;
        var row = base + (FX.flash ? NS - 1 : clamp((v * (NS - 2)) | 0, 0, NS - 2));
        glyphRot(g, row, FX.x, FX.y, Math.atan2(-ty2, tx1), ps * 1.06, FX.a);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    function drawLeaf(partAlpha) {
      if (partAlpha < 0.01) return;
      asm.part = 0.6;
      var ppuD = ppu * dpr;
      // projected direction of the midrib for glyph rotation
      leafPoint(0.4, 0, P); rot(P, Q); var ax = Q[0], ay = Q[1];
      leafPoint(0.6, 0, P); rot(P, Q);
      var ang = Math.atan2(-(Q[1] - ay), Q[0] - ax);
      var Nn = LEAF.N, nx1 = Nn[0] * cyw + Nn[2] * syw, nz1 = -Nn[0] * syw + Nn[2] * cyw;
      var ny2 = Nn[1] * cpt - nz1 * spt, nz2 = Nn[1] * spt + nz1 * cpt;
      var flip = nz2 < 0 ? -1 : 1;
      var lam = Math.max(0, flip * (nx1 * L[0] + ny2 * L[1] + nz2 * L[2]));
      // solid silhouette under the leaf glyphs, so the leaf reads as being in front of the headline
      if (pal.leafFill && curFillA > 0.01) {
        flush();
        ctx.globalAlpha = curFillA * st.partA[4];
        ctx.fillStyle = pal.leafFill;
        ctx.beginPath();
        for (var e = 0; e <= 24; e++) { leafPoint(e / 24, leafHalfWidth(e / 24) * 1.1, P); proj(P, S2); if (e) ctx.lineTo(S2[0], S2[1]); else ctx.moveTo(S2[0], S2[1]); }
        for (e = 24; e >= 0; e--) { leafPoint(e / 24, -leafHalfWidth(e / 24) * 1.1, P); proj(P, S2); ctx.lineTo(S2[0], S2[1]); }
        ctx.closePath(); ctx.fill();
      }
      var midRow = (leafRows.length - 1) >> 1;
      for (var j = 0; j < leafRows.length; j++) {
        if (j === midRow) continue; // the midrib line takes this row
        var row = leafRows[j], s = row.scroll, fl = Math.floor(s), fr = s - fl, aoff = Math.abs(row.off);
        for (var k = 0; k < row.N; k++) {
          var u = (k + fr) / row.N;
          if (leafHalfWidth(u) <= aoff + 0.02) continue;
          leafPoint(u, row.off, P); rot(P, Q);
          var ps = persp(Q[2]);
          var sx = ox + Q[0] * ps * ppuD, sy = oy - Q[1] * ps * ppuD;
          var ti = (k - fl) % row.L; if (ti < 0) ti += row.L;
          var g = row.codes[ti];
          var edge = ss(0, 0.035, leafHalfWidth(u) - aoff);
          effects(sx, sy, row.rnd, k * 3, partAlpha * (0.45 + 0.55 * edge));
          if (g === 0 && asm.on) FX.a *= 1 - FX.b;
          if (FX.skip || FX.a < 0.01) continue;
          if (FX.scr) g = scrambled(k, 900 + j); else if (g === 0) continue;
          var hw = leafHalfWidth(u), rel = aoff / (hw || 1);
          // midrib and blade edge read brighter, veins run diagonally out from the midrib
          var vein = 1 - Math.abs(frac(u * 6.2 - aoff * 4.2) - 0.5) * 2;
          var v = 0.34 + 0.46 * lam - aoff * 0.35 + 0.08 * ss(0.72, 0.98, rel) + 0.18 * ss(0.78, 1, vein) * (1 - rel) + FX.v;
          glyphRot(g, NS + (FX.flash ? NS - 1 : clamp((v * (NS - 2)) | 0, 0, NS - 2)), FX.x, FX.y, ang, ps * 0.92, FX.a);
        }
      }
      if (leafLine) drawLeafLine(partAlpha, lam);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    var LA = [0, 0, 0], LB = [0, 0, 0], DASH = GI['-'];
    function drawLeafLine(partAlpha, lam) {
      var ppuD = ppu * dpr, n = leafLine.n;
      for (var side = 0; side < 3; side++) { // 0, 1: blade edges, 2: midrib
        var sg = side === 0 ? 1 : side === 1 ? -1 : 0;
        for (var e = 0; e < n; e++) {
          var u = (e + 0.5) / n, u2 = Math.min(1, u + 0.02);
          var hw = leafHalfWidth(u);
          if (side === 2 && u > 0.93) continue;
          leafPoint(u, sg * hw * 1.04, LA); rot(LA, Q);
          var qx = Q[0], qy = Q[1], qz = Q[2];
          leafPoint(u2, sg * leafHalfWidth(u2) * 1.04, LB); rot(LB, Q);
          var ang = Math.atan2(-(Q[1] - qy), Q[0] - qx);
          var ps = persp(qz);
          var sx = ox + qx * ps * ppuD, sy = oy - qy * ps * ppuD;
          effects(sx, sy, leafLine.rnd, (side * n + e) * 3, partAlpha * (side === 2 ? 0.9 : 0.8) * ss(0, 0.06, u) );
          if (FX.skip || FX.a < 0.01) continue;
          var g = FX.scr ? scrambled(e, 950 + side) : DASH;
          var v = (side === 2 ? 0.6 : 0.56) + 0.28 * lam + FX.v;
          glyphRot(g, NS + (FX.flash ? NS - 1 : clamp((v * (NS - 2)) | 0, 0, NS - 2)), FX.x, FX.y, ang, ps * 0.92, FX.a);
        }
      }
    }

    /* ---------- drawing: wireframe ---------- */
    function proj(p, out) { rot(p, Q); var ps = persp(Q[2]); out[0] = ox + Q[0] * ps * ppu * dpr; out[1] = oy - Q[1] * ps * ppu * dpr; out[2] = Q[2]; return out; }
    var S2 = [0, 0, 0];
    function strokeRgba(rgb, a) { ctx.strokeStyle = 'rgba(' + rgb + ',' + a.toFixed(3) + ')'; }

    function drawWireBody(alpha) {
      if (alpha < 0.01) return;
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(1, dpr * 0.9);
      var M = 64;
      for (var ci = 0; ci < 2; ci++) {
        var ch = GEO.cherries[ci], list = rings[ci], step = list.length > 36 ? 2 : 1;
        var front = new Path2D(), back = new Path2D();
        // segments go to the front path only when both ends face the viewer
        var seg = function (x0, y0, f0, x1, y1, f1, state) {
          var path = f0 && f1 ? front : back;
          if (state.last !== path) path.moveTo(x0, y0);
          path.lineTo(x1, y1);
          state.last = path;
        };
        for (var ri = 0; ri < list.length; ri += step) {
          var rg = list[ri], stt = { last: null }, px0 = 0, py0 = 0, pf0 = false;
          for (var m = 0; m <= M; m++) {
            var phi = (m / M) * 6.2832, cp = Math.cos(phi), sp = Math.sin(phi);
            P[0] = ch.c[0] + rg.rr * cp; P[1] = ch.c[1] + rg.y; P[2] = ch.c[2] + rg.rr * sp;
            proj(P, S2);
            var nz1 = -(rg.st * cp) * syw + (rg.st * sp) * cyw, isFront = rg.ct * spt + nz1 * cpt >= 0;
            if (m > 0) seg(px0, py0, pf0, S2[0], S2[1], isFront, stt);
            px0 = S2[0]; py0 = S2[1]; pf0 = isFront;
          }
        }
        // meridians
        for (var mi = 0; mi < 14; mi++) {
          var ph = (mi / 14) * 6.2832, cp2 = Math.cos(ph), sp2 = Math.sin(ph), stm = { last: null }, qx = 0, qy = 0, qf = false;
          for (var q = 0; q <= 30; q++) {
            // same profile as the glyph rings
            var th = 0.5 + (Math.PI - 0.66) * (q / 30), ct = Math.cos(th), sn = Math.sin(th), k = 1 - 0.12 * ss(0.75, 1, ct);
            P[0] = ch.c[0] + ch.r * sn * k * 1.04 * cp2; P[1] = ch.c[1] + ch.r * ct * 0.95; P[2] = ch.c[2] + ch.r * sn * k * 1.04 * sp2;
            proj(P, S2);
            var nzm = -(sn * cp2) * syw + (sn * sp2) * cyw, fr2 = ct * spt + nzm * cpt >= 0;
            if (q > 0) seg(qx, qy, qf, S2[0], S2[1], fr2, stm);
            qx = S2[0]; qy = S2[1]; qf = fr2;
          }
        }
        strokeRgba(pal.wire, 0.1 * alpha * st.partA[ci]); ctx.stroke(back);
        strokeRgba(pal.wire, 0.42 * alpha * st.partA[ci]); ctx.stroke(front);
      }
      // stems + leaf veins
      var nl = new Path2D();
      for (var si = 0; si < 2; si++) {
        var lut = STEMS[si];
        for (var i = 0; i < lut.n; i += 3) {
          P[0] = lut.pts[i * 3]; P[1] = lut.pts[i * 3 + 1]; P[2] = lut.pts[i * 3 + 2]; proj(P, S2);
          if (i === 0) nl.moveTo(S2[0], S2[1]); else nl.lineTo(S2[0], S2[1]);
        }
      }
      for (var vj = 1; vj < 6; vj++) {
        var u0 = vj / 6.5;
        leafPoint(u0, 0, P); proj(P, S2); nl.moveTo(S2[0], S2[1]);
        leafPoint(Math.min(0.98, u0 + 0.16), leafHalfWidth(u0 + 0.16) * 0.92, P); proj(P, S2); nl.lineTo(S2[0], S2[1]);
        leafPoint(u0, 0, P); proj(P, S2); nl.moveTo(S2[0], S2[1]);
        leafPoint(Math.min(0.98, u0 + 0.16), -leafHalfWidth(u0 + 0.16) * 0.92, P); proj(P, S2); nl.lineTo(S2[0], S2[1]);
      }
      strokeRgba(pal.wireNeutral, 0.3 * alpha); ctx.stroke(nl);
    }

    // the single price stroke: chart -> cherry A -> stems -> cherry B -> leaf tip
    var bridge = null;
    function makeBridge() {
      var r = C.rng(o.seed * 31 + 5), n = 120, w = [0], vol = 1;
      for (var i = 1; i <= n; i++) {
        vol = 0.85 * vol + 0.15 * (0.5 + r() * 1.8);
        if (r() < 0.04) vol += 1.4;
        w.push(w[i - 1] + C.gauss(r) * vol);
      }
      var b = [], m = 0;
      for (i = 0; i <= n; i++) { b.push(w[i] - (i / n) * w[n]); m = Math.max(m, Math.abs(b[i])); }
      for (i = 0; i <= n; i++) b[i] /= m || 1;
      bridge = b;
    }
    var pathPts = new Float32Array(2400), pathLen = new Float32Array(1200), pathN = 0, pathSplit = 0;
    function pushPt(x, y) { if (pathN >= 1200) return; pathPts[pathN * 2] = x; pathPts[pathN * 2 + 1] = y; pathN++; }
    function ellipsePts(ci, a0, a1, steps) {
      var ch = GEO.cherries[ci], c = rc[ci], ps = persp(c[2]);
      var sx = ox + c[0] * ps * ppu * dpr, sy = oy - c[1] * ps * ppu * dpr, R = ch.r * ps * ppu * dpr;
      for (var i = 0; i <= steps; i++) {
        var a = a0 + (a1 - a0) * (i / steps);
        // small dimple where the stem meets the top of the fruit
        var near = Math.abs(Math.sin((a - Math.PI * 1.5) / 2)), dip = near < 0.14 ? R * 0.08 * (1 - near / 0.14) : 0;
        pushPt(sx + Math.cos(a) * R * 1.03, sy + Math.sin(a) * R * 0.94 + dip);
      }
    }
    function stemPts(si, reverse) {
      var lut = STEMS[si];
      for (var i = 0; i < lut.n; i += 4) {
        var idx = reverse ? lut.n - 1 - i : i;
        P[0] = lut.pts[idx * 3]; P[1] = lut.pts[idx * 3 + 1]; P[2] = lut.pts[idx * 3 + 2]; proj(P, S2); pushPt(S2[0], S2[1]);
      }
      var end = reverse ? 0 : lut.n - 1;
      P[0] = lut.pts[end * 3]; P[1] = lut.pts[end * 3 + 1]; P[2] = lut.pts[end * 3 + 2]; proj(P, S2); pushPt(S2[0], S2[1]);
    }
    function buildPath() {
      if (!bridge) makeBridge();
      pathN = 0;
      var chA = GEO.cherries[0], cA = rc[0], psA = persp(cA[2]);
      var Ax = ox + cA[0] * psA * ppu * dpr, Ay = oy - cA[1] * psA * ppu * dpr, RA = chA.r * psA * ppu * dpr;
      // enter the fruit on its upper-left flank so the leg runs through the empty band left of the cherry
      var a0 = Math.PI * 1.11;
      var ex = Ax + Math.cos(a0) * RA * 1.03, ey = Ay + Math.sin(a0) * RA * 0.94;
      var sx = W * 0.02, sy = Math.min(H * 0.9, ey + H * 0.012), n = bridge.length - 1, amp = H * 0.032;
      for (var i = 0; i <= n; i++) {
        var f = i / n, e = f * f * (1.6 - 0.6 * f);
        pushPt(sx + (ex - sx) * f, sy + (ey - sy) * e + bridge[i] * amp * Math.sin(Math.PI * f) * (0.55 + 0.45 * (1 - f)));
      }
      pathSplit = pathN;
      ellipsePts(0, a0, a0 + Math.PI * 2 + (Math.PI * 1.5 - a0), 90);
      stemPts(0, false);
      stemPts(1, true);
      ellipsePts(1, Math.PI * 1.5, Math.PI * 3.5, 80);
      stemPts(1, false);
      for (i = 0; i <= 24; i++) { leafPoint(i / 24, -leafHalfWidth(i / 24), P); proj(P, S2); pushPt(S2[0], S2[1]); }
      for (i = 24; i >= 0; i--) { leafPoint(i / 24, leafHalfWidth(i / 24), P); proj(P, S2); pushPt(S2[0], S2[1]); }
      for (i = 0; i <= 24; i++) { leafPoint(i / 24, 0, P); proj(P, S2); pushPt(S2[0], S2[1]); }
      pathLen[0] = 0;
      for (i = 1; i < pathN; i++) pathLen[i] = pathLen[i - 1] + Math.hypot(pathPts[i * 2] - pathPts[i * 2 - 2], pathPts[i * 2 + 1] - pathPts[i * 2 - 1]);
      return { sx: sx, ex: ex };
    }
    function drawPricePath(alpha) {
      if (alpha < 0.01) return;
      var info = buildPath();
      var prog = reduced ? 1 : easeInOut((t - st.pathT0) / 2.6);
      var total = pathLen[pathN - 1], target = total * prog;
      var grad = ctx.createLinearGradient(info.sx, 0, info.ex, 0);
      grad.addColorStop(0, pal.path[0]); grad.addColorStop(1, pal.path[1]);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = grad; ctx.lineWidth = 1.6 * dpr; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(pathPts[0], pathPts[1]);
      var hx = pathPts[0], hy = pathPts[1];
      for (var i = 1; i < pathN; i++) {
        if (pathLen[i] <= target) { ctx.lineTo(pathPts[i * 2], pathPts[i * 2 + 1]); hx = pathPts[i * 2]; hy = pathPts[i * 2 + 1]; }
        else {
          var f = (target - pathLen[i - 1]) / (pathLen[i] - pathLen[i - 1] || 1);
          hx = pathPts[i * 2 - 2] + (pathPts[i * 2] - pathPts[i * 2 - 2]) * f;
          hy = pathPts[i * 2 - 1] + (pathPts[i * 2 + 1] - pathPts[i * 2 - 1]) * f;
          ctx.lineTo(hx, hy); break;
        }
      }
      ctx.stroke();
      // head of the line
      var pulse = (t * 1.1) % 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(hx, hy, 2.8 * dpr, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = alpha * (1 - pulse) * 0.5;
      ctx.strokeStyle = pal.path[1]; ctx.lineWidth = dpr;
      ctx.beginPath(); ctx.arc(hx, hy, (4 + pulse * 12) * dpr, 0, 6.2832); ctx.stroke();
      if (prog > 0.98) {
        var la = alpha * ss(0.98, 1, prog);
        ctx.globalAlpha = la * 0.35;
        ctx.setLineDash([3 * dpr, 5 * dpr]);
        ctx.strokeStyle = pal.label; ctx.lineWidth = dpr;
        ctx.beginPath(); ctx.moveTo(hx + 10 * dpr, hy); ctx.lineTo(W * o.wireRight, hy); ctx.stroke();
        ctx.setLineDash([]);
        var m = C.feed.get(source || 'ETH/USDC');
        ctx.globalAlpha = la;
        ctx.fillStyle = pal.label;
        ctx.font = '500 ' + Math.round(10.5 * dpr) + 'px ' + MONO;
        ctx.textBaseline = 'bottom';
        ctx.fillText('TOP OF RANGE  ' + m.sym + '  ' + C.feed.quote(m, 'range').split('-')[1], hx + 12 * dpr, hy - 6 * dpr);
      }
    }

    /* ---------- frame ---------- */
    function frame(now) {
      raf = 0;
      if (!running) return;
      var tt = now / 1000, dt = pace(lastT ? tt - lastT : 0.016);
      lastT = tt; t = tt;
      if (!built || !fontReady) { schedule(); return; }
      if (st.introT0 < 0) st.introT0 = t;
      if (!st.introDone && t - st.introT0 > 3.4) st.introDone = true;

      if (pendingSource !== undefined && t - swapT > 0.55) { source = pendingSource; pendingSource = undefined; buildTexts(false); }
      if (swapT > 0 && t - swapT > 1.9) swapT = -10;

      // motion
      var motion = reduced ? 0 : 1;
      mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 14);
      mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 14);
      mouse.hov += ((mouse.inside && !mouse.down && fine && !reduced ? 1 : 0) - mouse.hov) * Math.min(1, dt * 6);
      buildWake();
      if (!mouse.down) { st.userYaw += st.yawV; st.yawV *= Math.pow(0.04, dt); }
      var px = mouse.inside ? (mouse.x / W - 0.5) : 0, py = mouse.inside ? (mouse.y / H - 0.5) : 0;
      st.parX += (px - st.parX) * Math.min(1, dt * 2.5);
      st.parY += (py - st.parY) * Math.min(1, dt * 2.5);
      st.yaw = -0.16 + motion * o.spin * 0.36 * Math.sin(t * 0.13) + st.userYaw + st.parX * 0.28 * motion;
      st.pitch = -0.1 + motion * 0.05 * Math.sin(t * 0.09) + st.parY * 0.12 * motion;
      if (asm.on) {
        asm.speed += (asm.sp - asm.speed) * Math.min(1, dt * 2.5);   // a skip fades back, no sudden change of pace
        asm.tA = asm.tA < 0 ? 0 : asm.tA + dt * asm.speed;
        if (asm.tA > ASM_END) asm.on = false;
        // spins in fast and decelerates into the resting pose
        var spinK = 1 - clamp(asm.tA / 3.6, 0, 1);
        st.yaw += 2.7 * spinK * spinK; st.pitch += 0.2 * spinK * spinK;
        // orbit scale from the hero's own canvas, staged or not, so the ring keeps its size at the handoff
        var halfW = Math.min(hox, W - hox) / dpr;
        asm.k = clamp((halfW - 8) / (ppu * 2.05), 0.62, 1);
      }
      st.wire += (st.wireTarget - st.wire) * Math.min(1, dt * 3.2);
      for (var pi = 0; pi < 5; pi++) st.partA[pi] += (st.partT[pi] - st.partA[pi]) * Math.min(1, dt * 4);

      if (motion) {
        for (var ci = 0; ci < 2; ci++) for (var ri = 0; ri < rings[ci].length; ri++) rings[ci][ri].scroll -= dt * rings[ci][ri].speed;
        for (var si = 0; si < stems.length; si++) stems[si].scroll += dt * stems[si].speed;
        for (var li = 0; li < leafRows.length; li++) leafRows[li].scroll += dt * leafRows[li].speed;
      }

      cyw = Math.cos(st.yaw); syw = Math.sin(st.yaw); cpt = Math.cos(st.pitch); spt = Math.sin(st.pitch);
      rot(GEO.cherries[0].c, rc[0]); rot(GEO.cherries[1].c, rc[1]);

      // staged: draw into the page loader's full-screen canvas at the position it sets
      if (stage && unstageNext) {
        stage.ctx.setTransform(1, 0, 0, 1, 0, 0); stage.ctx.clearRect(0, 0, stage.canvas.width, stage.canvas.height);
        stage = null; unstageNext = false;
      }
      if (stage) { ctx = stage.ctx; ox = stage.x; oy = stage.y; }
      else { ctx = ownCtx; ox = hox; oy = hoy; }
      sweepAt = C.Flow && !stage ? C.Flow.edge(canvas, dpr) : null;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      if (stage) ctx.clearRect(0, 0, stage.canvas.width, stage.canvas.height);
      else ctx.clearRect(0, 0, W, H);
      batch = C.GlyphBatch && C.GlyphBatch.ready() ? C.GlyphBatch : null;

      var glyphA = 1 - st.wire * 0.93;
      var fillA = (st.introDone ? 1 : ss(1.0, 2.6, t - st.introT0)) * (1 - st.wire * 0.9);
      curFillA = fillA;

      // depth-sort the five parts, far first
      var order = depthOrder();
      for (var oi = 0; oi < order.length; oi++) {
        var part = order[oi];
        if (part < 2) { drawFill(part, fillA * st.partA[part]); drawRings(part, glyphA * st.partA[part]); }
        else if (part < 4) drawStem(part - 2, glyphA * st.partA[part]);
        else drawLeaf(glyphA * st.partA[4]);
      }
      flush();
      if (st.wire > 0.01) {
        drawWireBody(st.wire);
        drawPricePath(ss(0.25, 0.9, st.wire));
      }
      ctx.globalAlpha = 1;
      schedule();
    }
    var depthTmp = [0, 0, 0];
    function depthOrder() {
      var d = [
        [0, rc[0][2]], [1, rc[1][2]],
        [2, rot([STEMS[0].pts[48 * 3], STEMS[0].pts[48 * 3 + 1], STEMS[0].pts[48 * 3 + 2]], depthTmp)[2]],
        [3, rot([STEMS[1].pts[48 * 3], STEMS[1].pts[48 * 3 + 1], STEMS[1].pts[48 * 3 + 2]], depthTmp)[2]],
        [4, rot(leafPoint(0.5, 0, [0, 0, 0]), depthTmp)[2]]
      ];
      d.sort(function (a, b) { return a[1] - b[1]; });
      return d.map(function (x) { return x[0]; });
    }
    function schedule() { if (running && !raf) raf = requestAnimationFrame(frame); }

    /* ---------- input ---------- */
    function local(e) {
      var r = canvas.getBoundingClientRect();
      return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr];
    }
    if (o.interactive) {
      var et = o.eventTarget;
      et.addEventListener('pointermove', function (e) {
        var p = local(e);
        if (fine && e.pointerType !== 'touch' && !mouse.down) {
          var nowS = performance.now() / 1000, last = trail[trail.length - 1];
          if (mouse.inside && mouse.pt) {
            var pdt = Math.max(0.008, nowS - mouse.pt);
            var vx = (p[0] - mouse.x) / pdt, vy = (p[1] - mouse.y) / pdt;
            mouse.vx = mouse.vx * 0.5 + vx * 0.5; mouse.vy = mouse.vy * 0.5 + vy * 0.5;
            if (!last || nowS - last.t > 0.028) {
              trail.push({ x: p[0], y: p[1], vx: mouse.vx, vy: mouse.vy, t: nowS });
              if (trail.length > 40) trail.shift();
            }
          } else { mouse.vx = 0; mouse.vy = 0; }
          mouse.pt = nowS;
        }
        mouse.x = p[0]; mouse.y = p[1];
        if (!mouse.inside) { mouse.sx = p[0]; mouse.sy = p[1]; }
        mouse.inside = true;
        if (mouse.down) {
          var dx = p[0] - mouse.lx;
          mouse.moved += Math.abs(dx) + Math.abs(p[1] - mouse.ly);
          st.userYaw += dx / dpr * 0.0065; st.yawV = dx / dpr * 0.0065 * 0.9;
          mouse.lx = p[0]; mouse.ly = p[1];
        }
      });
      et.addEventListener('pointerleave', function () { mouse.inside = false; mouse.down = false; mouse.pt = 0; });
      et.addEventListener('pointerdown', function (e) {
        if (e.target.closest && e.target.closest('a,button,input,label,[data-no-drag]')) return;
        var p = local(e);
        mouse.down = true; mouse.moved = 0; mouse.lx = p[0]; mouse.ly = p[1]; mouse.t = performance.now();
        st.yawV = 0;
      });
      window.addEventListener('pointerup', function (e) {
        if (!mouse.down) return;
        mouse.down = false;
        if (mouse.moved < 6 * dpr && performance.now() - mouse.t < 450) {
          var p = local(e);
          burst.t = performance.now() / 1000; burst.x = p[0]; burst.y = p[1];
        }
      });
    }

    /* ---------- lifecycle ---------- */
    var io = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; sync(); }, { rootMargin: '120px' });
    io.observe(canvas);
    document.addEventListener('visibilitychange', sync);
    var covered = false;
    if (C.Flow) C.Flow.cover(canvas, function (c) { covered = c; sync(); });
    function sync() {
      var should = visible && !covered && !document.hidden;
      if (should && !running) { running = true; lastT = 0; schedule(); }
      else if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }
    var rsT = 0;
    new ResizeObserver(function () {
      clearTimeout(rsT);
      rsT = setTimeout(function () { if (fontReady) { build(); bridge = null; } }, 120);
    }).observe(canvas);
    C.onScale(function () { if (fontReady && !stage) { build(); bridge = null; } });

    // opts.fonts: fonts of the copy around the cherry; it starts once they are in and the copy stands still
    C.fonts(['500 12px "Geist Mono"'].concat(opts.fonts || [])).then(function () {
      fontReady = true; build(); sync();
    });

    var api = {
      setMode: function (m) {
        var w = m === 'wire' ? 1 : 0;
        if (w === st.wireTarget) return;
        st.wireTarget = w;
        if (w) st.pathT0 = performance.now() / 1000 + 0.15;
      },
      setSource: function (sym) {
        sym = sym || null;
        if (sym === source && pendingSource === undefined) return;
        pendingSource = sym;
        swapT = performance.now() / 1000;
        if (st.wireTarget) st.pathT0 = swapT + 0.3;
      },
      setFocus: function (part) {
        var on = 1, off = 0.1;
        st.partT = !part ? [1, 1, 1, 1, 1]
          : part === 'body' ? [on, on, off, off, off]
          : part === 'stem' ? [off, off, on, on, off]
          : [off, off, off, off, on];
      },
      setLayout: function (l) {
        take(l);
        if (fontReady) { build(); bridge = null; }
      },
      glyphs: function () { return glyphCount; },
      // current pose and placement in viewport CSS px, for the page loader handoff
      view: function () {
        if (!built) measure();   // the place is known before the fonts are
        var f = C.fit(canvas);
        return { x: f.x + hox * f.kx, y: f.y + hoy * f.ky, ppu: ppu, ready: built && fontReady, at: asm.on ? asm.tA : 99 };
      },
      // page loader: render into its canvas until handed back; x, y in that canvas's own pixels
      stage: function (cv) { stage = { canvas: cv, ctx: cv.getContext('2d'), x: 0, y: 0 }; unstageNext = false; },
      place: function (x, y) { if (stage) { stage.x = x; stage.y = y; } },
      unstage: function () { if (stage) unstageNext = true; asm.sp = 1; },
      speed: function (k) { asm.sp = asm.speed = k; },
      destroy: function () { running = false; io.disconnect(); unsub(); }
    };
    return api;
  }

  // shared geometry for the page loader, so its particles land on the exact same shape
  GlyphCherry.model = {
    GEO: GEO, STEMS: STEMS, LEAF: LEAF, CAM: CAM, SHIFT_Y: SHIFT_Y, L: L, HV: HV, NS: NS,
    GLYPHS: GLYPHS, leafPoint: leafPoint, leafHalfWidth: leafHalfWidth,
    atlas: function (fontPx) { return buildAtlas(PALETTES.hero, fontPx); }
  };
  // One late frame must not make the picture jump, so a frame moves it by 50 ms at most. Where every frame
  // is late (no graphics card, a busy computer) that limit would play the intro in slow motion, so there it
  // follows the usual frame time. C.pace() returns step(gap): seconds since the last frame in, seconds to move out.
  C.pace = function () {
    var usual = 0.016;
    return function (gap) {
      var most = Math.min(0.15, Math.max(0.05, usual * 1.2));
      usual += (Math.min(gap, 0.25) - usual) * 0.25;
      return Math.min(gap, most);
    };
  };

  C.GlyphCherry = GlyphCherry;
})();
