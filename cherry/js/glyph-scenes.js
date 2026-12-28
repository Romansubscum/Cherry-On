/*
 * GlyphScenes: three small live scenes for the pain points, one failure each.
 *
 *   idle     liquidity spread over every price; only the columns under the price work,
 *            the rest just sits there
 *   tangle   a lattice of modules wired together; links keep dropping and reconnecting
 *   squeeze  an order stream pinched by two jaws; what does not fit through leaks away
 *
 *   drawdown  (risk page) an underwater curve: digits hang from the last peak, deeper is worse
 *
 * Same digits, ramps, hover scatter and click burst as the heroes (js/glyph-kit.js).
 * The small readouts are computed from what the scene is doing, they are not market data.
 */
(function () {
  'use strict';
  var C = window.Cherry, K = C && C.GlyphKit;
  if (!K) return;
  var TAU = Math.PI * 2, DOT = K.encode('·')[0], HASH = K.encode('#%$8&'.replace('&', '0')), MONO = K.MONO;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function frac(x) { return x - Math.floor(x); }
  function lerp(a, b, k) { return a + (b - a) * k; }

  // two-line readout, top right: small caption, brighter figure
  function readout(k, cap, val, hot) {
    var x = k.ctx, D = k.dpr, a = k.reduced ? 1 : clamp((k.t - k.introT0 - 0.9) / 0.6, 0, 1);
    if (a <= 0) return;
    k.flush();
    x.textAlign = 'right'; x.textBaseline = 'top'; x.globalAlpha = a;
    x.font = '500 ' + 8.5 * D + 'px ' + MONO; x.fillStyle = 'rgba(242,240,241,.5)';
    x.fillText(cap, k.W - 2 * D, 2 * D);
    x.font = '500 ' + 12 * D + 'px ' + MONO; x.fillStyle = hot ? '#ff8c9c' : '#f2f0f1';
    x.fillText(val, k.W - 2 * D, 14 * D);
    x.globalAlpha = 1;
  }

  var KINDS = {
    /* ---------- liquidity everywhere, price in one place ---------- */
    idle: function () {
      var cols, rows, cw, rh, base, H, heat, R, fees = [], lastFee = 0;
      return {
        build: function (k) {
          var A = k.font(k.cssW < 340 ? 7.6 : 8.6), r = C.rng(71);
          cw = A.adv * 1.16; rh = A.ch * 0.84;
          cols = Math.floor(k.W / cw); rows = Math.floor(k.H / rh);
          base = rows - 2;
          H = new Float32Array(cols); heat = new Float32Array(cols); R = new Float32Array(cols * rows * 3);
          for (var i = 0; i < R.length; i++) R[i] = r();
          // constant product: liquidity per unit of price falls as p^-1.5 and never ends
          for (i = 0; i < cols; i++) H[i] = Math.max(2.4, (rows - 5) * (0.14 + 0.86 * Math.pow(1 + 2.6 * i / cols, -1.35)) + (r() - 0.5) * 0.9);
          fees.length = 0;
        },
        price: function (t) { return clamp(0.52 + 0.3 * Math.sin(t * 0.36) + 0.12 * Math.sin(t * 0.91 + 1.2) + 0.035 * Math.sin(t * 2.3), 0.04, 0.96); },
        draw: function (k) {
          var t = k.reduced ? 4 : k.t, u = this.price(t), pc = u * (cols - 1), work = 0, all = 0, i, j, fx;
          for (i = 0; i < cols; i++) {
            var near = Math.abs(i - pc) < 1.5 ? 1 : 0;
            heat[i] = Math.max(near, heat[i] * Math.pow(0.18, k.dt || 0.016));
            all += H[i]; if (near) work += H[i];
          }
          for (i = 0; i < cols; i++) {
            var h = H[i], x = (i + 0.5) * cw, hot = heat[i];
            for (j = 0; j < h; j++) {
              var id = (j * cols + i) * 3, y = (base - j - 0.5) * rh, top = j + 1 >= h;
              fx = k.place(x, y, 1, i / cols, R[id], R[id + 1], R[id + 2]);
              if (fx.skip) continue;
              var live = R[id] < 0.05 + hot * 0.9;
              var g = fx.scr ? k.scrambled(id, 3) : 1 + ((R[id + 1] * 97 + (live ? Math.floor(t * (3 + R[id + 2] * 5)) : 0)) | 0) % 10;
              if (hot > 0.06) k.glyph(g, K.CHERRY, 0.34 + 0.62 * hot + fx.v, fx.x, fx.y, 1, fx.a);
              else k.glyph(g, K.NEUTRAL, (top ? 0.62 : 0.2 + 0.2 * (j / h)) + R[id + 2] * 0.1 + fx.v, fx.x, fx.y, 1, fx.a);
            }
            // axis
            fx = k.place(x, (base + 0.6) * rh, 1, i / cols, R[i], R[i + 1], R[i + 2]);
            if (!fx.skip) k.glyph(DOT, hot > 0.5 ? K.CHERRY : K.NEUTRAL, hot > 0.5 ? 0.95 : 0.3, fx.x, fx.y, 1, fx.a);
          }
          // the price: a dotted plumb line over the working columns, and the few fees they earn
          var px = (pc + 0.5) * cw, hTop = base - H[Math.round(pc)] - 1;
          for (j = 0; j < hTop; j += 1) {
            fx = k.place(px, (j + 0.5) * rh, 1, 0.9, frac(j * 0.37), frac(j * 0.71), frac(j * 0.13));
            if (!fx.skip) k.glyph(DOT, K.CHERRY, 0.3 + 0.55 * (j / hTop), fx.x, fx.y, 1, fx.a * (0.25 + 0.75 * j / hTop));
          }
          if (!k.reduced && k.t - lastFee > 0.42) { lastFee = k.t; fees.push({ x: px, y: hTop * rh, t: k.t, s: Math.random() }); if (fees.length > 10) fees.shift(); }
          for (i = 0; i < fees.length; i++) {
            var f = fees[i], q = (k.t - f.t) / 2.2; if (q >= 1) continue;
            fx = k.place(f.x + Math.sin(q * 5 + f.s * 6) * 6 * k.dpr + (f.s - 0.5) * 26 * k.dpr * q, f.y - q * 52 * k.dpr, 1, 0, f.s, f.s, f.s);
            k.glyph(1 + ((f.s * 91) | 0) % 10, K.CHERRY, 0.9, fx.x, fx.y, 1, (1 - q) * Math.min(1, q * 6));
          }
          readout(k, 'IDLE CAPITAL', (100 - work / all * 100).toFixed(1) + '%', false);
        }
      };
    },

    /* ---------- too many moving parts ---------- */
    tangle: function () {
      var P = [], L = [], X = [], Y = [], Z = [], NR = null, S = 1, step = 9, r = C.rng(23), i, j;
      for (i = 0; i < 8; i++) P.push([(i & 1 ? 1 : -1), (i & 2 ? 0.66 : -0.66), (i & 4 ? 1 : -1)]);
      P.push([0, 0, 0]);
      for (i = 0; i < 8; i++) for (j = i + 1; j < 8; j++) { var d = i ^ j; if (d === 1 || d === 2 || d === 4) L.push([i, j]); }
      L.push([0, 8], [3, 8], [5, 8], [6, 8]);
      var order = L.map(function (_, n) { return n; }).sort(function () { return r() - 0.5; });
      return {
        build: function (k) {
          k.font(k.cssW < 340 ? 7.6 : 8.6);
          S = Math.min(k.W * 0.27, k.H * 0.335); step = k.atlas.adv * 1.28;
          var q = C.rng(5); NR = new Float32Array(900); for (var n = 0; n < NR.length; n++) NR[n] = q();
        },
        draw: function (k) {
          var t = k.reduced ? 2.1 : k.t, D = k.dpr, n, m, fx;
          var yaw = 0.62 + t * 0.16 + k.userYaw + k.parX * 0.7, pit = 0.34 + 0.06 * Math.sin(t * 0.3) + k.parY * 0.4;
          var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit);
          var ox = k.W * 0.47, oy = k.H * 0.54;
          for (n = 0; n < P.length; n++) {
            var p = P[n], x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy, y2 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
            var ps = 4.6 / (4.6 - z2);
            X[n] = ox + x1 * S * ps; Y[n] = oy - y2 * S * ps * 1.02; Z[n] = z2;
          }
          // links drop one after another; two outages overlap
          var CYC = 1.7, now = t / CYC, down = 0, bad = {};
          for (m = 0; m < 2; m++) {
            var ph = now + m * 0.5, slot = Math.floor(ph), q = ph - slot;
            var li = order[(slot * 5 + m * 7) % order.length];
            var brk = ss(0.12, 0.3, q) * (1 - ss(0.78, 0.98, q));
            if (!bad[li] || bad[li].b < brk) bad[li] = { b: brk, f: q < 0.16 && ((t * 22) | 0) % 2 ? 1 : 0 };
            if (brk > 0.3) down++;
          }
          var hot = new Float32Array(P.length);
          for (n = 0; n < L.length; n++) if (bad[n]) { hot[L[n][0]] = Math.max(hot[L[n][0]], bad[n].b); hot[L[n][1]] = Math.max(hot[L[n][1]], bad[n].b); }
          for (n = 0; n < L.length; n++) {
            var a = L[n][0], b = L[n][1], dx = X[b] - X[a], dy = Y[b] - Y[a], len = Math.sqrt(dx * dx + dy * dy), cnt = Math.max(2, Math.floor(len / step));
            var bd = bad[n] ? bad[n].b : 0, fl = bad[n] ? bad[n].f : 0, pk = frac(t * 0.33 + n * 0.29), pk2 = frac(t * 0.33 + n * 0.29 + 0.5);
            for (m = 1; m < cnt; m++) {
              var u = m / cnt, id = (n * 53 + m) % 290, r0 = NR[id * 3], r1 = NR[id * 3 + 1], r2 = NR[id * 3 + 2];
              if (u * len < 15 * D || (1 - u) * len < 15 * D) continue;
              var z = lerp(Z[a], Z[b], u), dep = 0.34 + 0.33 * (z + 1.4) / 2.8;
              var x = X[a] + dx * u, y = Y[a] + dy * u;
              // a dropped link comes apart in the middle and falls
              var gap = bd * (1 - Math.abs(u - 0.5) * 1.5);
              if (gap > 0) { x += (r0 - 0.5) * 54 * D * gap; y += (r1 * 58 - 8) * D * gap * gap; }
              fx = k.place(x, y, 1 - 0.55 * bd * r2, u * 0.5 + n / L.length * 0.5, r0, r1, r2);
              if (fx.skip) continue;
              var pkt = Math.max(0, 1 - Math.abs(u - pk) * 11, 1 - Math.abs(u - pk2) * 11) * (1 - bd);
              var red = bd > 0.05 || fl, g = fx.scr ? k.scrambled(id, 5) : (pkt > 0.1 || red) ? 1 + ((r0 * 71 + t * 9) | 0) % 10 : DOT;
              k.glyph(g, red ? K.CHERRY : K.NEUTRAL, red ? 0.55 + 0.4 * bd + fx.v : dep + pkt * 0.55 + fx.v, fx.x, fx.y, 1, fx.a);
            }
          }
          // modules: little blocks of digits, near ones brighter
          for (n = 0; n < P.length; n++) {
            var big = n === 8 ? 2 : 1, dv = 0.42 + 0.34 * (Z[n] + 1.4) / 2.8;
            for (j = -big; j <= big; j++) for (i = -big - 1; i <= big + 1; i++) {
              var e = Math.abs(j) === big || Math.abs(i) === big + 1, h = (n * 31 + (j + 2) * 7 + i + 3) % 290;
              fx = k.place(X[n] + i * k.atlas.adv * 1.02, Y[n] + j * k.atlas.ch * 0.76, 1, 0.3 + 0.6 * n / P.length, NR[h * 3], NR[h * 3 + 1], NR[h * 3 + 2]);
              if (fx.skip) continue;
              var gg = fx.scr ? k.scrambled(h, 9) : e ? HASH[(h + n) % HASH.length] : 1 + ((NR[h * 3] * 89 + t * (hot[n] > 0.2 ? 12 : 2)) | 0) % 10;
              k.glyph(gg, hot[n] > 0.25 || n === 8 ? K.CHERRY : K.NEUTRAL, dv + (n === 8 ? 0.16 : 0) + hot[n] * 0.3 + fx.v, fx.x, fx.y, 1, fx.a);
            }
          }
          readout(k, 'LINKS UP', (L.length - down) + '/' + L.length, down > 0);
        }
      };
    },

    /* ---------- a drawdown over one day; every card shares the same depth scale ---------- */
    drawdown: function (cv) {
      var depth = parseFloat(cv.getAttribute('data-depth')), hours = parseFloat(cv.getAttribute('data-hours')), marks = JSON.parse(cv.getAttribute('data-marks') || '[]');
      var SCALE = 2.2, h0 = (24 - hours) * 0.42, H = null, R = null, cols = 0, rows = 0, cw = 6, rh = 9, x0 = 0, y0 = 0;
      function under(h, r) {
        var u = (h - h0) / hours; if (u <= 0 || u >= 1) return 0;
        var v = u < 0.3 ? ss(0, 0.3, u) : 1 - Math.pow((u - 0.3) / 0.7, 1.25);
        return clamp(v + (r - 0.5) * 0.13 * Math.sin(Math.PI * u) + 0.05 * Math.sin(u * 23), 0.02, 1) * depth;
      }
      return {
        build: function (k) {
          var D = k.dpr, A = k.font(k.cssW < 420 ? 7.6 : 8.6), r = C.rng(Math.round(depth * 100) + 7);
          cw = A.adv * 1.12; rh = A.ch * 0.82; x0 = 16 * D; y0 = 34 * D;
          cols = Math.floor((k.W - x0 - 52 * D) / cw); rows = Math.floor((k.H - y0 - 30 * D) / rh);
          H = new Float32Array(cols); for (var i = 0; i < cols; i++) H[i] = under(i / (cols - 1) * 24, r()) / SCALE * rows;
          R = new Float32Array(1500); for (i = 0; i < R.length; i++) R[i] = r();
        },
        draw: function (k) {
          var D = k.dpr, x = k.ctx, t = k.reduced ? 0 : k.t, i, j, fx, on = k.reduced ? 1 : clamp((k.t - k.introT0 - 0.3) / 0.7, 0, 1), w = cols * cw;
          x.globalAlpha = on; x.font = '500 ' + 9 * D + 'px ' + MONO; x.textBaseline = 'middle';
          for (j = 0; j <= 2; j++) {
            var y = y0 + j / SCALE * rows * rh;
            x.fillStyle = j ? 'rgba(255,255,255,.06)' : 'rgba(242,240,241,.4)'; x.fillRect(x0, Math.round(y), w, 1);
            x.textAlign = 'right'; x.fillStyle = 'rgba(166,166,174,.85)'; x.fillText(j ? '−' + j + '%' : 'PEAK', k.W - 12 * D, y);
          }
          for (j = 0; j <= 4; j++) { x.textAlign = j === 0 ? 'left' : j === 4 ? 'right' : 'center'; x.fillText((j * 6 < 10 ? '0' : '') + j * 6 + ':00', x0 + w * j / 4, k.H - 14 * D); }
          marks.forEach(function (m, n) {
            var mx = x0 + m.h / 24 * w;
            x.fillStyle = 'rgba(255,140,156,.55)'; x.fillRect(Math.round(mx), y0 - 8 * D, Math.max(1, D), rows * rh + 8 * D);
            x.fillStyle = '#ff8c9c'; x.textAlign = m.h > 15 ? 'right' : 'left'; x.fillText(m.t, mx + (m.h > 15 ? -6 : 6) * D, y0 - 14 * D - (n % 2) * 0);
          });
          x.globalAlpha = 1;
          for (i = 0; i < cols; i++) {
            var h = H[i];
            for (j = 0; j < h; j++) {
              var id = (i * 37 + j * 11) % 1490, last = j + 1 >= h;
              fx = k.place(x0 + (i + 0.5) * cw, y0 + (j + 0.6) * rh, 1, i / cols, R[id], R[id + 1], R[id + 2]);
              if (fx.skip) continue;
              var g = fx.scr ? k.scrambled(id, 3) : 1 + ((R[id] * 97 + (last ? t * 5 : t * 0.3)) | 0) % 10;
              k.glyph(g, K.CHERRY, (last ? 0.92 : 0.24 + 0.36 * j / Math.max(1, h)) + fx.v, fx.x, fx.y, 1, fx.a);
            }
            // loose digits drip off the deepest columns
            if (!k.reduced && h > rows * 0.18 && R[i] < 0.2) {
              var q = frac(t * 0.22 + R[i + 60]), fy = y0 + (h + q * 9) * rh;
              if (fy < y0 + rows * rh) { fx = k.place(x0 + (i + 0.5) * cw, fy, (1 - q) * 0.8, i / cols, R[i], R[i + 1], R[i + 2]); if (!fx.skip) k.glyph(1 + ((R[i] * 50 + t * 6) | 0) % 10, K.CHERRY, 0.7, fx.x, fx.y, 1, fx.a); }
            }
          }
        }
      };
    },

    /* ---------- the order that never fills at the quoted price ---------- */
    squeeze: function () {
      var N = 0, R = null, gate = 0.55, leak = 0, nRows = 5, nCols = 40, gap = 1;
      function jaw(t) { var q = frac(t / 3.4); return ss(0.04, 0.12, q) * (1 - ss(0.4, 0.86, q)); }
      return {
        build: function (k) {
          k.font(k.cssW < 340 ? 7.6 : 8.6);
          var A = k.atlas, r = C.rng(9);
          nRows = Math.max(5, Math.round(k.H * 0.38 / (A.ch * 0.84)));
          nCols = Math.floor(k.W * 1.06 / (A.adv * 1.16));
          N = nRows * nCols;
          R = new Float32Array(N * 4); for (var i = 0; i < R.length; i++) R[i] = r();
        },
        draw: function (k) {
          var t = k.reduced ? 1.1 : k.t, A = k.atlas, D = k.dpr, W = k.W, H = k.H, cy = H * 0.55, half = H * 0.19, gx = gate * W, n, fx;
          var SPD = 0.105, c0 = jaw(t);
          // the stream: rows of digits moving right, squeezed by the jaws as they were when each digit passed
          for (n = 0; n < N; n++) {
            var o = n * 4, r0 = R[o], r1 = R[o + 1], r2 = R[o + 2], r3 = R[o + 3];
            // orders travel in lanes, evenly spaced, with gaps between them
            var row = n % nRows, col = (n / nRows) | 0;
            if (frac(Math.sin(row * 12.9 + ((col / 5) | 0) * 78.2) * 43758.5) < 0.2) continue;
            var p = frac(col / nCols + row * 0.137 + t * SPD), x = p * W * 1.06 - W * 0.03;
            var s = (row + 0.5) / nRows * 2 - 1;
            var ago = (x - gx) / (SPD * W * 1.06);             // seconds since this digit crossed the gate
            var c = ago >= 0 ? jaw(t - ago) : c0 * ss(-1.9, 0, ago);
            var lim = 1 - 0.74 * c, y, v, a = Math.min(1, p * 12, (1 - p) * 9), ramp = K.NEUTRAL;
            var lost = Math.abs(s) > lim && ago > -0.1;
            if (lost) {
              // did not fit: sheared off, drifts away in cherry
              var g2 = clamp(ago / 1.7, 0, 1), dir = s < 0 ? -1 : 1;
              y = cy + s * half + dir * (g2 * (0.35 + r3) * H * 0.3);
              x = gx + (x - gx) * (0.42 + r3 * 0.3);
              v = 0.95 - 0.4 * g2; a *= 1 - g2; ramp = K.CHERRY;
            } else {
              var pin = ago < 0 ? lerp(1, lim, ss(-1.1, 0, ago)) : lim + (1 - lim) * 0.12 * ss(0, 3, ago);
              y = cy + s * half * pin;
              v = 0.42 + 0.34 * (1 - Math.abs(s)) + (ago > 0 ? -0.1 * c : 0) + 0.34 * c * Math.max(0, 1 - Math.abs(ago) * 2.4);
              if (r3 < 0.06) { ramp = K.CHERRY; v += 0.2; }
            }
            if (a <= 0.02) continue;
            fx = k.place(x, y, a, p, r1, r2, r3);
            if (fx.skip) continue;
            var g = fx.scr ? k.scrambled(n, 7) : 1 + ((r2 * 83 + (lost ? t * 10 : 0)) | 0) % 10;
            k.glyph(g, ramp, v + fx.v, fx.x, fx.y, 1, fx.a);
          }
          // the jaws: two wedges, front-run above, back-run below
          var jh = H * 0.34, jw = W * 0.3, rh = A.ch * 0.84, cw = A.adv * 1.1, nr = Math.floor(jh / rh);
          for (var side = -1; side <= 1; side += 2) {
            var tip = cy + side * (half * (1 - 0.74 * c0) + 7 * D);
            for (var j = 0; j < nr; j++) {
              var w = jw * (j + 0.6) / nr, nc = Math.max(1, Math.round(w / cw)), yy = tip + side * j * rh;
              for (var i = 0; i < nc; i++) {
                var id = (j * 41 + i * 7 + (side + 1) * 19) % (N - 1), xx = gx + (i - (nc - 1) / 2) * cw;
                var ed = i === 0 || i === nc - 1 || j === 0;
                fx = k.place(xx, yy, 1, 0.55, R[id * 4], R[id * 4 + 1], R[id * 4 + 2]);
                if (fx.skip) continue;
                var gj = fx.scr ? k.scrambled(id, 11) : HASH[(i + j * 3) % HASH.length];
                k.glyph(gj, c0 > 0.5 && ed ? K.CHERRY : K.NEUTRAL, (ed ? 0.86 : 0.46) - 0.2 * j / nr + 0.14 * c0 + fx.v, fx.x, fx.y, 1, fx.a * (1 - 0.35 * j / nr));
              }
            }
          }
          leak += ((0.74 * c0) - leak) * 0.12;
          readout(k, 'LOST IN EXECUTION', (leak * 3.1).toFixed(2) + '%', leak > 0.25);
        }
      };
    }
  };

  function GlyphScene(canvas, host) {
    var kind = canvas.getAttribute('data-scene'), scene = KINDS[kind] && KINDS[kind](canvas);
    if (!scene) return null;
    return K.Engine(canvas, {
      eventTarget: host || canvas,
      intro: { from: 'below', dur: 0.9, spread: 0.6 },
      margin: '0px 0px -14% 0px',
      hover: { r: 92, push: 34 }, burst: 0.7, batch: true,
      build: function (k) { scene.build(k); },
      draw: function (k) { scene.draw(k); }
    });
  }
  C.GlyphScene = GlyphScene;
})();
