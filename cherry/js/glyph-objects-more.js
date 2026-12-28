/*
 * More models for js/glyph-objects.js, one per page hero:
 *
 *   chain  - (track record) every vault event lands as a block. The newest is the nearest and
 *            cherry; older ones recede along the chain. Fed by the event panel in the same hero.
 *   month  - (research note) September as a calendar of towers: one per day, as tall as that
 *            day's realized volatility. The same series as Figure 1 of the note.
 *   boxes  - (positions) one deposit box per strategy. Locked until a wallet is connected; then
 *            they slide open, except the one whose flows are paused while its hedge is open.
 *
 * A model returns { parts, c, half, yaw, pitch, step(k), hud(k, ctx, proj, D, seen) }.
 * frame = { at, phone } places it on the canvas: [x, y, share of width, share of height].
 * Values are SIMULATED.
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C && C.GlyphKit, G = C && C.GlyphObjects;
  if (!K || !G) return;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var T = G.kit, label = T.label, ink = T.ink, ease = T.ease, clamp = T.clamp, SOFT = '#ff8c9c';

  /* =========================================================
     Chain
     ========================================================= */
  function Chain(mk) {
    var N = 7, SP = 1.62, E = 0.47, blocks = [], geo = [], shift = 1, seenId = -1, landT = -9, idle = 0, jolt = 0;
    function build(g) {
      var R = 0.07, P = 0.035, i;
      g.mode(1);
      g.face([-E, E, E], [2 * E, 0, 0], [0, -2 * E, 0], [0, 0, 1]);
      g.face([-E, E, -E], [0, 0, 2 * E], [0, -2 * E, 0], [-1, 0, 0]);
      g.mode(0);
      g.face([-E, E, -E], [2 * E, 0, 0], [0, 0, 2 * E], [0, 1, 0]);
      // a raised rim around the front and the side, like a crate
      g.box(-E, E, E - R, E + P, E, E + P); g.box(-E, E, -E - P, -E + R, E, E + P);
      g.box(-E - P, -E + R, -E, E, E, E + P); g.box(E - R, E, -E, E, E, E + P);
      g.box(-E - P, -E, E - R, E + P, -E, E); g.box(-E - P, -E, -E - P, -E + R, -E, E); g.box(-E - P, -E, -E, E, -E, -E + R);
      // the coupling to the block before it
      for (i = -1; i <= 1; i += 2) g.tube([E, 0, i * 0.17], [SP - E, 0, i * 0.17], 0.055);
    }
    // three densities of the same block: near, middle, far
    for (var l = 0; l < 3; l++) geo.push(mk(K.NEUTRAL, 'BLOCK·', build, null, 0, 'crisp', [1, 1.35, 1.9][l]));
    function text(b, e) { b.name = e.cells[0]; b.type = e.type; b.part.text = K.encode(e.cells[0] + '·' + e.type + '·'); b.part.L = b.part.text.length; b.part.fl = new Float32Array(b.part.L).fill(-9); }
    var log = C.vaultLog;
    for (var i = 0; i < N; i++) (function (i) {
      var b = { slot: i, y: 0, roll: 0, part: null };
      b.part = { P: geo[0].P, n: geo[0].n, runs: geo[0].runs, ti: geo[0].ti, ramp: i ? K.NEUTRAL : K.CHERRY, bias: 0, crisp: true, ac: 0, ar: 0, xf: function (o) {
        o.m = b.roll ? T.rotZ(b.roll) : T.I3(); o.t = [(b.slot - 1 + b.shift) * SP, b.y, 0];
      } };
      b.shift = 1;
      text(b, log && log.rows[i] ? log.rows[i] : { cells: ['ETH 23,350,' + (412 - i)], type: 'FEES' });
      blocks.push(b);
    })(i);
    if (log) seenId = log.rows[0].id;

    function land(e, t) {
      var b = blocks.pop();
      blocks.unshift(b);
      blocks.forEach(function (q, n) { q.slot = n; q.part.ramp = n ? K.NEUTRAL : K.CHERRY; });
      text(b, e); shift = 0; landT = t;
    }
    return {
      parts: blocks.map(function (b) { return b.part; }), c: [0, 0, 0], half: 1.3, yaw: 0.52, pitch: 0.27, spin: 0.3, lightRight: true,
      aria: 'A chain of blocks. Each vault event lands as a new block at the near end and the older ones move back',
      step: function (k) {
        var t = k.t, dt = k.dt;
        log = C.vaultLog;
        if (log && log.rows[0].id !== seenId) { seenId = log.rows[0].id; land(log.rows[0], t); idle = 0; }
        idle += dt;
        if (idle > 5.4 && log) { idle = 0; log.push(); }          // the event panel is hidden on phones
        shift = Math.min(1, shift + dt / 0.75);
        var s = ease(shift), since = t - landT, fall = clamp((since - 0.28) / 0.42, 0, 1), after = since - 0.7;
        jolt = after > 0 ? Math.exp(-after * 7) * Math.sin(after * 26) * 0.05 : 0;
        blocks.forEach(function (b, n) {
          b.shift = n ? s : 1;
          b.y = n ? jolt * Math.exp(-n * 0.55) : (1 - fall * fall) * 2.1 + jolt;
          b.roll = n ? 0 : (1 - fall) * 0.16;
          var d = n - 1 + b.shift, q = geo[d < 2.4 ? 0 : d < 5 ? 1 : 2], hit = !n && after > 0 ? Math.exp(-after * 5) * 0.5 : 0;
          b.part.P = q.P; b.part.n = q.n; b.part.runs = q.runs; b.part.ti = q.ti;
          b.part.bias = (n ? -0.1 - 0.045 * d : 0.02) + hit;
        });
      },
      hud: function (k, ctx, proj, D) {
        var since = k.t - landT;
        blocks.forEach(function (b, n) {
          var d = b.slot - 1 + b.shift;
          if (d > 1.6) return;
          var q = proj((d) * SP - E, b.y - E - 0.1, E), a = clamp(1 - d * 0.26, 0, 1);
          if (!n && since < 0.62) return;
          var chars = n ? 99 : Math.floor((since - 0.62) * 44) + 1;
          label(ctx, b.name.slice(0, chars), q[0], q[1] + 13 * D, { color: ink(0.25 + 0.7 * a), size: n ? 9.5 : 11, dpr: D });
          if (d < 2.6) label(ctx, b.type.slice(0, Math.max(0, chars - 6)), q[0], q[1] + 28 * D, { color: n ? ink(0.2 + 0.4 * a) : SOFT, size: n ? 9 : 10, dpr: D });
        });
      }
    };
  }
  Chain.frame = { at: [0.185, 0.47, 0.19, 0.42], phone: [0.25, 0.44, 0.32, 0.4] };

  /* =========================================================
     Month
     ========================================================= */
  function Month(mk) {
    var DAYS = 30, FIRST = 1, SP = 0.4, W = 0.125, days = [], parts = [], t0 = -1, cur = 18, nextT = 0, hover = false;   // 1 Sep 2026 is a Tuesday
    var ser = C.noteSeries ? C.noteSeries() : null;
    for (var d = 0; d < DAYS; d++) {
      var v = 0.48;
      if (ser) { v = 0; for (var q = 0; q < 6; q++) v += ser[d * 6 + q].rv / 6; }
      var cell = d + FIRST;
      days.push({ n: d + 1, v: v, x: (cell % 7 - 3) * SP, z: (Math.floor(cell / 7) - 2) * SP * 1.12, g: still ? 1 : 0, lift: 0 });
    }
    var lo = Math.min.apply(null, days.map(function (e) { return e.v; })), hi = Math.max.apply(null, days.map(function (e) { return e.v; }));
    days.forEach(function (e) {
      e.h = 0.07 + 1.02 * (e.v - lo) / (hi - lo);
      e.hot = (e.v - lo) / (hi - lo) > 0.62;
      e.part = mk(e.hot ? K.CHERRY : K.NEUTRAL, '··', function (g) {
        g.face([-W, 0, W], [2 * W, 0, 0], [0, e.h, 0], [0, 0, 1]); g.face([-W, 0, -W], [2 * W, 0, 0], [0, e.h, 0], [0, 0, -1]);
        g.face([W, 0, -W], [0, 0, 2 * W], [0, e.h, 0], [1, 0, 0]); g.face([-W, 0, -W], [0, 0, 2 * W], [0, e.h, 0], [-1, 0, 0]);
        g.face([-W, e.h, -W], [2 * W, 0, 0], [0, 0, 2 * W], [0, 1, 0]);
      }, function (o) { o.m = [1, 0, 0, 0, Math.max(0.02, e.g), 0, 0, 0, 1]; o.t = [e.x, e.lift, e.z]; }, 0);
      parts.push(e.part);
    });
    // the slab they stand on; the weekdays are written along its front edge
    var X = 3.5 * SP, Z = 2.5 * SP * 1.12, floor = mk(K.NEUTRAL, '··', function (g) {
      g.face([-X, 0, -Z], [2 * X, 0, 0], [0, 0, 2 * Z], [0, 1, 0]);
      g.face([-X, 0, -Z], [0, 0, 2 * Z], [0, -0.09, 0], [-1, 0, 0]); g.face([X, 0, -Z], [0, 0, 2 * Z], [0, -0.09, 0], [1, 0, 0]);
      g.face([-X, 0, Z], [2 * X, 0, 0], [0, -0.09, 0], [0, 0, 1]);
    }, null, -0.5);
    floor.dots = true; parts.push(floor);
    return {
      parts: parts, c: [0, 0.22, 0], half: 1.3, yaw: -0.52, pitch: 0.56, spin: 0.7,
      aria: 'September as a calendar of towers: one per day, as tall as realized volatility that day. The third week stands out',
      step: function (k) {
        var t = k.t;
        if (t0 < 0) t0 = t;
        days.forEach(function (e, n) {
          e.g = k.reduced ? 1 : ease((t - t0 - 0.35 - n * 0.045) / 0.7);
          e.lift += ((n === cur ? 0.07 : 0) - e.lift) * Math.min(1, k.dt * 9);
          e.part.bias = (e.hot ? 0.12 : -0.08) + (n === cur ? 0.34 : 0);
        });
        if (!hover && t > nextT) { cur = (cur + 1) % DAYS; nextT = t + (days[cur].hot ? 1.1 : 0.55); }
      },
      hud: function (k, ctx, proj, D, seen) {
        var p = k.pointer(), best = -1, bd = 34 * D;
        days.forEach(function (e, n) {
          if (e.g < 0.98) return;
          var y = e.h + e.lift, q = proj(e.x, y, e.z);
          if (p) { var dd = Math.hypot(q[0] - p.x * D, q[1] - p.y * D); if (dd < bd) { bd = dd; best = n; } }
          if (!seen(e.x, y, e.z)) return;
          if (k.cssW < 520 && n !== cur && n % 7 !== 6) return;
          label(ctx, String(e.n), q[0], q[1] + 3.5 * D, { align: 'center', color: n === cur ? '#131416' : e.hot ? '#ffd1d8' : ink(0.86), plate: n === cur ? '#f2f0f1' : '#131416', size: n === cur ? 10.5 : 9, dpr: D });
        });
        hover = best >= 0; if (hover) cur = best;
        var c = days[cur], small = k.cssW < 520;
        ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].forEach(function (w, i) {
          var q = proj((i - 3) * SP, -0.09, Z + 0.16);
          label(ctx, small ? w.charAt(0) : w, q[0], q[1] + 4 * D, { align: 'center', color: i === (cur + FIRST) % 7 ? '#fff' : ink(0.45), size: 9, dpr: D });
        });
        label(ctx, 'REALIZED σ', k.W - k.edge, 26 * D, { align: 'right', color: ink(0.5), size: 9, dpr: D });
        label(ctx, (c.v * 100).toFixed(1) + '%', k.W - k.edge, 46 * D, { align: 'right', color: c.hot ? SOFT : '#fff', size: 17, dpr: D });
        label(ctx, String(c.n).padStart(2, '0') + ' SEP 2026', k.W - k.edge, 64 * D, { align: 'right', color: ink(0.62), size: 9, dpr: D });
      }
    };
  }
  Month.frame = { at: [0.53, 0.46, 0.27, 0.29], phone: [0.51, 0.49, 0.25, 0.34] };

  /* =========================================================
     Deposit boxes
     ========================================================= */
  function Boxes(mk) {
    var W = 0.95, H = 0.31, F = 0.5, P = 0.11, parts = [], on = false, onT = -9, tug = 0, tugT = 0, nextTug = 1.4;
    var rows = [
      { name: 'LIGHTER SIMPLE', value: 84216, y: 0.76, open: 0, delay: 0.5, paused: true },
      { name: 'AAVE SIMPLE', value: 124944, y: 0, open: 0.56, delay: 0.15 },
      { name: 'AAVE DNS', value: 153285, y: -0.76, open: 0.92, delay: 0.4 }
    ];
    // the cabinet: a shell, the frame around the openings, and darkness behind them
    var shell = mk(K.NEUTRAL, '··', function (g) {
      var X = 1.1, Y = 1.2, B = -0.62;
      g.face([-X, Y, B], [2 * X, 0, 0], [0, 0, F - B], [0, 1, 0]);
      g.face([-X, Y, B], [0, 0, F - B], [0, -2 * Y, 0], [-1, 0, 0]); g.face([X, Y, F], [0, 0, B - F], [0, -2 * Y, 0], [1, 0, 0]);
      g.box(-X, -W - 0.02, -Y, Y, F - 0.05, F); g.box(W + 0.02, X, -Y, Y, F - 0.05, F);
      [[1.075, Y], [0.32, 0.44], [-0.44, -0.32], [-Y, -1.075]].forEach(function (s) { g.box(-X, X, s[0], s[1], F - 0.05, F); });
    }, null, -0.34);
    shell.dots = true; parts.push(shell);
    rows.forEach(function (r, n) {
      r.d = 0;
      function xf(o) { o.m = T.I3(); o.t = [0, r.y, r.d]; }
      var front = mk(K.NEUTRAL, '··', function (g) { g.face([-W, H, F + P], [2 * W, 0, 0], [0, -2 * H, 0], [0, 0, 1]); }, xf, 0.1);
      front.dots = true; parts.push(front);
      // the drawer itself: rim, handle, lock, floor and sides
      parts.push(mk(K.NEUTRAL, '··', function (g) {
        g.face([-W, H, F], [2 * W, 0, 0], [0, 0, P], [0, 1, 0]);
        g.face([-W, H, F], [0, 0, P], [0, -2 * H, 0], [-1, 0, 0]); g.face([W, H, F], [0, 0, P], [0, -2 * H, 0], [1, 0, 0]);
        g.tube([-0.12, -0.06, F + P + 0.17], [0.42, -0.06, F + P + 0.17], 0.05);
        g.tube([-0.12, -0.06, F + P], [-0.12, -0.06, F + P + 0.17], 0.04); g.tube([0.42, -0.06, F + P], [0.42, -0.06, F + P + 0.17], 0.04);
        g.face([-W + 0.04, -H + 0.05, -0.5], [2 * W - 0.08, 0, 0], [0, 0, F + 0.5], [0, 1, 0]);
        g.face([-W, H - 0.1, F], [0, 0, -1], [0, 0.1 - 2 * H + 0.05, 0], [-1, 0, 0]); g.face([-W + 0.04, H - 0.1, -0.5], [0, 0, 1], [0, 0.1 - 2 * H + 0.05, 0], [1, 0, 0]);
        g.face([W - 0.04, H - 0.1, F], [0, 0, -1], [0, 0.1 - 2 * H + 0.05, 0], [-1, 0, 0]); g.face([W, H - 0.1, -0.5], [0, 0, 1], [0, 0.1 - 2 * H + 0.05, 0], [1, 0, 0]);
        g.face([-W + 0.04, H - 0.04, F], [2 * W - 0.08, 0, 0], [0, -2 * H + 0.08, 0], [0, 0, -1]);
      }, xf, 0.02));
      // what is inside: stacks of coins, as tall as the position is large
      parts.push(mk(K.CHERRY, '··', function (g) {
        for (var i = 0; i < 5; i++) for (var j = 0; j < 2; j++) {
          var h = r.value / 153285 * (0.3 + 0.17 * Math.sin(i * 2.3 + j * 1.7 + n)) + 0.08, x = -0.7 + i * 0.35, z = 0.33 - j * 0.33;
          for (var c = 0; c < Math.max(1, Math.round(h / 0.075)); c++) g.cyl(0.14 - (c % 2) * 0.012, c * 0.075, c * 0.075 + 0.062, { c: [x, -H + 0.05, z] });
        }
      }, xf, 0.22));
    });
    // the lock on each plate: turned a quarter when the wallet opens it
    rows.forEach(function (r) {
      r.turn = 0;
      parts.push(mk(K.CHERRY, '··', function (g) {
        g.cyl(0.1, 0, 0.05, { axis: 'z' }); g.box(-0.018, 0.018, -0.07, 0.07, 0.05, 0.075);
      }, function (o) { o.m = T.rotZ(r.turn); o.t = [0.7, r.y, r.d + F + P]; }, 0.3));
    });
    return {
      parts: parts, c: [0, 0, 0.1], half: 1.5, yaw: -0.5, pitch: 0.38, spin: 0.6,
      aria: 'Three deposit boxes, one per strategy. They open when a wallet is connected; the paused one stays shut',
      step: function (k) {
        var t = k.t, now = !!C.walletOn;
        if (now !== on) { on = now; onT = k.reduced ? t - 60 : t; }
        if (!on && t > nextTug) { tug = (tug + 1) % 3; tugT = t; nextTug = t + 2.4; }
        rows.forEach(function (r, n) {
          var e = on ? ease((t - onT - r.delay - 0.35) / 1.1) : 1 - ease((t - onT) / 0.7), u = t - tugT;
          var base = on ? r.open * e : r.open * e * (onT > 0 ? 1 : 0);
          r.turn = -Math.PI / 2 * (on && !r.paused ? ease((t - onT - r.delay) / 0.35) : 0);
          // a locked drawer gives a little and falls back
          var give = (!on && n === tug) || (on && r.paused && t - onT < 2.2) ? Math.max(0, Math.sin(clamp((on ? t - onT - 0.6 : u) / 0.36, 0, 1) * Math.PI)) * 0.075 : 0;
          r.d = base + give;
        });
      },
      hud: function (k, ctx, proj, D, seen) {
        var small = k.cssW < 520;
        rows.forEach(function (r) {
          var z = r.d + F + P, x = -W + 0.11, y1 = r.y + 0.1, y2 = r.y - 0.17, q;
          if (seen(x + 0.1, y1, z)) { q = proj(x, y1, z); label(ctx, r.name, q[0], q[1] + 3 * D, { color: '#fff', plate: '#131416', size: small ? 8.5 : 11.5, dpr: D }); }
          if (!small && seen(x + 0.1, y2, z)) { q = proj(x, y2, z); label(ctx, !on ? 'LOCKED' : r.paused ? 'PAUSED' : '$' + C.fmt(r.value * ease((k.t - onT - r.delay) / 1.3), 0), q[0], q[1] + 3 * D, { color: !on ? ink(0.5) : r.paused ? SOFT : ink(0.86), plate: '#131416', size: 10.5, dpr: D }); }
        });
        var tot = rows.reduce(function (a, r) { return a + r.value; }, 0), e = ease((k.t - onT - 0.3) / 1.2);
        label(ctx, on ? 'TOTAL VALUE' : 'WALLET', k.W - k.edge, 26 * D, { align: 'right', color: ink(0.5), size: 9, dpr: D });
        label(ctx, on ? '$' + C.fmt(tot * e, 0) : 'NOT CONNECTED', k.W - k.edge, 46 * D, { align: 'right', color: '#fff', size: 17, dpr: D });
        if (on) label(ctx, 'SAMPLE WALLET', k.W - k.edge, 64 * D, { align: 'right', color: SOFT, size: 9, dpr: D });
      }
    };
  }
  Boxes.frame = { at: [0.55, 0.45, 0.275, 0.275], phone: [0.47, 0.56, 0.29, 0.3] };

  G.models.chain = Chain; G.models.month = Month; G.models.boxes = Boxes;
})();
