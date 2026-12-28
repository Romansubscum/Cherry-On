/*
 * GlyphFlowMap: who can move what (security page).
 *
 * One map, four calls. The visitor's key deposits and withdraws, the operator's key moves
 * the position inside limits, and an operator trying to send funds elsewhere bounces off
 * the contract boundary. Money and shares travel as digits between the nodes. The four
 * buttons beside the map pick a call; left alone, it plays them in turn.
 *
 * An illustration of the permission model, not a live view of a contract.
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C && C.GlyphKit;
  if (!K) return;
  var MONO = K.MONO, TAU = Math.PI * 2, DOT = K.encode('·')[0], HASH = K.encode('#')[0];
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function lerp(a, b, k) { return a + (b - a) * k; }

  var CALLS = [
    { dur: 7, sig: 'deposit(250,000 USDC)', ok: 'SIGNED BY YOU' },
    { dur: 6.4, sig: 'recentre(3,159, 3,251)', ok: 'SIGNED BY OPERATOR · WITHIN LIMITS' },
    { dur: 7, sig: 'redeem(240,107 shares)', ok: 'SIGNED BY YOU' },
    { dur: 7, sig: 'transfer(other address)', ok: 'REVERTED · NO SUCH PERMISSION', bad: true }
  ];

  function FlowMap(root) {
    var canvas = root.querySelector('[data-flowmap-canvas]'), btns = Array.prototype.slice.call(root.querySelectorAll('[data-call]'));
    if (!canvas) return null;
    var cur = 0, t0 = -1, held = false, R = null, P = {}, L = {}, box = {}, narrow = false, rv = 60, bw = 104, bh = 36;
    var level = 0.5, cw = 6, rh = 9, bar = 0.5, spark = null;

    function link(a, b, bend, off) {
      var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / l, ny = dx / l;
      return { a: [a[0] + nx * off, a[1] + ny * off], b: [b[0] + nx * off, b[1] + ny * off], c: [(a[0] + b[0]) / 2 + nx * (bend * l + off), (a[1] + b[1]) / 2 + ny * (bend * l + off)], nx: nx, ny: ny, len: l };
    }
    function at(l, u) { var v = 1 - u; return [v * v * l.a[0] + 2 * v * u * l.c[0] + u * u * l.b[0], v * v * l.a[1] + 2 * v * u * l.c[1] + u * u * l.b[1]]; }

    var k = K.Engine(canvas, {
      eventTarget: canvas, drag: false,
      intro: { from: 'below', dur: 0.9, spread: 0.5 }, margin: '0px 0px -12% 0px',
      hover: { r: 78, push: 24 }, burst: 0.6,
      build: function (k) {
        var D = k.dpr, W = k.W, H = k.H, A = k.font(k.cssW < 560 ? 8.4 : 10.6), r = C.rng(17);
        narrow = k.cssW < 560;
        cw = A.adv * 1.1; rh = A.ch * 0.82; bw = (narrow ? 112 : 146) * D; bh = (narrow ? 42 : 50) * D;
        if (narrow) {
          P = { you: [W * 0.5, H * 0.07], vault: [W * 0.5, H * 0.38], pool: [W * 0.25, H * 0.68], hedge: [W * 0.75, H * 0.68], op: [W * 0.25, H * 0.935], other: [W * 0.75, H * 0.935] };
          box = { x0: 8 * D, x1: W - 8 * D, y0: H * 0.16, y1: H * 0.815 };
          rv = Math.min(W * 0.2, H * 0.13);
        } else {
          P = { you: [W * 0.022 + bw / 2, H * 0.455], vault: [W * 0.475, H * 0.455], pool: [W * 0.955 - bw / 2, H * 0.255], hedge: [W * 0.955 - bw / 2, H * 0.655], op: [W * 0.33, H * 0.925], other: [W * 0.7, H * 0.925] };
          box = { x0: W * 0.245, x1: W * 0.978, y0: H * 0.105, y1: H * 0.815 };
          rv = Math.min(W * 0.135, H * 0.205);
        }
        L = {
          pay: link(P.you, P.vault, 0, -9 * D), share: link(P.vault, P.you, 0, -9 * D),
          pool: link(P.vault, P.pool, narrow ? 0.08 : -0.1, 0), hedge: link(P.vault, P.hedge, narrow ? -0.08 : 0.1, 0),
          op: link(P.op, P.vault, narrow ? -0.12 : -0.06, 0), out: link(P.vault, P.other, narrow ? -0.2 : -0.06, 0)
        };
        R = new Float32Array(1200); for (var i = 0; i < R.length; i++) R[i] = r();
      },
      step: function (k) {
        if (t0 < 0) t0 = k.t + 0.7;
        if (k.t - t0 > CALLS[cur].dur && !k.reduced) { if (held) t0 = k.t; else pick((cur + 1) % CALLS.length, false); }
      },
      draw: function (k) {
        var D = k.dpr, x = k.ctx, t = k.t, s = k.reduced ? CALLS[cur].dur * 0.42 : Math.max(0, t - t0), call = CALLS[cur], on = k.reduced ? 1 : clamp((t - k.introT0 - 0.1) / 0.7, 0, 1);
        var i, j, fx, hit = cur === 3 ? ss(1.9, 2.1, s) * (1 - ss(4.4, 5.6, s)) : 0;

        // what the calls do to the balances
        var want = cur === 0 ? lerp(0.42, 0.66, ss(1.2, 3.2, s)) : cur === 1 ? 0.66 : cur === 2 ? lerp(0.66, 0.42, ss(3, 5.2, s)) : 0.66 - 0.07 * ss(1.2, 2, s) * (1 - ss(2.6, 4, s));
        level += (want - level) * (k.reduced ? 1 : Math.min(1, k.dt * 5));
        bar += ((cur === 1 ? lerp(0.38, 0.62, ss(3.2, 4.4, s)) : 0.62) - bar) * (k.reduced ? 1 : Math.min(1, k.dt * 6));

        /* contract boundary */
        x.globalAlpha = on;
        x.fillStyle = 'rgba(255,255,255,.014)'; x.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
        x.strokeStyle = 'rgba(242,240,241,.3)'; x.lineWidth = Math.max(1, Math.round(D)); x.setLineDash([3 * D, 5 * D]);
        x.strokeRect(Math.round(box.x0) + 0.5, Math.round(box.y0) + 0.5, Math.round(box.x1 - box.x0), Math.round(box.y1 - box.y0));
        x.setLineDash([]);
        text(k, 'CONTRACT BOUNDARY', box.x1 - 10 * D, box.y1 - 11 * D, 'right', narrow ? 9 : 10, 'rgba(166,166,174,.85)');

        /* idle links */
        ['pay', 'share', 'pool', 'hedge', 'op'].forEach(function (n, q) { dots(L[n], n === 'op' ? 0.62 : 0.74, q); });
        // the way out that does not exist: dotted up to the boundary, then nothing
        var ub = cross(L.out);
        dots(L.out, 0.56, 6, ub);

        /* moving money, shares and signatures */
        if (cur === 0) {
          stream(L.pay, s, 0.5, 2.9, 46, K.CHERRY); stream(L.share, s, 2.3, 2.2, 26, K.NEUTRAL, HASH);
          stream(L.pool, s, 3.5, 2.3, 36, K.CHERRY); stream(L.hedge, s, 3.8, 2.2, 22, K.NEUTRAL);
        } else if (cur === 1) {
          stream(L.op, s, 0.2, 1.5, 12, K.NEUTRAL); stream(L.pool, s, 1.5, 1.9, 30, K.CHERRY, 0, true);
          stream(L.hedge, s, 2.1, 1.7, 16, K.NEUTRAL); stream(L.pool, s, 3.1, 2.1, 36, K.CHERRY);
        } else if (cur === 2) {
          stream(L.share, s, 0.3, 2, 26, K.NEUTRAL, HASH, true); stream(L.pool, s, 1.7, 2, 36, K.CHERRY, 0, true);
          stream(L.hedge, s, 1.9, 1.9, 22, K.NEUTRAL, 0, true); stream(L.pay, s, 3.1, 2.6, 46, K.CHERRY, 0, true);
        } else {
          stream(L.op, s, 0.2, 1.5, 12, K.NEUTRAL);
          bounce(L.out, s, 1.3, ub);
        }

        // the wall answers where it was hit
        if (hit > 0.01) {
          var h = at(L.out, ub), gr = x.createLinearGradient(h[0] - 90 * D, 0, h[0] + 90 * D, 0);
          gr.addColorStop(0, 'rgba(255,90,112,0)'); gr.addColorStop(0.5, 'rgba(255,140,156,' + hit + ')'); gr.addColorStop(1, 'rgba(255,90,112,0)');
          x.fillStyle = gr; x.fillRect(h[0] - 90 * D, Math.round(box.y1) - D, 180 * D, 2.5 * D);
        }

        /* vault: a tank of digits */
        var V = P.vault, nr = Math.ceil(rv / rh), nc = Math.ceil(rv / cw), yl = V[1] + rv - 2 * rv * level;
        for (j = -nr; j <= nr; j++) for (i = -nc; i <= nc; i++) {
          var gx = i * cw, gy = j * rh, d2 = (gx * gx + gy * gy) / (rv * rv);
          if (d2 > 1) continue;
          var id = ((j + 40) * 53 + (i + 40)) % 1190, wave = Math.sin(i * 0.5 + t * 1.7) * 1.6 * D, inside = V[1] + gy > yl + wave;
          fx = k.place(V[0] + gx, V[1] + gy, 1, 0.45, R[id], R[id + 1], R[id + 2]);
          if (fx.skip) continue;
          var rim = d2 > 0.8 ? 0.2 : 0, top = inside && V[1] + gy - rh < yl + wave;
          // lit like a ball of glass from the upper left
          var ux = gx / rv, uy = gy / rv, lit = Math.max(0, -0.46 * ux - 0.58 * uy + 0.67 * Math.sqrt(Math.max(0, 1 - d2)));
          if (inside) k.glyph(fx.scr ? k.scrambled(id, 5) : 1 + ((R[id] * 97 + t * (0.4 + R[id + 1] * 2.2)) | 0) % 10, K.CHERRY, 0.2 + 0.62 * lit + (top ? 0.34 : 0) + fx.v, fx.x, fx.y, 1, fx.a);
          else k.glyph(DOT, K.NEUTRAL, 0.34 + 0.5 * lit + rim + fx.v, fx.x, fx.y, 1, fx.a);
        }
        x.globalAlpha = on; x.strokeStyle = 'rgba(242,240,241,.42)'; x.lineWidth = Math.max(1, Math.round(D));
        x.beginPath(); x.arc(V[0], V[1], rv + 5 * D, 0, TAU); x.stroke();
        if (narrow) text(k, 'VAULT CONTRACT', V[0] + 20 * D, V[1] - rv - 12 * D, 'left', 10.5, '#f2f0f1');
        else text(k, 'VAULT CONTRACT', V[0], V[1] - rv - 17 * D, 'center', 12, '#f2f0f1');

        /* nodes */
        var got = cur === 0 ? ss(3.8, 4.6, s) : cur === 2 ? 1 - ss(5, 5.8, s) : 1;
        node(P.you, 'YOUR WALLET', got > 0.5 ? '240,107 SHARES' : '250,000 USDC', (cur === 0 && s < 1) || (cur === 2 && s < 1) || Math.abs(got - 0.5) < 0.45);
        node(P.pool, 'UNISWAP', '', cur === 1 && s > 1.5 && s < 5.4, range);
        node(P.hedge, 'AAVE / LIGHTER', 'HEDGE', cur === 1 && s > 2.2 && s < 4.4);
        node(P.op, 'OPERATOR KEY', cur === 1 && s < 2 ? 'SIGNING' : cur === 3 && s < 2 ? 'SIGNING' : 'NO FUNDS HERE', (cur === 1 || cur === 3) && s < 1.8);
        node(P.other, 'OTHER ADDRESS', hit > 0.3 ? 'NOTHING ARRIVED' : 'UNREACHABLE', false, null, true);

        /* the call, typed like a transaction log */
        var shown = k.reduced ? 99 : Math.floor(s * 34), res = ss(cur === 3 ? 2 : 0.9, cur === 3 ? 2.3 : 1.2, s);
        var lx = narrow ? 10 * D : 16 * D, ly = narrow ? box.y0 + 17 * D : 26 * D;
        if (!narrow) {
          text(k, '> ' + call.sig.slice(0, shown), lx, ly, 'left', 12, '#f2f0f1');
          x.globalAlpha = on * res; text(k, call.ok, lx, ly + 18 * D, 'left', 10, call.bad ? '#ff8c9c' : 'rgba(166,166,174,.95)');
        } else {
          x.globalAlpha = on * res; text(k, call.ok, lx + 8 * D, ly + 4 * D, 'left', 9, call.bad ? '#ff8c9c' : 'rgba(166,166,174,.95)');
        }
        x.globalAlpha = 1;

        /* helpers that need this frame's values */
        function within(p) { var a = p[0] - P.vault[0], b = p[1] - P.vault[1]; return Math.sqrt(a * a + b * b) / rv; }
        function dots(l, v, salt, umax) {
          var n = Math.floor(l.len / (cw * 1.7));
          for (var q = 1; q < n; q++) {
            var u = q / n; if (umax && u > umax) break;
            var p = at(l, u), id = (salt * 97 + q * 3) % 1190;
            if (within(p) < 1.08) continue;
            fx = k.place(p[0], p[1], 1, 0.6, R[id], R[id + 1], R[id + 2]);
            if (!fx.skip) k.glyph(DOT, K.NEUTRAL, v + fx.v, fx.x, fx.y, 1, fx.a);
          }
        }
        function stream(l, s, from, span, n, ramp, glyph, back) {
          if (s < from || s > from + span) return;
          var q = (s - from) / span;
          for (var i = 0; i < n; i++) {
            var u = (q - i / n * 0.55) / 0.45; if (u <= 0 || u >= 1) continue;
            u = u * u * (3 - 2 * u); var p = at(l, back ? 1 - u : u), id = (i * 31 + n * 7) % 1190, w = (R[id] - 0.5) * 24 * D * Math.sin(Math.PI * u);
            fx = k.place(p[0] + l.nx * w, p[1] + l.ny * w, Math.min(1, u * 7, (1 - u) * 7) * ss(0.7, 1.02, within(p)), 0, R[id], R[id + 1], R[id + 2]);
            k.glyph(fx.scr ? k.scrambled(i, 9) : glyph || 1 + ((R[id + 1] * 83 + t * 8) | 0) % 10, ramp, 0.72 + R[id + 2] * 0.3 + fx.v, fx.x, fx.y, 1.06, fx.a);
          }
        }
        // funds pushed at an address the vault has no path to
        function bounce(l, s, from, ub) {
          for (var i = 0; i < 34; i++) {
            var id = (i * 37) % 1190, e = s - from - i * 0.045, fly = 0.75;
            if (e <= 0) continue;
            var p, a = 1, hot = K.CHERRY;
            if (e < fly) { p = at(l, ub * ss(0, fly, e)); a = ss(0.7, 1.02, within(p)); }
            else {
              var b = e - fly, h2 = at(l, ub), an = -Math.PI / 2 + (R[id] - 0.5) * 2.5, sp = (40 + 70 * R[id + 1]) * D;
              var fallBack = ss(0.7, 2.1, b), q0 = [h2[0] + Math.cos(an) * sp * (1 - Math.exp(-3 * b)), h2[1] - 4 * D + Math.sin(an) * sp * (1 - Math.exp(-3 * b))];
              p = [lerp(q0[0], V2(0), fallBack), lerp(q0[1], V2(1), fallBack)]; a = ss(0.6, 1.02, within(p));
            }
            if (a <= 0) continue;
            fx = k.place(p[0], p[1], a, 0, R[id], R[id + 1], R[id + 2]);
            k.glyph(1 + ((R[id + 1] * 83 + t * 10) | 0) % 10, hot, e > fly && e < fly + 0.12 ? 1.1 : 0.85 + fx.v, fx.x, fx.y, 1.06, fx.a);
          }
          function V2(n) { return P.vault[n]; }
        }
        function node(p, name, sub, active, extra, ghost) {
          var w = bw, h = extra ? bh * 1.75 : bh, a = on * (ghost ? 0.8 : 1), f1 = narrow ? 10 : 11.5, f2 = narrow ? 9 : 10;
          x.globalAlpha = a;
          x.fillStyle = '#131416'; x.fillRect(p[0] - w / 2, p[1] - h / 2, w, h);
          x.strokeStyle = active ? '#ff8c9c' : 'rgba(242,240,241,.3)'; x.lineWidth = Math.max(1, Math.round(D));
          if (ghost) x.setLineDash([3 * D, 4 * D]);
          x.strokeRect(Math.round(p[0] - w / 2) + 0.5, Math.round(p[1] - h / 2) + 0.5, Math.round(w), Math.round(h));
          x.setLineDash([]);
          if (extra) { text(k, name, p[0], p[1] - h / 2 + 19 * D, 'center', f1, '#f2f0f1'); extra(p, w, h); }
          else {
            text(k, name, p[0], p[1] - 3 * D, 'center', f1, '#f2f0f1');
            text(k, sub, p[0], p[1] + 13 * D, 'center', f2, active ? '#ff8c9c' : 'rgba(166,166,174,.95)');
          }
          x.globalAlpha = on;
        }
        // the pool: liquidity columns, the vault's range slides over them when it is re-centred
        function range(p, w, h) {
          var n = 23, st = (w - 20 * D) / n, y0 = p[1] + h / 2 - 11 * D, mh = h * 0.46;
          for (var i = 0; i < n; i++) {
            var u = (i + 0.5) / n, v = 0.3 + 0.7 * Math.exp(-Math.pow((u - 0.5) / 0.24, 2)) * (0.8 + 0.2 * Math.sin(i * 2.4)), inR = Math.abs(u - bar) < 0.17;
            x.fillStyle = inR ? '#e3243f' : 'rgba(242,240,241,.22)';
            x.fillRect(p[0] - w / 2 + 10 * D + i * st, y0 - mh * v, Math.max(1, st - 1.4 * D), mh * v);
          }
        }
      }
    });
    function text(k, s, x0, y0, align, px, color) {
      var x = k.ctx; x.font = '500 ' + px * k.dpr + 'px ' + MONO; x.textAlign = align; x.textBaseline = 'alphabetic'; x.fillStyle = color; x.fillText(s, x0, y0);
    }
    // where the link leaves the contract boundary
    function cross(l) { for (var u = 0; u <= 1; u += 0.01) if (at(l, u)[1] > box.y1 - 2 * k.dpr) return u; return 1; }

    function pick(n, byUser) {
      cur = n; t0 = k.t || performance.now() / 1000; if (byUser) held = true;
      btns.forEach(function (b, i) {
        b.setAttribute('aria-pressed', String(i === n));
        b.style.setProperty('--dur', CALLS[i].dur + 's');
        b.classList.remove('is-run'); void b.offsetWidth; if (i === n && !k.reduced) b.classList.add('is-run');
      });
      root.classList.toggle('is-held', held);
      if (k.reduced) k.redraw();
    }
    btns.forEach(function (b, i) { b.addEventListener('click', function () { pick(i, true); }); });
    pick(0, false); t0 = -1;
    return k;
  }
  C.GlyphFlowMap = FlowMap;
})();
