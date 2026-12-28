/*
 * GlyphObjects: solid 3D objects drawn in glyphs, for the page heroes.
 *
 *   scales  - (strategies page) delta-neutral balance: the LP position on one pan, the hedge on the
 *             other. Price drifts, the beam tips, a hedge adjustment levels it.
 *   vault   - vault door (security page): the owner's key opens it and the cherry is
 *             inside, the operator's key turns the wheel and nothing gives.
 *   gears   - (methodology page) range engine, hedge and fees as three meshed gears.
 *   chain, month, boxes - registered by js/glyph-objects-more.js (track record, note, positions).
 *
 * Rendering is classic solid ASCII: every surface is sampled into points (with
 * normals and a text coordinate, so the object is "written" in its own data),
 * points are rotated, projected and z-buffered into a character grid, and each
 * filled cell is shaded by its normal against a light. Cells go through GlyphKit's
 * place()/glyph(), so the object assembles on load, scatters and scrambles around
 * the cursor, spins on drag and bursts on click, exactly like the home cherry.
 * Text changes on the surfaces (live values) flash.
 *
 * Values are SIMULATED.
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C && C.GlyphKit;
  if (!K) return;
  var MONO = K.MONO, TAU = Math.PI * 2, DOT = K.encode('·')[0];
  // classic ASCII luminance ramp, dark to light
  var SHADE = K.encode('.,:;-=+*#%@');
  // contour glyphs; a back-slash is drawn as a mirrored '/'
  var E_H = K.encode('-')[0], E_V = K.encode('|')[0], E_D = K.encode('/')[0];
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ink(a) { return 'rgba(242,240,241,' + a + ')'; }
  function ease(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function sgn(v, dp) { return (v >= 0 ? '+' : '-') + Math.abs(v).toFixed(dp); }

  var HUD = 1;                                  // captions fade in once the object has assembled
  function label(ctx, text, x, y, o) {
    o = o || {};
    ctx.font = (o.weight || 500) + ' ' + (o.size || 10) * o.dpr + 'px ' + MONO;
    ctx.textAlign = o.align || 'left'; ctx.textBaseline = 'alphabetic';
    if (o.plate) {
      var w = ctx.measureText(text).width, h = ((o.size || 10) + 8) * o.dpr, pad = 6 * o.dpr;
      var bx = o.align === 'right' ? x - w - pad : o.align === 'center' ? x - w / 2 - pad : x - pad;
      ctx.globalAlpha = HUD;
      ctx.fillStyle = o.plate; ctx.fillRect(bx, y - h + 4 * o.dpr, w + pad * 2, h);
    }
    ctx.globalAlpha = HUD;
    ctx.fillStyle = o.color || ink(0.6);
    ctx.fillText(text, x, y);
  }

  /* ---------- 3x3 matrices (row-major) ---------- */
  function I3() { return [1, 0, 0, 0, 1, 0, 0, 0, 1]; }
  function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; }
  function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
  function rotZ(a) { var c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
  function mul(A, B) {
    var o = new Array(9);
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
    return o;
  }
  function mulv(m, v) { return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]; }
  // rotation m about the point p: returns the translation that goes with m
  function about(m, p) { var q = mulv(m, p); return [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; }

  /* ---------- surface sampling ----------
     Every sample: position, normal, and a text index from its surface coordinates
     (u along, v across, in world units), so text flows over the surface. */
  function Geo(step, adv, lh) {
    var a = [], ti = [], tm = 0;
    // tm 1: the surface carries the part's text; 0: it is shaded with the luminance ramp
    function mode(m) { tm = m ? 1 : 0; }
    function push(x, y, z, nx, ny, nz, u, v) {
      a.push(x, y, z, nx, ny, nz);
      ti.push(tm ? Math.floor(u / adv) + Math.floor(v / lh) * 13 : -1);
    }
    // surface of revolution: prof = [[r, h], ...] traced so the outside is on the right
    function lathe(prof, o) {
      o = o || {};
      var ax = o.axis || 'y', c = o.c || [0, 0, 0], p0 = o.phi0 || 0, p1 = o.phi1 == null ? TAU : o.phi1, s0 = 0;
      for (var i = 0; i < prof.length - 1; i++) {
        var A = prof[i], B = prof[i + 1], dr = B[0] - A[0], dh = B[1] - A[1], L = Math.sqrt(dr * dr + dh * dh);
        if (L < 1e-6) continue;
        var nr = dh / L, nh = -dr / L, ns = Math.max(1, Math.ceil(L / step));
        for (var j = 0; j < ns; j++) {
          var f = (j + 0.5) / ns, r = A[0] + dr * f, h = A[1] + dh * f, v = s0 + L * f;
          var na = Math.max(6, Math.ceil((p1 - p0) * r / step));
          for (var q = 0; q < na; q++) {
            var ph = p0 + (p1 - p0) * (q + 0.5) / na, co = Math.cos(ph), si = Math.sin(ph), u = (ph - p0) * Math.max(r, 0.06);
            if (ax === 'y') push(c[0] + r * co, c[1] + h, c[2] - r * si, nr * co, nh, -nr * si, u, v);
            else if (ax === 'z') push(c[0] + r * co, c[1] - r * si, c[2] + h, nr * co, -nr * si, nh, u, v);
            else push(c[0] + h, c[1] + r * co, c[2] - r * si, nh, nr * co, -nr * si, u, v);
          }
        }
        s0 += L;
      }
    }
    // flat disc facing +z; its text runs in straight horizontal lines
    function disc(r, z) {
      var n = Math.ceil(2 * r / step);
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
        var x = -r + 2 * r * (i + 0.5) / n, y = r - 2 * r * (j + 0.5) / n;
        if (x * x + y * y <= r * r) push(x, y, z, 0, 0, 1, x + r, r - y);
      }
    }
    function cyl(r, h0, h1, o) { lathe([[0, h0], [r, h0], [r, h1], [0, h1]], o); }
    function sphere(r, o) {
      var p = [];
      for (var i = 0; i <= 16; i++) { var al = -Math.PI / 2 + Math.PI * i / 16; p.push([r * Math.cos(al), r * Math.sin(al)]); }
      lathe(p, o);
    }
    function torus(R, r, o) {
      var p = [];
      for (var i = 0; i <= 28; i++) { var al = TAU * i / 28; p.push([R + r * Math.cos(al), r * Math.sin(al)]); }
      lathe(p, o);
    }
    function face(o, U, V, n) {
      var lu = Math.hypot(U[0], U[1], U[2]), lv = Math.hypot(V[0], V[1], V[2]);
      var nu = Math.max(1, Math.ceil(lu / step)), nv = Math.max(1, Math.ceil(lv / step));
      for (var i = 0; i < nu; i++) for (var j = 0; j < nv; j++) {
        var fu = (i + 0.5) / nu, fv = (j + 0.5) / nv;
        push(o[0] + U[0] * fu + V[0] * fv, o[1] + U[1] * fu + V[1] * fv, o[2] + U[2] * fu + V[2] * fv, n[0], n[1], n[2], fu * lu, fv * lv);
      }
    }
    function box(x0, x1, y0, y1, z0, z1) {
      face([x0, y1, z1], [x1 - x0, 0, 0], [0, y0 - y1, 0], [0, 0, 1]);
      face([x1, y1, z0], [x0 - x1, 0, 0], [0, y0 - y1, 0], [0, 0, -1]);
      face([x1, y1, z1], [0, 0, z0 - z1], [0, y0 - y1, 0], [1, 0, 0]);
      face([x0, y1, z0], [0, 0, z1 - z0], [0, y0 - y1, 0], [-1, 0, 0]);
      face([x0, y1, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0]);
      face([x0, y0, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], [0, -1, 0]);
    }
    function tube(P0, P1, r) {
      var d = [P1[0] - P0[0], P1[1] - P0[1], P1[2] - P0[2]], L = Math.hypot(d[0], d[1], d[2]);
      d = [d[0] / L, d[1] / L, d[2] / L];
      var up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      var e1 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]], l1 = Math.hypot(e1[0], e1[1], e1[2]);
      e1 = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
      var e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
      var ns = Math.max(1, Math.ceil(L / step)), na = Math.max(6, Math.ceil(TAU * r / step));
      for (var j = 0; j < ns; j++) for (var q = 0; q < na; q++) {
        var s = L * (j + 0.5) / ns, ph = TAU * (q + 0.5) / na, co = Math.cos(ph), si = Math.sin(ph);
        var n = [e1[0] * co + e2[0] * si, e1[1] * co + e2[1] * si, e1[2] * co + e2[2] * si];
        push(P0[0] + d[0] * s + n[0] * r, P0[1] + d[1] * s + n[1] * r, P0[2] + d[2] * s + n[2] * r, n[0], n[1], n[2], ph * r, s);
      }
    }
    // spur gear in the xy plane, thickness t along z, teeth on pitch radius R
    // holes = [count, distance from the axle, radius]
    function gear(R, N, t, rh, holes) {
      var m = 2 * R / N, ro = R + m * 0.95, rr = R - m * 1.1, per = TAU / N, i, j, q;
      function rp(th) {
        var f = ((th / per) % 1 + 1) % 1;
        var k = f < 0.2 ? 0 : f < 0.32 ? (f - 0.2) / 0.12 : f < 0.58 ? 1 : f < 0.7 ? 1 - (f - 0.58) / 0.12 : 0;
        return rr + (ro - rr) * k;
      }
      var nth = Math.ceil(TAU * ro / step);
      for (i = 0; i < nth; i++) {
        var th = TAU * (i + 0.5) / nth, co = Math.cos(th), si = Math.sin(th), rm = rp(th), nr = Math.max(1, Math.ceil((rm - rh) / step));
        for (j = 0; j < nr; j++) {
          var r = rh + (rm - rh) * (j + 0.5) / nr;
          tm = r < R - m * 1.25 ? 1 : 0;
          if (holes) {
            var ha = Math.round(th / (TAU / holes[0])) * TAU / holes[0], hx = r * co - holes[1] * Math.cos(ha), hy = r * si - holes[1] * Math.sin(ha), hd = Math.sqrt(hx * hx + hy * hy);
            if (hd < holes[2]) continue;
            if (hd < holes[2] + 0.02) tm = 0;
          }
          push(r * co, r * si, t / 2, 0, 0, 1, th * r, ro - r);
          push(r * co, r * si, -t / 2, 0, 0, -1, th * r, ro - r);
        }
      }
      tm = 0;
      var M = nth * 4, px = rp(0), py = 0, arc = 0, nz = Math.max(1, Math.ceil(t / step));
      for (i = 1; i <= M; i++) {
        var a2 = TAU * i / M, rr2 = rp(a2), x2 = rr2 * Math.cos(a2), y2 = rr2 * Math.sin(a2);
        var dx = x2 - px, dy = y2 - py, L = Math.hypot(dx, dy) || 1e-6, ns = Math.max(1, Math.ceil(L / step));
        for (j = 0; j < ns; j++) for (q = 0; q < nz; q++) {
          var f = (j + 0.5) / ns;
          push(px + dx * f, py + dy * f, -t / 2 + t * (q + 0.5) / nz, dy / L, -dx / L, 0, arc + L * f, t * (q + 0.5) / nz);
        }
        arc += L; px = x2; py = y2;
      }
      cyl(rh, -t / 2 - 0.09, t / 2 + 0.09, { axis: 'z' });   // axle
    }
    return {
      mode: mode, face: face, lathe: lathe, disc: disc, cyl: cyl, sphere: sphere, torus: torus, box: box, tube: tube, gear: gear,
      done: function () { return { P: new Float32Array(a), ti: ti, n: a.length / 6 }; }
    };
  }

  /* =========================================================
     Models. Each returns { parts, c (centre), half (half extent), yaw, pitch,
     step(k), hud(k, ctx, proj, D) }. A part: points + text + ramp + transform.
     ========================================================= */

  // 1. Scales: delta-neutral balance
  function Scales(mk) {
    var PIV = [0, 0.7, 0];
    var th = 0.1, thV = 0, p = 0.25, lp = 0.42, hedge = -0.42, adjT = -9, nextAdj = 3.2, txtT = 0;
    function net() { return lp + hedge; }
    function hook(sign) { var m = rotZ(th), q = mulv(m, [sign * 0.95, -0.035, 0]); return [PIV[0] + q[0], PIV[1] + q[1], PIV[2] + q[2]]; }
    function beamXf(o) { o.m = rotZ(th); o.t = about(o.m, PIV); }
    function panXf(sign) { return function (o) { o.m = rotZ(-thV * 0.02); o.t = hook(sign); }; }
    function pan(g) {
      g.torus(0.035, 0.011, { axis: 'z' });
      for (var i = 0; i < 3; i++) {
        var a = Math.PI / 2 + i * TAU / 3;
        g.tube([0, -0.02, 0], [0.41 * Math.cos(a), -0.63, -0.41 * Math.sin(a)], 0.009);
      }
      g.lathe([[0, -0.8], [0.3, -0.78], [0.44, -0.64], [0.41, -0.62], [0.28, -0.73], [0, -0.75]]);
    }
    var parts = [
      mk(K.NEUTRAL, 'DELTA·NEUTRAL·0.000·BALANCE·', function (g) {
        g.mode(0);
        g.lathe([[0, -1.14], [0.64, -1.14], [0.64, -1.07], [0.52, -1.02], [0.44, -0.98], [0.12, -0.95], [0.07, -0.9], [0.07, 0.6], [0.11, 0.63], [0.11, 0.66], [0, 0.66]]);
        g.box(-0.075, 0.075, 0.64, 0.79, -0.06, 0.06);
        g.sphere(0.07, { c: [0, 0.87, 0] });
        g.mode(1);
        g.torus(0.3, 0.014, { axis: 'z', c: [0, 0.7, 0.07], phi0: Math.PI / 2 - 0.55, phi1: Math.PI / 2 + 0.55 });
      }, null, -0.04),
      mk(K.NEUTRAL, 'NET·Δ·HEDGE·ADJ·', function (g) {
        g.box(-1.02, 1.02, 0.665, 0.735, -0.035, 0.035);
        g.sphere(0.045, { c: [-1.02, 0.7, 0] }); g.sphere(0.045, { c: [1.02, 0.7, 0] });
        g.box(-0.012, 0.012, 0.42, 0.66, 0.07, 0.09);
      }, beamXf, 0.04),
      mk(K.NEUTRAL, '··', pan, panXf(-1), -0.06),
      mk(K.NEUTRAL, '··', pan, panXf(1), -0.06),
      mk(K.CHERRY, 'LP·Δ +0.420·ETH/USDC·', function (g) {
        g.mode(1);
        for (var i = 0; i < 3; i++) g.cyl(0.21 - i * 0.02, 0, 0.066, { c: [0.02 * i - 0.02, -0.75 + i * 0.068, 0.012 * i] });
      }, panXf(-1), 0.08, 'lp'),
      mk(K.NEUTRAL, 'HEDGE·Δ -0.420·AAVE·BORROW·', function (g) {
        g.mode(1);
        g.box(-0.17, 0.17, -0.75, -0.42, -0.17, 0.17);
      }, panXf(1), 0.2, 'hedge')
    ];
    var txt = {}; parts.forEach(function (pt) { if (pt.key) txt[pt.key] = pt; });
    return {
      parts: parts, c: [0, -0.1, 0], half: 1.56, yaw: -0.36, pitch: 0.28,
      aria: 'Balance scales: the LP position on one pan, the hedge on the other; price moves tip the beam and hedge adjustments level it',
      step: function (k) {
        var dt = k.dt, t = k.t;
        p += (Math.random() - 0.5) * dt * 1.6 - p * 0.04 * dt;
        lp = 0.42 + 0.36 * p;
        if (t > nextAdj) { hedge = -lp + (Math.random() - 0.5) * 0.008; adjT = t; nextAdj = t + 2.8 + Math.random() * 1.8; }
        var target = clamp(net() * 2.6, -0.32, 0.32);
        thV += (40 * (target - th) - 4.2 * thV) * dt; th += thV * dt;
        if (t - txtT > 0.3) {
          txtT = t;
          mkText(txt.lp, 'LP·Δ ' + sgn(lp, 3) + '·ETH/USDC·', t);
          mkText(txt.hedge, 'HEDGE·Δ ' + sgn(hedge, 3) + '·AAVE·BORROW·', t);
        }
      },
      hud: function (k, ctx, proj, D) {
        var since = k.t - adjT, n = net();
        label(ctx, 'NET DELTA', k.W - k.edge, 26 * D, { align: 'right', color: ink(0.5), size: 9, dpr: D });
        label(ctx, sgn(n, 3), k.W - k.edge, 46 * D, { align: 'right', color: since < 0.35 ? '#ff8c9c' : '#fff', size: 17, dpr: D });
        var a = hook(-1), b = hook(1);
        var pa = proj(a[0], a[1] - 0.95, a[2]), pb = proj(b[0], b[1] - 0.95, b[2]);
        label(ctx, 'LP  ' + sgn(lp, 3), pa[0], pa[1] + 14 * D, { align: 'center', color: '#ff8c9c', size: 9, dpr: D });
        label(ctx, 'HEDGE  ' + sgn(hedge, 3), pb[0], pb[1] + 14 * D, { align: 'center', color: since < 1.2 ? '#fff' : ink(0.7), size: 9, dpr: D });
      }
    };
  }

  // 2. Vault door. The owner's key opens it and the cherry is inside; the operator's key does not.
  function Vault(mk) {
    var HINGE = [-1.13, 0, 0.02], DC = [0, 0.53, 0.0], WC = [0, -0.11, 0], BOLTS = 8;
    var swing = 0, wheel = 0, turned = 0, dial = 0, dialT = 0, dialV = 0, bolt = 1, jolt = 0, nextClick = 0;
    var who = 0, t0 = -1, state = 'LOCKED', bad = 0;
    // a part on the door: its own motion first, then the door's swing around the hinge
    function onDoor(o, m, t) {
      var d = rotY(-swing), td = about(d, HINGE), q = t ? mulv(d, t) : [0, 0, 0];
      o.m = m ? mul(d, m) : d; o.t = [q[0] + td[0], q[1] + td[1], q[2] + td[2]];
    }
    var parts = [
      // door: a chamfered rim around a recessed plate that says whose door it is
      mk(K.NEUTRAL, '··', function (g) {
        g.lathe([[0, -0.2], [0.96, -0.2], [1.0, -0.16], [1.0, 0.0], [0.9, 0.1], [0.81, 0.1], [0.73, 0.0]], { axis: 'z' });
        g.box(-1.13, -0.96, 0.42, 0.58, -0.1, 0.0); g.box(-1.13, -0.96, -0.58, -0.42, -0.1, 0.0);
      }, function (o) { onDoor(o); }, -0.06, 'door'),
      mk(K.NEUTRAL, 'OWNER KEY ONLY·', function (g) { g.mode(1); g.disc(0.73, 0.0); }, function (o) { onDoor(o); }, -0.38, 'crisp'),
      // combination dial, above the wheel
      mk(K.NEUTRAL, '··', function (g) {
        g.lathe([[0.135, 0], [0.135, 0.06], [0.105, 0.1], [0, 0.1]], { axis: 'z', c: DC });
        g.box(DC[0] - 0.014, DC[0] + 0.014, DC[1] + 0.02, DC[1] + 0.11, 0.12, 0.15);
      }, function (o) { var m = rotZ(dial); onDoor(o, m, about(m, DC)); }, 0.22),
      // wheel
      mk(K.CHERRY, '··', function (g) {
        g.cyl(0.115, 0, 0.36, { axis: 'z', c: WC }); g.sphere(0.115, { c: [WC[0], WC[1], 0.36] });
        g.torus(0.35, 0.046, { axis: 'z', c: [WC[0], WC[1], 0.3] });
        for (var i = 0; i < 5; i++) {
          var a = i * TAU / 5 + Math.PI / 2, co = Math.cos(a), si = Math.sin(a);
          g.tube([WC[0] + 0.1 * co, WC[1] + 0.1 * si, 0.3], [WC[0] + 0.48 * co, WC[1] + 0.48 * si, 0.3], 0.03);
          g.sphere(0.058, { c: [WC[0] + 0.5 * co, WC[1] + 0.5 * si, 0.3] });
        }
      }, function (o) { var m = rotZ(wheel); onDoor(o, m, about(m, WC)); }, 0.3),
      // the frame in the wall, with the shaft behind it
      mk(K.NEUTRAL, 'NON-CUSTODIAL·', function (g) {
        g.lathe([[1.42, -0.16], [1.42, 0.0], [1.33, 0.09], [1.15, 0.09], [1.05, 0.0]], { axis: 'z' });
      }, null, -0.02),
      mk(K.CHERRY, '··', function (g) { g.lathe([[1.05, 0.0], [1.05, -0.78], [0, -0.78]], { axis: 'z' }); }, null, -0.3),
      mk(K.NEUTRAL, '··', function (g) { g.cyl(0.07, 0.36, 0.64, { c: [HINGE[0], 0, HINGE[2]] }); g.cyl(0.07, -0.64, -0.36, { c: [HINGE[0], 0, HINGE[2]] }); }, null, 0.12),
      // what is kept inside
      mk(K.CHERRY, '··', function (g) { g.sphere(0.31, { c: [-0.26, -0.34, -0.34] }); g.sphere(0.27, { c: [0.36, -0.42, -0.3] }); }, null, 0.2),
      mk(K.NEUTRAL, '··', function (g) {
        g.tube([-0.26, -0.05, -0.34], [-0.1, 0.3, -0.36], 0.024); g.tube([-0.1, 0.3, -0.36], [0.16, 0.56, -0.38], 0.024);
        g.tube([0.36, -0.17, -0.3], [0.3, 0.24, -0.34], 0.024); g.tube([0.3, 0.24, -0.34], [0.16, 0.56, -0.38], 0.024);
        g.lathe([[0, 0], [0.06, 0.07], [0.1, 0.18], [0.07, 0.32], [0, 0.42]], { axis: 'x', c: [0.16, 0.57, -0.38] });
      }, null, 0.2)
    ];
    // locking bolts: they reach across the gap into the frame, and slide back to let the door go
    for (var b = 0; b < BOLTS; b++) (function (a) {
      parts.push(mk(K.CHERRY, '··', function (g) { g.tube([0.86, 0, 0.1], [1.2, 0, 0.1], 0.045); g.sphere(0.05, { c: [1.2, 0, 0.1] }); }, function (o) {
        var m = rotZ(a); onDoor(o, m, mulv(m, [(bolt - 1) * 0.24, 0, 0]));
      }, 0.24));
    })((b + 0.5) * TAU / BOLTS);
    return {
      parts: parts, c: [0, 0, -0.1], half: 1.56, yaw: -0.5, pitch: 0.15, at: [0.57, 0.475], fit: 1.08, phone: [0.56, 0.56, 1.08],
      aria: 'A vault door. Turned with the owner key it opens and a cherry stands inside; turned with the operator key it stays shut',
      step: function (k) {
        var t = k.t, dt = k.dt;
        if (t0 < 0) t0 = t + 0.4;
        var tau = t - t0, T = who ? 7.6 : 10.4;
        if (tau > T) { t0 = t; tau = 0; who = 1 - who; turned = wheel; }
        if (tau > 0.2 && tau < 1.7 && t > nextClick) { dialT += (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 1.2); nextClick = t + 0.36; }
        dialV += (60 * (dialT - dial) - 9 * dialV) * dt; dial += dialV * dt;
        if (!who) {
          bolt = 1 - ease((tau - 1.8) / 0.55) + ease((tau - 8.7) / 0.5);
          wheel = turned + TAU * 0.6 * (ease((tau - 1.7) / 1.1) - ease((tau - 8.4) / 0.9));
          swing = 1.12 * (ease((tau - 2.9) / 1.7) - ease((tau - 6.7) / 1.6));
          state = tau < 1.7 ? 'DIALLING' : tau < 2.9 ? 'UNLOCKING' : tau < 7.4 ? 'OPEN' : tau < 9.2 ? 'CLOSING' : 'LOCKED';
          jolt = 0;
        } else {
          // three tugs on a wheel that does not give
          var tug = tau > 1.8 && tau < 4.2 ? Math.max(0, Math.sin((tau - 1.8) / 0.8 * Math.PI)) * Math.exp(-((tau - 1.8) % 0.8) * 1.6) : 0;
          bolt = 1; swing = 0; wheel = turned + tug * 0.34; jolt = tug * 0.012 * Math.sin(t * 70);
          state = tau < 1.7 ? 'DIALLING' : tau < 3.9 ? 'TURNING' : 'NO PERMISSION TO OPEN';
          if (tau > 3.9 && tau < 3.95) bad = t;
        }
      },
      nudge: function () { return jolt; },
      hud: function (k, ctx, proj, D) {
        var no = state === 'NO PERMISSION TO OPEN';
        label(ctx, 'KEY', k.W - k.edge, 26 * D, { align: 'right', color: ink(0.5), size: 9, dpr: D });
        label(ctx, who ? 'OPERATOR' : 'OWNER', k.W - k.edge, 46 * D, { align: 'right', color: no && k.t - bad < 0.4 ? '#ff8c9c' : '#fff', size: 17, dpr: D });
        label(ctx, state, k.W - k.edge, 64 * D, { align: 'right', color: no || state === 'OPEN' ? '#ff8c9c' : ink(0.62), size: 9, dpr: D });
      }
    };
  }

  // 3. Gears: range engine, hedge, fees
  function Gears(mk) {
    var MOD = 0.076, TH = 0.16;
    var defs = [
      { N: 16, ramp: K.CHERRY, name: 'RANGE', bias: 0.06, holes: [6, 0.345, 0.085] },
      { N: 11, ramp: K.NEUTRAL, name: 'HEDGE', bias: -0.08, holes: [4, 0.225, 0.062] },
      { N: 8, ramp: K.NEUTRAL, name: 'FEES', bias: 0.02 }
    ];
    defs.forEach(function (d) { d.R = MOD * d.N / 2; d.per = TAU / d.N; });
    var A = defs[0], B = defs[1], G = defs[2];
    A.c = [0, 0, 0];
    var b1 = -0.45, b2 = 0.9;
    B.c = [A.c[0] + (A.R + B.R) * Math.cos(b1), A.c[1] + (A.R + B.R) * Math.sin(b1), 0.02];
    G.c = [B.c[0] + (B.R + G.R) * Math.cos(b2), B.c[1] + (B.R + G.R) * Math.sin(b2), -0.02];
    // teeth mesh when the profile fractions facing each other add up to top + root
    function frac(d, ang, th0) { return (((ang - th0) / d.per) % 1 + 1) % 1; }
    A.th0 = 0;
    B.th0 = b1 + Math.PI - (((0.3 - frac(A, b1, A.th0)) % 1 + 1) % 1) * B.per;
    G.th0 = b2 + Math.PI - (((0.3 - frac(B, b2, B.th0)) % 1 + 1) % 1) * G.per;
    var turn = 0, fees = 1893.28, hedge = -0.412, lo = 3159, hi = 3251, txtT = 0, feeT = -9;
    function ang(d) { return d === A ? A.th0 + turn : d === B ? B.th0 - turn * A.R / B.R : G.th0 + turn * A.R / G.R; }
    var parts = defs.map(function (d) {
      var p = mk(d.ramp, d.name + '·', function (g) { g.gear(d.R, d.N, TH, Math.max(0.06, d.R * 0.16), d.holes); },
        function (o) { o.m = rotZ(ang(d)); o.t = d.c; }, d.bias, 'crisp');
      d.part = p;
      return p;
    });
    function texts(t) {
      mkText(A.part, 'RANGE ' + C.fmt(lo, 0) + '-' + C.fmt(hi, 0) + ' ', t);
      mkText(B.part, 'HEDGE ' + sgn(hedge, 3) + ' ', t);
      mkText(G.part, 'FEES +$' + C.fmt(fees, 2) + ' ', t);
    }
    texts(-9);
    var cx = (Math.min(A.c[0] - A.R, G.c[0] - G.R) + Math.max(G.c[0] + G.R, B.c[0] + B.R)) / 2;
    var cy = (Math.min(B.c[1] - B.R, A.c[1] - A.R) + Math.max(A.c[1] + A.R, G.c[1] + G.R)) / 2;
    return {
      parts: parts, c: [cx, cy, 0], half: 1.22, yaw: -0.36, pitch: 0.3, at: [0.5, 0.56], fit: 1.42, phone: [0.5, 0.6, 1.2],
      aria: 'Three meshed gears: the range engine drives the hedge and the fees',
      step: function (k) {
        var t = k.t;
        turn += k.dt * (0.32 + 0.12 * Math.sin(t * 0.4));
        if (t - txtT > 0.45) {
          txtT = t;
          if (Math.random() < 0.5) { fees += 3 + Math.random() * 40; feeT = t; }
          hedge = clamp(hedge + (Math.random() - 0.5) * 0.01, -0.46, -0.38);
          if (Math.random() < 0.06) { var mid = (lo + hi) / 2 + (Math.random() - 0.5) * 50; lo = Math.round(mid - 46); hi = Math.round(mid + 46); }
          texts(t);
        }
      },
      hud: function (k, ctx, proj, D) {
        label(ctx, 'FEES ACCRUED', k.W - k.edge, 26 * D, { align: 'right', color: ink(0.5), size: 9, dpr: D });
        label(ctx, '+$' + C.fmt(fees, 2), k.W - k.edge, 46 * D, { align: 'right', color: k.t - feeT < 0.3 ? '#ff8c9c' : '#fff', size: 17, dpr: D });
        label(ctx, 'SIMULATED', k.W - k.edge, 64 * D, { align: 'right', color: ink(0.5), size: 9, dpr: D });
      }
    };
  }

  var MODELS = { scales: Scales, vault: Vault, gears: Gears };

  // live text on a part: changed characters flash
  function mkText(part, str, t) {
    if (part.crisp && str.length !== part.L) { part.L = str.length; part.text = K.encode(str, part.L); part.fl = new Float32Array(part.L).fill(-9); return; }
    var codes = K.encode(str, part.L);
    for (var i = 0; i < part.L; i++) if (codes[i] !== part.text[i]) { part.text[i] = codes[i]; part.fl[i] = t; }
  }

  /* =========================================================
     Renderer
     ========================================================= */
  function GlyphObjects(canvas, host, initial) {
    var name = MODELS[initial] ? initial : 'scales', model = null;
    var narrow = false, colW = 0, rowH = 0, cols = 0, rows = 0, step = 0.02, adv = 0.02, lh = 0.04, S = 1, cx = 0, cy = 0, DIST = 4.2;
    var zb, cs, cc, cr, cl, cf, cb, cp, cq, R0, R1, R2, Mv = I3(), yaw = 0, pitch = 0;
    var L = [-0.46, 0.58, 0.67]; (function () { var l = Math.hypot(L[0], L[1], L[2]); L = [L[0] / l, L[1] / l, L[2] / l]; })();

    // coarse > 1 samples a part more sparsely (for copies that sit far away)
    function mk(ramp, text, build, xf, bias, key, coarse) {
      var g = Geo(step * (coarse || 1), adv, lh); build(g);
      var d = g.done(), crisp = key === 'crisp', len = crisp ? text.length : Math.max(8, text.length + 12);
      var ti = new Uint16Array(d.n);
      for (var i = 0; i < d.n; i++) ti[i] = d.ti[i] < 0 ? 65535 : ((d.ti[i] % len) + len) % len;
      var fl = new Float32Array(len); fl.fill(-9);
      // runs: neighbouring points with one normal, so a face that looks away is skipped whole
      var runs = [0], Q = d.P;
      for (i = 1; i < d.n; i++) { var o = i * 6; if (Q[o + 3] !== Q[o - 3] || Q[o + 4] !== Q[o - 2] || Q[o + 5] !== Q[o - 1]) runs.push(i); }
      runs.push(d.n);
      return { P: d.P, n: d.n, runs: new Int32Array(runs), ti: ti, L: len, text: K.encode(text, len), fl: fl, ramp: ramp, xf: xf, bias: bias || 0, key: key, crisp: crisp, ac: 0, ar: 0 };
    }
    function load() { model = MODELS[name](mk); canvas.setAttribute('aria-label', model.aria); }
    function proj(x, y, z) {
      var c = model.c, X = x - c[0], Y = y - c[1], Z = z - c[2];
      var vx = Mv[0] * X + Mv[1] * Y + Mv[2] * Z, vy = Mv[3] * X + Mv[4] * Y + Mv[5] * Z, vz = Mv[6] * X + Mv[7] * Y + Mv[8] * Z;
      var f = DIST / (DIST - vz);
      return [cx + vx * S * f, cy - vy * S * f];
    }
    // is this point of the model in front of everything else on screen?
    function seen(x, y, z) {
      var c = model.c, q = proj(x, y, z), col = (q[0] / colW) | 0, row = (q[1] / rowH) | 0;
      if (col < 0 || row < 0 || col >= cols || row >= rows) return false;
      return zb[row * cols + col] < Mv[6] * (x - c[0]) + Mv[7] * (y - c[1]) + Mv[8] * (z - c[2]) + 0.09;
    }
    function hash(i, s) { var x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); }

    var XF = { m: null, t: null }, rasterT = -1, rasterM = null;

    // points -> cells: each cell keeps the nearest point with its light, colour ramp and character
    function raster(t, sc) {
      var ZB = zb, CS = cs, CC = cc, CR = cr, CL = cl, CF = cf, CB = cb, CP = cp, CQ = cq;
      var CW = colW, RH = rowH, NC = cols, NR = rows, X0 = cx, Y0 = cy, DS = DIST;
      Mv = mul(rotX(pitch), rotY(yaw));
      ZB.fill(-1e9);
      var c = model.c, Lx = model.lightRight ? -L[0] : L[0], Ly = L[1], Lz = L[2];
      for (var j = 0; j < model.parts.length; j++) {
        var pt = model.parts[j];
        if (pt.xf) pt.xf(XF); else { XF.m = I3(); XF.t = [0, 0, 0]; }
        var M = mul(Mv, XF.m), T = mulv(Mv, [XF.t[0] - c[0], XF.t[1] - c[1], XF.t[2] - c[2]]);
        var m0 = M[0], m1 = M[1], m2 = M[2], m3 = M[3], m4 = M[4], m5 = M[5], m6 = M[6], m7 = M[7], m8 = M[8], t0 = T[0], t1 = T[1], t2 = T[2];
        var P = pt.P, ti = pt.ti, txt = pt.text, fl = pt.fl, ramp = pt.ramp, bias = pt.bias, runs = pt.runs, plain = pt.dots ? 2 : 1, id = j + 1;
        if (pt.crisp) { var fc = DS / (DS - t2); pt.ac = Math.round((X0 + t0 * sc * fc) / CW); pt.ar = Math.round((Y0 - t1 * sc * fc) / RH); }
        for (var r = 0, rn = runs.length - 1; r < rn; r++) {
          var i = runs[r], end = runs[r + 1], o = i * 6, nx = P[o + 3], ny = P[o + 4], nz = P[o + 5];
          var NZ = m6 * nx + m7 * ny + m8 * nz;
          if (NZ < -0.3) continue;
          var lam = (m0 * nx + m1 * ny + m2 * nz) * Lx + (m3 * nx + m4 * ny + m5 * nz) * Ly + NZ * Lz;
          for (; i < end; i++) {
            o = i * 6;
            var x = P[o], y = P[o + 1], z = P[o + 2];
            var Z = m6 * x + m7 * y + m8 * z + t2;
            var f = DS / (DS - Z);
            var sx = X0 + (m0 * x + m1 * y + m2 * z + t0) * sc * f, sy = Y0 - (m3 * x + m4 * y + m5 * z + t1) * sc * f;
            if (sx < 0 || sy < 0) continue;
            var col = (sx / CW) | 0, row = (sy / RH) | 0;
            if (col >= NC || row >= NR) continue;
            var idx = row * NC + col;
            if (Z <= ZB[idx]) continue;
            ZB[idx] = Z;
            CL[idx] = lam;
            CR[idx] = ramp; CB[idx] = bias + Z * 0.07; CP[idx] = id;
            var q = ti[i];
            if (q === 65535) { CS[idx] = plain; CC[idx] = 0; CF[idx] = 0; CQ[idx] = -1; }
            else { CS[idx] = 0; CC[idx] = txt[q]; CF[idx] = t - fl[q] < 0.22 ? 1 : 0; CQ[idx] = q; }
          }
        }
      }
      // a crisp part writes its text straight across the screen, so no letter is lost to perspective
      for (var ci = 0, cn = cols * rows; ci < cn; ci++) {
        var pc = zb[ci] > -1e8 && !cs[ci] ? model.parts[cp[ci] - 1] : null;
        if (!pc || !pc.crisp) continue;
        var qi = (ci % cols) - pc.ac + (((ci / cols) | 0) - pc.ar) * 13; qi = ((qi % pc.L) + pc.L) % pc.L;
        cq[ci] = qi; cc[ci] = pc.text[qi];
      }
      // text shows only in legible runs (4+ consecutive characters of one string); stray letters become fill
      for (var rw = 0; rw < rows; rw++) {
        var base = rw * cols, runStart = -1;
        for (var cl2 = 0; cl2 <= cols; cl2++) {
          var cell = base + cl2, linked = false;
          if (cl2 < cols && zb[cell] > -1e8 && !cs[cell] && cl2 > 0 && runStart >= 0) {
            var pv = cell - 1; linked = cp[pv] === cp[cell] && (Math.abs(cq[cell] - cq[pv]) === 1 || model.parts[cp[cell] - 1].crisp);
          }
          if (!linked) {
            if (runStart >= 0 && cl2 - runStart < 4) for (var z2 = base + runStart; z2 < cell; z2++) cs[z2] = 1;
            runStart = cl2 < cols && zb[cell] > -1e8 && !cs[cell] ? cl2 : -1;
          }
        }
      }
    }

    var k = K.Engine(canvas, {
      eventTarget: host || canvas,
      batch: true,
      intro: { from: 'below', dur: 0.95, spread: 0.55 },
      build: function (k) {
        narrow = k.cssW < 520;
        var A = k.font(narrow ? 7.4 : 8.6);
        colW = A.adv * 1.1; rowH = A.ch * 0.8;
        cols = Math.ceil(k.W / colW); rows = Math.ceil(k.H / rowH);
        var n = cols * rows;
        zb = new Float32Array(n); cs = new Uint8Array(n); cc = new Uint8Array(n); cr = new Uint8Array(n); cl = new Float32Array(n); cf = new Uint8Array(n); cb = new Float32Array(n); cp = new Uint8Array(n); cq = new Int32Array(n);
        R0 = new Float32Array(n); R1 = new Float32Array(n); R2 = new Float32Array(n);
        for (var i = 0; i < n; i++) { R0[i] = hash(i, 1); R1[i] = hash(i, 2); R2[i] = hash(i, 3); }
        cx = k.W * (narrow ? 0.46 : 0.52); cy = k.H * (narrow ? 0.56 : 0.43);
        // world scale from the larger model extent so switching keeps the same footprint
        S = Math.min(k.W * (narrow ? 0.3 : 0.3), k.H * (narrow ? 0.32 : 0.33));
        if (narrow && name === 'scales') { cx = k.W * 0.49; cy = k.H * 0.55; S *= 1.16; }
        // models from js/glyph-objects-more.js bring their own framing: [x, y, share of width, share of height]
        var fr = MODELS[name].frame;
        if (fr) { fr = narrow ? fr.phone : fr.at; cx = k.W * fr[0]; cy = k.H * fr[1]; S = Math.min(k.W * fr[2], k.H * fr[3]); }
        step = 0.5 * Math.min(colW, rowH) / S; adv = colW / S; lh = rowH / S;
        load();
        rasterT = -1;
        if (!narrow && model.at) { cx = k.W * model.at[0]; cy = k.H * model.at[1]; }
        else if (model.phone) { cx = k.W * model.phone[0]; cy = k.H * model.phone[1]; S *= model.phone[2]; }
        if (!narrow && model.fit) S *= model.fit;
      },
      step: function (k) {
        if (model.spin) k.userYaw = clamp(k.userYaw, -model.spin, model.spin);
        model.step(k);
        yaw = model.yaw + Math.sin(k.t * 0.21) * 0.1 * k.motion + k.parX * 0.5 * k.motion + k.userYaw + (model.nudge ? model.nudge() : 0);
        pitch = model.pitch + k.parY * 0.18 * k.motion;
      },
      draw: function (k) {
        if (k.reduced || !k.dt) { yaw = model.yaw + k.userYaw; pitch = model.pitch; }
        var ctx = k.ctx, D = k.dpr, t = k.t, sc = S * (1.3 / model.half);
        // the object itself turns slowly: on 120 Hz screens its cells are worked out every other frame,
        // while the intro, hover and bursts still move on every one
        if (k.reduced || !k.dt || k.mouse.down || rasterM !== model || t - rasterT > 0.0105) { raster(t, sc); rasterT = t; rasterM = model; }
        var DZ = 0.26 / model.half;
        // neighbour counts as 'same surface' if filled and not far behind this cell
        function occ(i2, z0, ok) { return ok && zb[i2] > -1e8 && zb[i2] > z0 - DZ ? 1 : 0; }
        for (var idx2 = 0, n = cols * rows; idx2 < n; idx2++) {
          if (zb[idx2] < -1e8) continue;
          var rr = (idx2 / cols) | 0, cc2 = idx2 - rr * cols;
          var z0 = zb[idx2], hasL = cc2 > 0, hasR = cc2 < cols - 1, hasU = rr > 0, hasD = rr < rows - 1;
          var oL = occ(idx2 - 1, z0, hasL), oR = occ(idx2 + 1, z0, hasR), oU = occ(idx2 - cols, z0, hasU), oD = occ(idx2 + cols, z0, hasD);
          var edgeCell = !(oL && oR && oU && oD), eg = 0, mirror = false;
          if (edgeCell) {
            var oUL = occ(idx2 - cols - 1, z0, hasU && hasL), oUR = occ(idx2 - cols + 1, z0, hasU && hasR);
            var oDL = occ(idx2 + cols - 1, z0, hasD && hasL), oDR = occ(idx2 + cols + 1, z0, hasD && hasR);
            var gx = 2 * (oR - oL) + (oUR - oUL) + (oDR - oDL), gy = 2 * (oD - oU) + (oDL - oUL) + (oDR - oUR);
            var lx = -gy, ly = gx * (rowH / colW), ax = Math.abs(lx), ay = Math.abs(ly);
            if (ax + ay < 0.5) edgeCell = false;          // isolated speck: leave it as fill
            else if (ax > 2.2 * ay) eg = E_H;
            else if (ay > 2.2 * ax) eg = E_V;
            else { eg = E_D; mirror = lx * ly > 0; }
          }
          var e = k.place((cc2 + 0.5) * colW, (rr + 0.5) * rowH, 1, cc2 / cols * 0.5 + (1 - rr / rows) * 0.12, R0[idx2], R1[idx2], R2[idx2]);
          if (e.skip || e.a < 0.02) continue;
          var code = cc[idx2], lam = cl[idx2], lit = Math.max(0, lam);
          if (e.scr) code = k.scrambled(idx2, 3);
          else if (edgeCell) code = eg;
          else if (cs[idx2] === 2) code = DOT;             // a quiet surface: floors, frames
          else if (cs[idx2]) code = SHADE[Math.min(SHADE.length - 1, Math.round((0.06 + 0.94 * lit) * (SHADE.length - 1)))];
          else if (code === 0) code = DOT;   // '·' keeps holes in the text from reading as gaps
          var v = (cs[idx2] ? 0.14 : 0.3) + 0.78 * lit + 0.05 * Math.max(0, -lam) + cb[idx2];
          if (lam > 0.93) v += (lam - 0.93) * 3;             // highlight
          v = Math.min(0.99, v) + e.v;
          if (edgeCell && !e.scr) v = Math.max(v, 0.5 + 0.32 * lit + cb[idx2]) + 0.12;
          if (cf[idx2]) v = 1.1;
          k.glyph(code, cr[idx2], v, e.x, e.y, 1, e.a, mirror && !e.scr);
        }
        k.flush();
        ctx.globalAlpha = 1;
        // project with the same scale as the cells
        HUD = k.reduced || k.introT0 < 0 ? 1 : clamp((k.t - k.introT0 - 1.25) / 0.6, 0, 1);
        if (HUD > 0) {
          var S0 = S; S = sc;
          ctx.globalAlpha = HUD;
          model.hud(k, ctx, proj, D, seen);
          S = S0;
        }
        HUD = 1; ctx.globalAlpha = 1;
      }
    });
    // reduced motion draws single frames: step the model by hand when the page changes its state
    if (k.reduced) document.addEventListener('cherry:state', function () { if (model) { model.step(k); k.redraw(); } });
    return {
      set: function (n) {
        if (!MODELS[n] || n === name) return;
        name = n;
        if (model) { load(); k.userYaw = 0; k.yawV = 0; k.introT0 = -1; if (k.reduced) k.redraw(); }
      },
      get name() { return name; }
    };
  }

  C.GlyphObjects = GlyphObjects;
  GlyphObjects.models = MODELS;
  GlyphObjects.kit = { I3: I3, rotX: rotX, rotY: rotY, rotZ: rotZ, mul: mul, mulv: mulv, about: about, label: label, ink: ink, ease: ease, sgn: sgn, clamp: clamp, mkText: mkText };
})();
