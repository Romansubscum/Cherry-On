/*
 * GlyphKit: the shared engine behind the glyph heroes of the inner pages, so they
 * behave exactly like the home cherry and the resources stack:
 *
 *   - glyphs come from a pre-shaded sprite atlas (cherry ramp + neutral ramp)
 *   - on first show they fly in and scramble into place
 *   - around the cursor they scatter and scramble, a click sends a burst through
 *     them, dragging spins the object with inertia
 *   - the loop runs only while the canvas is on screen; reduced motion shows the
 *     settled frame without the intro and idle drift
 *
 * A hero supplies build(k) for layout on resize and draw(k) per frame, and places
 * glyphs with k.place(...) + k.glyph(...). Canvas sizes come from C.fit (fit.js).
 */
(function () {
  'use strict';
  var C = window.Cherry;
  var GLYPHS = ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:;%+-/$#*()<>=_|~@!?^σΔ±·→';
  var NG = GLYPHS.length, GI = {};
  for (var i = 0; i < NG; i++) GI[GLYPHS[i]] = i;
  var MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  // same ramps as the home cherry and the resources stack; the last shade is the flash colour
  var RAMPS = [
    ['#2b0710', '#45091a', '#5f0c22', '#7a0f2a', '#961332', '#b2173a', '#cc1d42', '#e2294c', '#f04b66', '#fb7488', '#ffa3b0', '#ffd9de', '#ffffff'],
    ['#232428', '#2e2f34', '#3a3b40', '#4b4c52', '#5e5f66', '#72737a', '#88898f', '#9e9fa5', '#b4b5ba', '#c9cace', '#dcdde0', '#ecedef', '#ffffff'],
    // fees / positive flows, the site's #6ee7a0
    ['#0d2219', '#123024', '#173e2e', '#1d4d39', '#245e45', '#2c7152', '#368660', '#439c6f', '#53b27f', '#6ee7a0', '#9cf0c0', '#cdf8df', '#ffffff']
  ];
  var NS = 13;
  var CHERRY = 0, NEUTRAL = 1, GREEN = 2;

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function easeOut(x) { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); }
  function encode(str, len) {
    var n = len || str.length, a = new Uint8Array(n);
    for (var k = 0; k < n; k++) { var g = k < str.length ? GI[str[k]] : 0; a[k] = g === undefined ? GI['?'] : g; }
    return a;
  }

  function buildAtlas(fontPx, batch) {
    // a sheet that goes to WebGL is drawn in memory: reading it back from the GPU would stall the page
    var c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: !!batch });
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
    return { c: c, cw: cw, ch: ch, adv: adv };
  }

  /*
   * Batch: all glyphs of a frame in one draw call.
   * Canvas 2D pays for every drawImage, and the 3D objects place four to six thousand glyphs a frame.
   * One WebGL context per page draws them together, and the picture is copied into the engine's own
   * 2D canvas, so labels, masks and layout stay as they were. Engines ask for it with `batch: true`.
   * Without WebGL 2, or after a lost context, they draw glyph by glyph as before.
   */
  var Batch = (function () {
    var F = 9, data = new Float32Array(F * 4096), n = 0, c = null, gl = null, dead = false, U = {}, buf = null;
    var VS = '#version 300 es\nin vec2 q;in vec4 m;in vec2 e;in vec3 b;uniform vec2 R,S,T;out vec2 uv;flat out vec4 lim;flat out float al;' +
      'void main(){vec2 v=q*S,p=e+m.xy*v.x+m.zw*v.y;gl_Position=vec4(p.x/R.x*2.-1.,1.-p.y/R.y*2.,0.,1.);' +
      'vec2 o=b.yz*S;uv=o+(q+.5)*S;lim=vec4(o+.5,o+S-.5);al=b.x;}';
    // the clamp keeps bilinear sampling inside one sprite
    var FS = '#version 300 es\nprecision highp float;uniform sampler2D A;uniform vec2 T;in vec2 uv;flat in vec4 lim;flat in float al;out vec4 o;' +
      'void main(){o=texture(A,clamp(uv,lim.xy,lim.zw)/T)*al;}';
    function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    function init() {
      c = document.createElement('canvas');
      gl = c.getContext('webgl2', { antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true });
      if (!gl) { dead = true; return; }
      c.addEventListener('webglcontextlost', function () { dead = true; });
      var p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FS));
      ['q', 'm', 'e', 'b'].forEach(function (a, i) { gl.bindAttribLocation(p, i, a); });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { dead = true; return; }
      gl.useProgram(p);
      ['R', 'S', 'T'].forEach(function (u) { U[u] = gl.getUniformLocation(p, u); });
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      [[1, 4, 0], [2, 2, 16], [3, 3, 24]].forEach(function (a) {
        gl.enableVertexAttribArray(a[0]); gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, F * 4, a[2]); gl.vertexAttribDivisor(a[0], 1);
      });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    }
    function texture(A) {
      A.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, A.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, A.c);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    return {
      ready: function () { if (!c && !dead) init(); return !dead; },
      // a, b, c, d, x, y as in ctx.setTransform; col and row pick the sprite, whose middle lands on (x, y)
      push: function (a, b, c, d, x, y, alpha, col, row) {
        var i = n * F;
        if (i + F > data.length) { var more = new Float32Array(data.length * 2); more.set(data); data = more; }
        data[i] = a; data[i + 1] = b; data[i + 2] = c; data[i + 3] = d; data[i + 4] = x; data[i + 5] = y;
        data[i + 6] = alpha > 1 ? 1 : alpha; data[i + 7] = col; data[i + 8] = row;
        n++;
      },
      flush: function (ctx, A, W, H) {
        if (!n) return;
        if (!dead) {
          if (c.width < W || c.height < H) { c.width = Math.max(c.width, W); c.height = Math.max(c.height, H); }
          if (!A.tex) texture(A); else gl.bindTexture(gl.TEXTURE_2D, A.tex);
          gl.viewport(0, c.height - H, W, H); gl.scissor(0, c.height - H, W, H); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.uniform2f(U.R, W, H); gl.uniform2f(U.S, A.cw, A.ch); gl.uniform2f(U.T, A.c.width, A.c.height);
          gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * F), gl.STREAM_DRAW);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
          ctx.globalAlpha = 1;
          ctx.drawImage(c, 0, 0, W, H, 0, 0, W, H);
        }
        n = 0;
      },
      drop: function (A) { if (A && A.tex && !dead) gl.deleteTexture(A.tex); }
    };
  })();

  function Engine(canvas, o) {
    var ctx = canvas.getContext('2d');
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var et = o.eventTarget || canvas;
    var running = false, raf = 0, lastT = 0, visible = false, ready = false;
    var mouse = { x: -9999, y: -9999, sx: -9999, sy: -9999, inside: false, hov: 0, down: false, lx: 0, ly: 0, moved: 0, t: 0 };
    var burst = { t: -10, x: 0, y: 0 };
    // hover field: radius and push in CSS px (o.hover overrides for denser pieces such as tables)
    var HR = (o.hover && o.hover.r) || 120, HP = (o.hover && o.hover.push) || 46, BA = o.burst || 1;
    // FX: result of place(): displaced position, alpha, brightness boost, scramble flag
    var FX = { x: 0, y: 0, a: 1, v: 0, scr: false, skip: false };
    var batch = false;  // this frame goes through Batch
    var sweepAt = null; // where the next section's edge crosses this canvas (js/flow.js)

    var k = {
      ctx: ctx, canvas: canvas, reduced: reduced, motion: reduced ? 0 : 1,
      W: 0, H: 0, cssW: 0, cssH: 0, dpr: 1, t: 0, dt: 0, atlas: null,
      introT0: -1, intro: o.intro === false ? null : o.intro || { from: 'below', dur: 0.95, spread: 0.7 },
      mouse: mouse, FX: FX, NS: NS, CHERRY: CHERRY, NEUTRAL: NEUTRAL, GREEN: GREEN, NG: NG,
      userYaw: 0, yawV: 0, parX: 0, parY: 0,
      encode: encode, clamp: clamp,
      font: function (px) { if (o.batch) Batch.drop(k.atlas); k.atlas = buildAtlas(Math.max(5, Math.round(px * k.dpr * 10) / 10), o.batch && Batch.ready()); return k.atlas; },
      // intro flight + hover scatter + click burst for one glyph at screen (x, y).
      // order 0..1 staggers the intro (e.g. left to right); r0..r2 are per-glyph randoms.
      place: function (x, y, a, order, r0, r1, r2) {
        FX.x = x; FX.y = y; FX.a = a; FX.v = 0; FX.scr = false; FX.skip = false;
        var t = k.t, W = k.W, H = k.H, dpr = k.dpr;
        if (k.intro && k.introT0 >= 0 && !reduced) {
          var I = k.intro, p = (t - k.introT0 - (0.08 + order * 0.6 + r0 * (I.spread || 0.7))) / (I.dur || 0.95);
          if (p <= 0) { FX.skip = true; return FX; }
          if (p < 1) {
            var e = easeOut(p), sx0, sy0;
            if (I.from === 'left') { sx0 = (r1 * 0.5 - 0.2) * W; sy0 = y + (r2 - 0.5) * H * 0.5; }
            else { sx0 = x + (r1 - 0.5) * W * 0.5; sy0 = H * (1.05 + r2 * 0.2); }
            FX.x = sx0 + (x - sx0) * e; FX.y = sy0 + (y - sy0) * e;
            FX.a *= Math.min(1, p * 2.5);
            if (p < 0.8) FX.scr = true;
          }
        }
        if (mouse.hov > 0.002) {
          var hr = HR * dpr, dx = FX.x - mouse.sx, dy = FX.y - mouse.sy, d2 = dx * dx + dy * dy;
          if (d2 < hr * hr) {
            var d = Math.sqrt(d2) + 0.01, f = 1 - d / hr; f = f * f * mouse.hov;
            FX.x += dx / d * f * HP * dpr; FX.y += dy / d * f * HP * dpr;
            FX.v += f * 0.9; if (f > 0.1) FX.scr = true;
          }
        }
        var bt = t - burst.t;
        if (bt < 1.6) {
          var bx = FX.x - burst.x, by = FX.y - burst.y, bd2 = bx * bx + by * by, sg = 230 * dpr;
          var fall = Math.exp(-bd2 / (2 * sg * sg));
          if (fall > 0.01) {
            var bd = Math.sqrt(bd2) + 0.01;
            var amp = Math.exp(-3.2 * bt) * (1 - Math.exp(-22 * bt)) * 120 * BA * dpr * fall * (0.6 + r2 * 0.8);
            FX.x += bx / bd * amp; FX.y += by / bd * amp;
            if (amp > 6 * dpr) FX.scr = true;
            FX.v += amp / (120 * dpr) * 0.6;
          }
        }
        // the next section's edge lifts glyphs off their slots as it slides over the hero
        if (sweepAt && !FX.skip) C.Flow.sweep(FX, sweepAt, r0, r1, r2, t, dpr);
        return FX;
      },
      scrambled: function (idx, salt) {
        if (FX.scr === 3) return 1 + (((idx * 7919 + salt * 104729 + ((k.t * 9) | 0) * 31) >>> 0) % 10); // loose digits
        return 1 + (((idx * 7919 + salt * 104729 + ((k.t * 14) | 0) * 31) >>> 0) % (NG - 2));
      },
      // draw glyph g from ramp at brightness v (0..1, >1 = flash) centred on (x, y)
      glyph: function (g, ramp, v, x, y, scale, alpha, flip) {
        var A = k.atlas, row = v > 1.02 ? NS - 1 : clamp((v * (NS - 2)) | 0, 0, NS - 2);
        if (batch) { Batch.push(flip ? -scale : scale, 0, 0, scale, x, y, alpha, g, ramp * NS + row); return; }
        if (flip) { ctx.setTransform(-1, 0, 0, 1, x, y); k.glyph(g, ramp, v, 0, 0, scale, alpha); ctx.setTransform(1, 0, 0, 1, 0, 0); return; }
        var dw = A.cw * scale, dh = A.ch * scale;
        ctx.globalAlpha = alpha > 1 ? 1 : alpha;
        ctx.drawImage(A.c, g * A.cw, (ramp * NS + row) * A.ch, A.cw, A.ch, x - dw / 2, y - dh / 2, dw, dh);
      },
      // put the glyphs so far on the canvas, before labels go on top of them
      flush: function () { if (batch) Batch.flush(ctx, k.atlas, k.W, k.H); },
      // CSS-px pointer position, or null when outside
      pointer: function () { return mouse.inside ? { x: mouse.x / k.dpr, y: mouse.y / k.dpr } : null; },
      redraw: function () { if (ready) paint(); },
      // content that arrives after the first layout (an image, new data)
      rebuild: function () { if (ready) { size(); if (reduced) paint(); } }
    };

    function size() {
      var f = C.fit(canvas);
      k.dpr = f.dpr; k.cssW = Math.max(1, f.w); k.cssH = Math.max(1, f.h); k.W = f.W; k.H = f.H;
      k.edge = (parseFloat(getComputedStyle(canvas).getPropertyValue('--edge')) || 16) * f.dpr;   // corner labels: inset from the right
      canvas.width = k.W; canvas.height = k.H;
      o.build(k);
      ready = true;
    }
    function paint() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, k.W, k.H);
      batch = !!o.batch && Batch.ready();
      o.draw(k);
      k.flush();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
    }
    function frame(now) {
      raf = 0;
      if (!running) return;
      var tt = now / 1000, dt = Math.min(0.05, lastT ? tt - lastT : 0.016);
      lastT = tt; k.t = tt; k.dt = dt;
      if (!ready) { schedule(); return; }
      if (k.introT0 < 0) k.introT0 = tt;
      mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 14);
      mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 14);
      mouse.hov += ((mouse.inside && !mouse.down ? 1 : 0) - mouse.hov) * Math.min(1, dt * 6);
      if (!mouse.down) { k.userYaw += k.yawV; k.yawV *= Math.pow(0.04, dt); }
      var px = mouse.inside ? mouse.x / k.W - 0.5 : 0, py = mouse.inside ? mouse.y / k.H - 0.5 : 0;
      k.parX += (px - k.parX) * Math.min(1, dt * 2.5);
      k.parY += (py - k.parY) * Math.min(1, dt * 2.5);
      if (o.step) o.step(k);
      sweepAt = C.Flow ? C.Flow.edge(canvas, k.dpr) : null;
      paint();
      schedule();
    }
    function schedule() { if (running && !raf) raf = requestAnimationFrame(frame); }

    function local(e) { var r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * k.dpr, (e.clientY - r.top) * k.dpr]; }
    et.addEventListener('pointermove', function (e) {
      var p = local(e);
      mouse.x = p[0]; mouse.y = p[1];
      if (!mouse.inside) { mouse.sx = p[0]; mouse.sy = p[1]; }
      mouse.inside = true;
      if (mouse.down && o.drag !== false) {
        var dx = p[0] - mouse.lx;
        mouse.moved += Math.abs(dx) + Math.abs(p[1] - mouse.ly);
        k.userYaw += dx / k.dpr * 0.0065; k.yawV = dx / k.dpr * 0.0065 * 0.9;
        mouse.lx = p[0]; mouse.ly = p[1];
      }
      if (reduced) k.redraw();
    });
    et.addEventListener('pointerleave', function () { mouse.inside = false; mouse.down = false; if (reduced) k.redraw(); });
    et.addEventListener('pointerdown', function (e) {
      if (e.target.closest && e.target.closest('a,button,input,label,[data-no-drag]')) return;
      var p = local(e);
      mouse.down = true; mouse.moved = 0; mouse.lx = p[0]; mouse.ly = p[1]; mouse.t = performance.now(); k.yawV = 0;
    });
    window.addEventListener('pointerup', function (e) {
      if (!mouse.down) return;
      mouse.down = false;
      if (mouse.moved < 6 * k.dpr && performance.now() - mouse.t < 450) {
        var p = local(e);
        burst.t = performance.now() / 1000; burst.x = p[0]; burst.y = p[1];
      }
    });

    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; sync(); }, { rootMargin: o.margin || '120px' }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
    var covered = false;
    if (C.Flow) C.Flow.cover(canvas, function (c) { covered = c; sync(); });
    function sync() {
      // reduced motion: no loop, one settled frame (redrawn on pointer moves for the readout)
      if (reduced) { if (ready) { k.t = performance.now() / 1000; paint(); } return; }
      var should = visible && !covered && !document.hidden;
      if (should && !running) { running = true; lastT = 0; schedule(); }
      else if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }
    var rsT = 0;
    new ResizeObserver(function () { clearTimeout(rsT); rsT = setTimeout(function () { if (ready) { size(); if (reduced) paint(); } }, 120); }).observe(canvas);
    C.keepFit(canvas, function (f) {
      if (!ready) return;
      // one row of pixels more or less: the model stays as it is, only the bitmap changes
      if (f.dpr === k.dpr && Math.abs(f.W - k.W) < 2 && Math.abs(f.H - k.H) < 2) { canvas.width = k.W = f.W; canvas.height = k.H = f.H; }
      else size();
      if (running || reduced) paint();
    });
    C.fonts('500 12px "Geist Mono"').then(function () { C.turn(canvas, function () { size(); sync(); }); });
    return k;
  }

  C.GlyphBatch = Batch;
  C.GlyphKit = { Engine: Engine, encode: encode, GLYPHS: GLYPHS, MONO: MONO, NS: NS, CHERRY: CHERRY, NEUTRAL: NEUTRAL, GREEN: GREEN };
})();
