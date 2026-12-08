/*
 * Integration cards: partner marks redrawn as glyph art, made of digits and
 * symbols in the same spirit as the hero cherry.
 *
 * Placeholder marks are drawn on canvas (shield, venn, rings, bolt, hex), plus
 * icon shapes used elsewhere: pain points (decay, layers, slip), process steps
 * (deposit, fees, cycle, withdraw),
 * wallet, and research note covers (surface, bands, chain, gauge, nodes).
 * For a real partner, set data-logo="assets/partners/name.svg" on the card:
 * the logo is rasterised and redrawn as glyphs the same way. If the image
 * cannot be read (for example when the page is opened from file://), the
 * placeholder mark is used instead.
 *
 * Motion: rows assemble on first view, a decode wave runs on hover, and a few
 * glyphs flicker like live data. All of it is skipped under reduced motion.
 */
(function () {
  'use strict';
  var C = window.Cherry;
  var MONO = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  var RAMP = ' .:-=+17*4%0$8#';       // light -> dense
  var NOISE = '0123456789ABCDEF$%#';
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // placeholder marks, drawn in white inside an s x s box
  var SHAPES = {
    shield: function (c, s) {
      c.beginPath();
      c.moveTo(.5 * s, .04 * s); c.lineTo(.9 * s, .18 * s);
      c.bezierCurveTo(.9 * s, .6 * s, .74 * s, .83 * s, .5 * s, .97 * s);
      c.bezierCurveTo(.26 * s, .83 * s, .1 * s, .6 * s, .1 * s, .18 * s);
      c.closePath(); c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath(); c.arc(.5 * s, .42 * s, .1 * s, 0, 6.2832); c.fill();
      c.fillRect(.455 * s, .44 * s, .09 * s, .24 * s);
      c.globalCompositeOperation = 'source-over';
    },
    venn: function (c, s) {
      c.globalAlpha = .66;
      c.beginPath(); c.arc(.335 * s, .5 * s, .325 * s, 0, 6.2832); c.fill();
      c.beginPath(); c.arc(.665 * s, .5 * s, .325 * s, 0, 6.2832); c.fill();
      c.globalAlpha = 1;
    },
    rings: function (c, s) {
      var rs = [.47, .37, .27, .17, .08];
      for (var i = 0; i < rs.length; i++) {
        c.globalCompositeOperation = i % 2 ? 'destination-out' : 'source-over';
        c.beginPath(); c.arc(.5 * s, .5 * s, rs[i] * s, 0, 6.2832); c.fill();
      }
      c.globalCompositeOperation = 'source-over';
    },
    bolt: function (c, s) {
      c.beginPath();
      c.moveTo(.6 * s, .03 * s); c.lineTo(.2 * s, .56 * s); c.lineTo(.47 * s, .56 * s);
      c.lineTo(.38 * s, .97 * s); c.lineTo(.8 * s, .42 * s); c.lineTo(.53 * s, .42 * s);
      c.closePath(); c.fill();
    },
    hex: function (c, s) {
      c.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = Math.PI / 6 + i * Math.PI / 3;
        c[i ? 'lineTo' : 'moveTo'](.5 * s + Math.cos(a) * .46 * s, .5 * s + Math.sin(a) * .46 * s);
      }
      c.closePath(); c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.lineWidth = .085 * s; c.lineCap = 'square'; c.lineJoin = 'miter';
      c.beginPath(); c.moveTo(.31 * s, .51 * s); c.lineTo(.45 * s, .65 * s); c.lineTo(.7 * s, .37 * s); c.stroke();
      c.globalCompositeOperation = 'source-over';
    },

    /* ---- process steps (home: how it works) ---- */
    deposit: function (c, s) {
      tray(c, s);
      c.fillRect(.43 * s, .04 * s, .14 * s, .34 * s);
      tri(c, s, .22, .36, .78, .36, .5, .64);
    },
    withdraw: function (c, s) {
      tray(c, s);
      c.fillRect(.43 * s, .3 * s, .14 * s, .36 * s);
      tri(c, s, .22, .34, .78, .34, .5, .04);
    },
    fees: function (c, s) {
      var hs = [.3, .46, .64, .86];
      for (var i = 0; i < 4; i++) c.fillRect((.08 + i * .225) * s, (.94 - hs[i]) * s, .16 * s, hs[i] * s);
      c.globalCompositeOperation = 'destination-out';
      c.fillRect(0, .52 * s, s, .035 * s);           // a fee tier line cut through the bars
      c.globalCompositeOperation = 'source-over';
    },
    cycle: function (c, s) {
      var R = .34 * s, cx = .5 * s, cy = .5 * s;
      c.lineWidth = .12 * s; c.lineCap = 'butt';
      c.beginPath(); c.arc(cx, cy, R, Math.PI * 1.12, Math.PI * 1.86); c.stroke();
      c.beginPath(); c.arc(cx, cy, R, Math.PI * .12, Math.PI * .86); c.stroke();
      arrowOn(c, cx, cy, R, Math.PI * 1.86, s);
      arrowOn(c, cx, cy, R, Math.PI * .86, s);
      c.fillRect(.4 * s, .4 * s, .2 * s, .2 * s);
    },
    wallet: function (c, s) {
      c.fillRect(.08 * s, .24 * s, .84 * s, .62 * s);
      c.globalCompositeOperation = 'destination-out';
      c.fillRect(.16 * s, .34 * s, .68 * s, .44 * s);
      c.globalCompositeOperation = 'source-over';
      c.fillRect(.56 * s, .46 * s, .36 * s, .2 * s);
      c.globalCompositeOperation = 'destination-out';
      c.beginPath(); c.arc(.68 * s, .56 * s, .045 * s, 0, 6.2832); c.fill();
      c.globalCompositeOperation = 'source-over';
      c.fillRect(.2 * s, .12 * s, .56 * s, .08 * s);
    },

    /* ---- pain points (home): bold silhouettes, they read at glyph resolution ---- */
    // impermanent loss: a falling area chart, two slits mark the narrow range
    decay: function (c, s) {
      c.beginPath();
      c.moveTo(.04 * s, .08 * s);
      c.bezierCurveTo(.2 * s, .5 * s, .44 * s, .66 * s, .96 * s, .7 * s);
      c.lineTo(.96 * s, .94 * s); c.lineTo(.04 * s, .94 * s); c.closePath(); c.fill();
      c.globalCompositeOperation = 'destination-out';
      c.fillRect(.36 * s, .3 * s, .05 * s, .7 * s);
      c.fillRect(.56 * s, .3 * s, .05 * s, .7 * s);
      c.globalCompositeOperation = 'source-over';
    },
    // risk architecture: three layers stacked out of line, a crack through them
    layers: function (c, s) {
      c.fillRect(.06 * s, .66 * s, .62 * s, .2 * s);
      c.fillRect(.24 * s, .4 * s, .62 * s, .2 * s);
      c.fillRect(.12 * s, .14 * s, .62 * s, .2 * s);
      c.globalCompositeOperation = 'destination-out';
      c.lineWidth = .06 * s;
      c.beginPath(); c.moveTo(.52 * s, .08 * s); c.lineTo(.42 * s, .36 * s); c.lineTo(.56 * s, .5 * s); c.lineTo(.44 * s, .92 * s); c.stroke();
      c.globalCompositeOperation = 'source-over';
    },
    // execution: an arrow that breaks and slips lower before it lands
    slip: function (c, s) {
      c.fillRect(.04 * s, .26 * s, .4 * s, .17 * s);
      c.fillRect(.52 * s, .5 * s, .26 * s, .17 * s);
      c.beginPath(); c.moveTo(.74 * s, .36 * s); c.lineTo(.98 * s, .585 * s); c.lineTo(.74 * s, .81 * s); c.closePath(); c.fill();
      c.lineWidth = .05 * s;
      c.beginPath(); c.moveTo(.44 * s, .345 * s); c.lineTo(.52 * s, .585 * s); c.stroke();
    },

    /* ---- app ---- */
    // the 404 page: the number itself, set in the head typeface
    n404: function (c, s) {
      c.font = '400 ' + Math.round(s * 0.46) + 'px Montserrat, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('404', s / 2, s * 0.54);
    },

    /* ---- research note covers ---- */
    surface: function (c, s) {
      c.lineWidth = .028 * s; c.lineJoin = 'round';
      var rows = 7, cols = 9, P = [];
      for (var j = 0; j < rows; j++) {
        P.push([]);
        for (var i = 0; i < cols; i++) {
          var u = i / (cols - 1), v = j / (rows - 1);
          var m = (u - .5) * 2;
          var z = .2 + .34 * m * m * (1 - v * .55) - .08 * m + .1 * Math.exp(-v * 2);
          P[j].push([(.12 + u * .76 + (v - .5) * .14) * s, (.24 + v * .56 - z * .42) * s]);
        }
      }
      for (j = 0; j < rows; j++) { c.beginPath(); for (i = 0; i < cols; i++) c[i ? 'lineTo' : 'moveTo'](P[j][i][0], P[j][i][1]); c.stroke(); }
      for (i = 0; i < cols; i++) { c.beginPath(); for (j = 0; j < rows; j++) c[j ? 'lineTo' : 'moveTo'](P[j][i][0], P[j][i][1]); c.stroke(); }
    },
    bands: function (c, s) {
      var steps = [[.06, .5, .2], [.3, .38, .22], [.54, .3, .2], [.76, .42, .22]];
      c.globalAlpha = .62;
      steps.forEach(function (b, k) { c.fillRect(b[0] * s, b[1] * s, ((k < 3 ? steps[k + 1][0] : .94) - b[0]) * s, b[2] * s); });
      c.globalAlpha = 1;
      c.lineWidth = .05 * s; c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath();
      [[.06, .62], [.16, .56], [.24, .63], [.32, .48], [.42, .5], [.5, .4], [.58, .41], [.66, .33], [.76, .5], [.86, .52], [.94, .47]]
        .forEach(function (p, k) { c[k ? 'lineTo' : 'moveTo'](p[0] * s, p[1] * s); });
      c.stroke();
    },
    chain: function (c, s) {
      c.lineWidth = .07 * s;
      [[.08, .12], [.36, .38], [.64, .64]].forEach(function (p) { c.strokeRect(p[0] * s, p[1] * s, .28 * s, .24 * s); });
      c.fillRect(.33 * s, .3 * s, .06 * s, .12 * s);
      c.fillRect(.61 * s, .56 * s, .06 * s, .12 * s);
    },
    gauge: function (c, s) {
      c.lineWidth = .1 * s;
      c.beginPath(); c.arc(.5 * s, .66 * s, .38 * s, Math.PI, Math.PI * 2); c.stroke();
      c.lineWidth = .03 * s;
      for (var k = 0; k <= 6; k++) {
        var a = Math.PI + k * Math.PI / 6;
        c.beginPath();
        c.moveTo(.5 * s + Math.cos(a) * .24 * s, .66 * s + Math.sin(a) * .24 * s);
        c.lineTo(.5 * s + Math.cos(a) * .3 * s, .66 * s + Math.sin(a) * .3 * s);
        c.stroke();
      }
      c.lineWidth = .06 * s; c.lineCap = 'round';
      c.beginPath(); c.moveTo(.5 * s, .66 * s); c.lineTo(.5 * s + Math.cos(-.75) * .3 * s, .66 * s + Math.sin(-.75) * .3 * s); c.stroke();
      c.beginPath(); c.arc(.5 * s, .66 * s, .07 * s, 0, 6.2832); c.fill();
    },
    nodes: function (c, s) {
      var N = [[.2, .24], [.72, .18], [.5, .5], [.16, .74], [.82, .7]];
      c.lineWidth = .035 * s;
      [[0, 2], [1, 2], [2, 3], [2, 4], [0, 1], [3, 4]].forEach(function (e) {
        c.beginPath(); c.moveTo(N[e[0]][0] * s, N[e[0]][1] * s); c.lineTo(N[e[1]][0] * s, N[e[1]][1] * s); c.stroke();
      });
      N.forEach(function (p, k) { c.beginPath(); c.arc(p[0] * s, p[1] * s, (k === 2 ? .12 : .08) * s, 0, 6.2832); c.fill(); });
    }
  };
  function tri(c, s, x1, y1, x2, y2, x3, y3) {
    c.beginPath(); c.moveTo(x1 * s, y1 * s); c.lineTo(x2 * s, y2 * s); c.lineTo(x3 * s, y3 * s); c.closePath(); c.fill();
  }
  function tray(c, s) {
    c.fillRect(.08 * s, .56 * s, .12 * s, .36 * s);
    c.fillRect(.8 * s, .56 * s, .12 * s, .36 * s);
    c.fillRect(.08 * s, .8 * s, .84 * s, .12 * s);
  }
  // arrowhead sitting on a circle at angle a, pointing clockwise
  function arrowOn(c, cx, cy, R, a, s) {
    var px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R;
    var tx = -Math.sin(a), ty = Math.cos(a), nx = Math.cos(a), ny = Math.sin(a);
    c.beginPath();
    c.moveTo(px + tx * .2 * s, py + ty * .2 * s);
    c.lineTo(px + nx * .13 * s, py + ny * .13 * s);
    c.lineTo(px - nx * .13 * s, py - ny * .13 * s);
    c.closePath(); c.fill();
  }

  function GlyphMark(card) {
    var canvas = card.querySelector('[data-intg-canvas]');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var shape = SHAPES[card.getAttribute('data-shape')] || SHAPES.hex;
    var logoSrc = card.getAttribute('data-logo');
    // data-mark="key" uses an inline SVG from js/partner-logos.js (works offline too)
    var markDef = C.PARTNER_LOGOS && C.PARTNER_LOGOS[card.getAttribute('data-mark')];
    if (!logoSrc && markDef) {
      var svg = markDef.svg.replace(/<svg\b([^>]*)>/, function (m, attrs) {
        return '<svg' + attrs.replace(/\s(width|height)="[^"]*"/g, '') + ' width="256" height="256">';
      });
      logoSrc = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    var logoImg = null, logoCrop = null;
    // data-tint="cherry" draws the mark in cherry with white decode glyphs
    var cherryTint = card.getAttribute('data-tint') === 'cherry';
    // --glyph-ink (if a page sets it) follows the theme; the marketing site stays on the default
    function readInk() { var v = getComputedStyle(card).getPropertyValue('--glyph-ink').trim(); return cherryTint ? '#ff5a72' : (v || '#f2f0f1'); }
    var inkColor = readInk();
    // data-gamma: lower values keep marks brighter (default 1.6 suits small tiles)
    var gamma = parseFloat(card.getAttribute('data-gamma')) || 1.6;
    var flatLight = card.getAttribute('data-light') === 'flat';
    var dots = card.getAttribute('data-dots') !== 'off';   // faint "." texture around the mark
    var hotColor = cherryTint ? '#ffffff' : '#ff8c9c';
    // rasterise the logo once and crop it to its visible pixels, so every mark fills its box
    function prepareLogo(img) {
      var t = document.createElement('canvas'); t.width = t.height = 256;
      var x = t.getContext('2d');
      var iw = img.naturalWidth || img.width || 256, ih = img.naturalHeight || img.height || 256;
      var k = Math.min(256 / iw, 256 / ih);
      x.drawImage(img, (256 - iw * k) / 2, (256 - ih * k) / 2, iw * k, ih * k);
      var d = x.getImageData(0, 0, 256, 256).data; // throws if the image tainted the canvas
      var x0 = 256, y0 = 256, x1 = -1, y1 = -1;
      for (var py = 0; py < 256; py++) for (var px = 0; px < 256; px++) {
        if (d[(py * 256 + px) * 4 + 3] > 24) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
      }
      if (x1 < 0) return null;
      return { canvas: t, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }
    var dpr = 1, W = 0, H = 0, fs = 7.2, adv = 4.3, lh = 7.8, idleMs = 110;
    var cells = [], rows = 0, built = false;
    var visible = false, running = false, raf = 0, lastDraw = 0;
    var introT = -1, hoverT = -10, flick = {};
    var seed = 1;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

    function source(artW, artH) {
      var off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(artW)); off.height = Math.max(1, Math.round(artH));
      var c = off.getContext('2d');
      var s = Math.min(off.width, off.height);
      c.save();
      c.translate((off.width - s) / 2, (off.height - s) / 2);
      c.fillStyle = '#fff';
      if (logoCrop) {
        c.restore(); c.save();
        var fk = Math.min(off.width / logoCrop.w, off.height / logoCrop.h) * 0.96;
        var dw = logoCrop.w * fk, dh = logoCrop.h * fk;
        c.drawImage(logoCrop.canvas, logoCrop.x, logoCrop.y, logoCrop.w, logoCrop.h, (off.width - dw) / 2, (off.height - dh) / 2, dw, dh);
      } else if (logoImg) {
        var k = Math.min(s / logoImg.width, s / logoImg.height);
        c.drawImage(logoImg, (s - logoImg.width * k) / 2, (s - logoImg.height * k) / 2, logoImg.width * k, logoImg.height * k);
      } else {
        shape(c, s);
      }
      c.restore();
      // studio light: bright top-left, falling off to the lower right
      // (data-light="flat" keeps the mark evenly lit, for icons that must read whole)
      c.globalCompositeOperation = 'source-atop';
      var g = c.createLinearGradient(0, 0, off.width, off.height);
      if (flatLight) { g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c8c8c8'); }
      else { g.addColorStop(0, '#ffffff'); g.addColorStop(.5, '#a8a8a8'); g.addColorStop(1, '#3a3a3a'); }
      c.fillStyle = g; c.fillRect(0, 0, off.width, off.height);
      return c;
    }

    function build() {
      var rect = canvas.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = rect.width; H = rect.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      // smaller glyphs in short art areas keep the mark's resolution
      fs = H < 120 ? 4.8 : H < 170 ? 5.4 : W < 300 ? 6.2 : 6.8;
      idleMs = H < 120 ? 160 : 110;
      ctx.font = '500 ' + fs + 'px ' + MONO;
      adv = ctx.measureText('0').width || fs * 0.6;
      lh = fs * 1.08;
      var artH = Math.min(H * 0.86, 190), artW = Math.min(W * 0.7, artH * 1.25);
      var cols = Math.floor(artW / adv); rows = Math.floor(artH / lh);
      // data-align="left" pins the art to the left edge (for marks that sit above left-aligned copy)
      var ox = card.getAttribute('data-align') === 'left' ? 0 : (W - cols * adv) / 2, oy = (H - rows * lh) / 2;
      var c, data;
      try {
        c = source(cols * adv, rows * lh);
        data = c.getImageData(0, 0, c.canvas.width, c.canvas.height).data;
      } catch (e) {
        // unreadable logo (tainted canvas): fall back to the placeholder mark
        logoImg = null; logoCrop = null;
        c = source(cols * adv, rows * lh);
        data = c.getImageData(0, 0, c.canvas.width, c.canvas.height).data;
      }
      var sw = c.canvas.width;
      cells = [];
      seed = (card.getAttribute('data-shape') || 'x').length * 7919 + cols;
      for (var r = 0; r < rows; r++) {
        for (var q = 0; q < cols; q++) {
          // average a 3x3 sample inside the cell
          var sum = 0, n = 0;
          for (var dy = 1; dy <= 3; dy++) for (var dx = 1; dx <= 3; dx++) {
            var px = Math.min(sw - 1, Math.floor((q + dx / 4) * adv)), py = Math.min(c.canvas.height - 1, Math.floor((r + dy / 4) * lh));
            var i4 = (py * sw + px) * 4;
            sum += (data[i4] / 255) * (data[i4 + 3] / 255); n++;
          }
          var level = sum / n;
          if (level < 0.035) {
            if (dots && (q + r) % 3 === 0 && rnd() < 0.55) cells.push({ x: ox + q * adv, y: oy + r * lh, row: r, level: 0, dot: true });
            continue;
          }
          cells.push({ x: ox + q * adv, y: oy + r * lh, row: r, level: level, dot: false });
        }
      }
      built = true;
      draw(performance.now());
    }

    function draw(now) {
      if (!built) return;
      lastDraw = now;
      var t = now / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.font = '500 ' + fs + 'px ' + MONO;
      ctx.textBaseline = 'top';
      var hot = [];
      ctx.fillStyle = inkColor;
      for (var i = 0; i < cells.length; i++) {
        var cell = cells[i], ch, a;
        if (cell.dot) { ch = '.'; a = 0.12; }
        else {
          // gamma pushes mid-tones toward lighter glyphs, so the mark keeps contrast
          var lv = Math.pow(cell.level, gamma);
          ch = RAMP[Math.min(RAMP.length - 1, 1 + Math.round(lv * (RAMP.length - 2)))];
          a = 0.22 + 0.78 * lv;
        }
        if (!reduced) {
          // first view: rows assemble top to bottom through a short scramble
          if (introT > 0) {
            var di = t - introT - cell.row * 0.035;
            if (di < 0) continue;
            if (di < 0.24 && !cell.dot) { hot.push(cell); continue; }
          }
          // hover: a decode wave runs down the mark
          var dh = t - hoverT - cell.row * 0.022;
          if (dh > 0 && dh < 0.2 && !cell.dot) { hot.push(cell); continue; }
          if (flick[i] && flick[i] > t) { hot.push(cell); continue; }
        }
        ctx.globalAlpha = a;
        ctx.fillText(ch, cell.x, cell.y);
      }
      // scrambled glyphs in the accent colour
      ctx.fillStyle = hotColor;
      for (var h = 0; h < hot.length; h++) {
        ctx.globalAlpha = 0.95;
        ctx.fillText(NOISE[(Math.random() * NOISE.length) | 0], hot[h].x, hot[h].y);
      }
      ctx.globalAlpha = 1;
    }

    function frame(now) {
      raf = 0;
      if (!running) return;
      var t = now / 1000;
      var waving = (introT > 0 && t - introT < rows * 0.035 + 0.3) || (t - hoverT < rows * 0.022 + 0.25);
      if (!reduced && now - lastDraw > idleMs) {
        // live-data flicker: a few glyphs change at a time
        for (var k = 0; k < 3; k++) {
          var idx = (Math.random() * cells.length) | 0;
          if (cells[idx] && !cells[idx].dot) flick[idx] = t + 0.18 + Math.random() * 0.25;
        }
      }
      if (waving || now - lastDraw > idleMs) draw(now);
      raf = requestAnimationFrame(frame);
    }
    function sync() {
      var should = visible && !document.hidden && !reduced;
      if (should && !running) { running = true; raf = requestAnimationFrame(frame); }
      else if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }

    // other scripts can run the decode wave too (the home flow lights steps in sequence)
    card.glyphPulse = function () { hoverT = performance.now() / 1000; };
    document.addEventListener('cherry:theme', function () { inkColor = readInk(); if (built) draw(performance.now()); });
    card.addEventListener('pointerenter', function () { hoverT = performance.now() / 1000; });
    card.addEventListener('focusin', function () { hoverT = performance.now() / 1000; });
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting;
      if (visible && introT < 0) introT = performance.now() / 1000 + 0.15;
      sync();
    }, { rootMargin: '0px 0px -10% 0px' }).observe(card);
    document.addEventListener('visibilitychange', sync);
    var rs = 0;
    new ResizeObserver(function () { clearTimeout(rs); rs = setTimeout(build, 80); }).observe(canvas);

    var fontsP = document.fonts && document.fonts.load ? document.fonts.load('500 8px "Geist Mono"') : Promise.resolve();
    fontsP.then(function () {
      if (!logoSrc) { build(); return; }
      var img = new Image();
      img.onload = function () {
        logoImg = img;
        try { logoCrop = prepareLogo(img); } catch (e) { logoImg = null; logoCrop = null; }
        build();
      };
      img.onerror = function () { build(); };
      img.src = logoSrc;
    });
  }

  C.GlyphMark = GlyphMark;
})();
