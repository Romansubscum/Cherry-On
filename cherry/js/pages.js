/*
 * Wiring for the home "How it works" block and the inner pages.
 * Every module looks for its own data-attribute, so one file serves all pages.
 * Load after main.js (uses C.segmented) and diagrams.js.
 */
(function () {
  'use strict';
  var C = window.Cherry;
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function whenVisible(el, fn, opts) {
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      io.disconnect(); fn();
    }, opts || { threshold: 0.2 });
    io.observe(el);
  }
  var DAY = 864e5;

  /* ---------------- home: how it works ----------------
     A packet runs along the rail under the icons and lights each step it passes. */
  function Flow(root) {
    var cv = $('[data-flow-net]', root), ctx = cv.getContext('2d');
    var steps = $$('[data-flow-step]', root);
    var dpr = 1, W = 0, H = 0, rows = [], nodes = [], total = 0;
    var visible = false, running = false, raf = 0, prev = 0, s = -80, lastS = -80;
    var SPEED = 230, GAP = 260;           // px per second, px of empty rail between laps
    function layout() {
      var rr = cv.getBoundingClientRect(), f = C.fit(cv);
      dpr = f.dpr; W = rr.width; H = rr.height;
      cv.width = f.W; cv.height = f.H;
      nodes = steps.map(function (st, i) {
        var a = $('.flow__art', st).getBoundingClientRect(), b = st.getBoundingClientRect();
        return { i: i, el: st, x: (b.left + b.right) / 2 - rr.left, y: a.bottom - rr.top, l: b.left - rr.left, r: b.right - rr.left, lit: -10 };
      });
      rows = [];
      nodes.forEach(function (n) {
        var row = rows.filter(function (q) { return Math.abs(q.y - n.y) < 4; })[0];
        if (!row) { row = { y: n.y, x0: n.l, x1: n.r, nodes: [] }; rows.push(row); }
        row.x0 = Math.min(row.x0, n.l); row.x1 = Math.max(row.x1, n.r); row.nodes.push(n);
      });
      var acc = 0;
      rows.forEach(function (q) { q.off = acc; acc += q.x1 - q.x0; });
      total = acc;
      nodes.forEach(function (n) { rows.forEach(function (q) { if (q.nodes.indexOf(n) >= 0) n.s = q.off + (n.x - q.x0); }); });
      draw(performance.now() / 1000);
    }
    function light(n, t) {
      n.lit = t;
      n.el.classList.add('is-lit');
      if (n.el.glyphPulse) n.el.glyphPulse();
      setTimeout(function () { n.el.classList.remove('is-lit'); }, 900);
    }
    function plus(x, y) {
      ctx.fillStyle = 'rgba(242,240,241,0.4)';
      ctx.fillRect(Math.round(x) - 5, Math.round(y), 11, 1);
      ctx.fillRect(Math.round(x), Math.round(y) - 5, 1, 11);
    }
    function draw(t) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      rows.forEach(function (q) {
        q.nodes.forEach(function (n, k) { if (k < q.nodes.length - 1) plus(n.r, q.y); });
      });
      // the packet: a bright head with a fading trail, clipped to its row
      if (!reduced && s >= 0 && s <= total + 70) {
        rows.forEach(function (q) {
          var h = s - q.off, tail = h - 90;
          if (h < 0 || tail > q.x1 - q.x0) return;
          var a = q.x0 + Math.max(0, tail), b = q.x0 + Math.min(q.x1 - q.x0, h);
          var g = ctx.createLinearGradient(q.x0 + tail, 0, q.x0 + h, 0);
          g.addColorStop(0, 'rgba(227,36,63,0)'); g.addColorStop(1, 'rgba(255,90,114,0.95)');
          ctx.save();
          ctx.shadowColor = 'rgba(227,36,63,0.9)'; ctx.shadowBlur = 10;
          ctx.fillStyle = g; ctx.fillRect(a, q.y - 1, b - a, 2);
          if (h <= q.x1 - q.x0) { ctx.fillStyle = '#ffd1d8'; ctx.fillRect(q.x0 + h - 2, q.y - 1.5, 3, 3); }
          ctx.restore();
        });
      }
      // nodes under each icon
      nodes.forEach(function (n) {
        var k = Math.max(0, 1 - (t - n.lit) / 1.1), hov = n.el.matches(':hover, :focus-visible');
        var on = Math.max(k, hov ? 1 : 0);
        ctx.fillStyle = on > 0.02 ? 'rgba(227,36,63,' + (0.35 + 0.65 * on) + ')' : '#17181b';
        ctx.strokeStyle = on > 0.02 ? 'rgba(255,140,156,' + (0.5 + 0.5 * on) + ')' : 'rgba(242,240,241,0.35)';
        if (on > 0.02) { ctx.save(); ctx.shadowColor = 'rgba(227,36,63,0.9)'; ctx.shadowBlur = 12 * on; }
        ctx.fillRect(Math.round(n.x) - 3, Math.round(n.y) - 3, 7, 7);
        ctx.strokeRect(Math.round(n.x) - 3.5, Math.round(n.y) - 3.5, 8, 8);
        if (on > 0.02) ctx.restore();
      });
    }
    function frame(now) {
      raf = 0;
      if (!running) return;
      var t = now / 1000, dt = Math.min(0.05, prev ? t - prev : 0.016);
      prev = t;
      lastS = s;
      s += SPEED * dt;
      if (s > total + GAP) { s = -60; lastS = -60; }
      nodes.forEach(function (n) { if (lastS < n.s && s >= n.s) light(n, t); });
      draw(t);
      raf = requestAnimationFrame(frame);
    }
    function sync() {
      var should = visible && !document.hidden;
      if (should && !running) { running = true; prev = 0; raf = requestAnimationFrame(frame); }
      else if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    }
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; sync(); }, { rootMargin: '0px 0px -15% 0px' }).observe(root);
    document.addEventListener('visibilitychange', sync);
    var rt = 0;
    new ResizeObserver(function () { clearTimeout(rt); rt = setTimeout(layout, 60); }).observe(root);
    C.keepFit(cv, layout);
    steps.forEach(function (st) {
      st.addEventListener('pointerenter', function () { if (!running) draw(performance.now() / 1000); });
      st.addEventListener('pointerleave', function () { if (!running) draw(performance.now() / 1000); });
    });
  }
  $$('[data-flow]').forEach(Flow);

  /* ---------------- page hero grid ---------------- */
  $$('[data-phero]').forEach(function (frame) {
    var g = $('[data-grid]', frame);
    if (g) C.Grid(g, { eventTarget: frame, cell: 22 });
  });

  /* ---------------- hero art + methodology diagrams ---------------- */
  if (C.RangeLab) $$('[data-lab]').forEach(function (el) { C.RangeLab(el); });
  $$('[data-volsurface]').forEach(function (cv) { (C.GlyphSurface || C.VolSurface)(cv, cv.closest('[data-phero]') || cv); });
  $$('[data-object]').forEach(function (cv) { if (C.GlyphObjects) C.GlyphObjects(cv, cv.closest('[data-phero]') || cv, cv.getAttribute('data-object')); });
  $$('[data-flowmap]').forEach(function (el) { if (C.GlyphFlowMap) C.GlyphFlowMap(el); });
  $$('[data-tape]').forEach(function (cv) { (C.GlyphTape || C.EventTape)(cv); });
  $$('[data-glyph404]').forEach(function (cv) { if (C.Glyph404) C.Glyph404(cv, cv.closest('[data-phero]') || cv); });
  $$('[data-sign]').forEach(function (cv) { if (C.Glyph404) C.Glyph404(cv, cv.closest('[data-phero]') || cv, cv.getAttribute('data-sign')); });
  $$('[data-glyphstack]').forEach(function (cv) { if (C.GlyphStack) C.GlyphStack(cv, { eventTarget: cv.closest('[data-phero]') || cv }); });
  $$('[data-phase]').forEach(function (cv) {
    var make = C.GlyphPhase && C.GlyphPhase[cv.getAttribute('data-phase')];
    if (make) make(cv);
  });

  /* ---------------- methodology: hedge state cycles ----------------
     Each row walks through its three states while on screen. Hover or focus
     a state to hold it. */
  $$('[data-hedge]').forEach(function (row) {
    var states = $$('[data-state]', row), i = 0, timer = 0, held = false, on = false;
    // phones show the steps as a stepper; the active step's sentence is written underneath
    var desc = document.createElement('p');
    desc.className = 'hstates__desc';
    desc.setAttribute('aria-hidden', 'true');
    var list = $('.hstates', row);
    if (list) list.after(desc);
    function show(k) {
      i = k;
      var p = $('p', states[k]);
      desc.textContent = p ? p.textContent : '';
      if (C.lines) C.lines(desc);
      states.forEach(function (s, j) {
        s.classList.toggle('is-active', j === k);
        s.classList.toggle('is-past', j < k);
        s.setAttribute('aria-current', j === k ? 'step' : 'false');
      });
    }
    function loop() {
      clearTimeout(timer);
      if (!on || held || reduced) return;
      timer = setTimeout(function () { show((i + 1) % states.length); loop(); }, 2800);
    }
    states.forEach(function (s, j) {
      s.addEventListener('pointerenter', function () { held = true; clearTimeout(timer); show(j); });
      s.addEventListener('focus', function () { held = true; clearTimeout(timer); show(j); });
    });
    row.addEventListener('pointerleave', function () { held = false; loop(); });
    row.addEventListener('focusout', function (e) { if (!row.contains(e.relatedTarget)) { held = false; loop(); } });
    new IntersectionObserver(function (es) { on = es[0].isIntersecting; if (on) loop(); else clearTimeout(timer); }, { threshold: 0.35 }).observe(row);
    show(0);
  });

  /* ---------------- formulas ----------------
     KaTeX comes from a CDN, so the page never waits for it: it opens, the box keeps its height, and the formula
     is drawn once the library is in. If that fails or takes over 4 s, the box shows the plain text from the HTML.
     The checksums stop the browser from running a file that was changed on the CDN; a new version needs new ones. */
  (function (boxes) {
    if (!boxes.length) return;
    var KATEX = 'https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min', parts = 0;
    var plain = boxes.map(function (el) { var s = el.textContent; el.textContent = ''; return s; });
    function text(el, i) { el.textContent = plain[i]; el.classList.add('is-raw'); }
    function fallback() { boxes.forEach(function (el, i) { if (!el.firstChild) text(el, i); }); }
    function draw() {
      if (++parts < 2) return;   // the styles and the script
      boxes.forEach(function (el, i) {
        el.classList.remove('is-raw');
        try { window.katex.render(el.getAttribute('data-tex'), el, { displayMode: true, throwOnError: false, output: 'html' }); } catch (e) { text(el, i); }
      });
    }
    var css = document.createElement('link'), js = document.createElement('script');
    css.rel = 'stylesheet'; css.href = KATEX + '.css'; js.src = KATEX + '.js';
    css.integrity = 'sha512-fHwaWebuwA7NSF5Qg/af4UeDx9XqUpYpOGgubo3yWu+b2IQR4UeQwbb42Ti7gVAjNtVoI/I9TEoYeu9omwcC6g==';
    js.integrity = 'sha512-LQNxIMR5rXv7o+b1l8+N1EZMfhG7iFZ9HhnbJkTp4zjNr5Wvst75AqUeFDxeRUa7l5vEDyUiAip//r+EFLLCyA==';
    [css, js].forEach(function (n) { n.crossOrigin = 'anonymous'; n.onload = draw; n.onerror = fallback; document.head.appendChild(n); });
    setTimeout(fallback, 4000);
  })($$('[data-tex]'));

  /* ---------------- cursor spotlight on KPI cards ---------------- */
  $$('[data-spot]').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  /* ---------------- count-ups ---------------- */
  $$('[data-countup]').forEach(function (el) {
    var target = parseFloat(el.getAttribute('data-countup'));
    var dp = parseInt(el.getAttribute('data-dp') || '0', 10);
    var pre = el.getAttribute('data-prefix') || '', suf = el.getAttribute('data-suffix') || '';
    function show(x) { el.textContent = (x < 0 ? '−' : '') + pre + C.fmt(Math.abs(x), dp) + suf; }
    show(target);
    if (reduced) return;
    function run() {
      target = parseFloat(el.getAttribute('data-countup'));
      var t0 = performance.now();
      (function step(now) {
        var k = Math.min(1, (now - t0) / 1400), e = 1 - Math.pow(1 - k, 3);
        show(target * e);
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }
    whenVisible(el, run);
    el.addEventListener('recount', run);
  });

  /* ---------------- track record: window, live figures, charts ---------------- */
  (function track() {
    if (!C.trackStart) return;
    var days = Math.max(1, Math.min(C.trackDays, Math.floor((Date.now() - C.trackStart) / DAY) + 1));
    var month = Math.min(6, Math.ceil(days / (C.trackDays / 6)));
    $$('[data-track="days"]').forEach(function (el) {
      if (el.hasAttribute('data-countup')) el.setAttribute('data-countup', days);
      el.textContent = days;
    });
    $$('[data-track="month"]').forEach(function (el) { el.textContent = month; });
    $$('[data-track="day-of"]').forEach(function (el) { el.textContent = 'Day ' + days + ' of ' + C.trackDays; });
    // hero timeline: elapsed days fill in, today's marker and dated events sit on the window
    var span = C.trackDays * DAY, k = Math.max(0, Math.min(1, (Date.now() - C.trackStart) / span));
    function pos(ms) { return Math.max(0, Math.min(100, (ms - C.trackStart) / span * 100)) + '%'; }
    $$('[data-track="clip"]').forEach(function (el) {
      var to = 'inset(0 ' + ((1 - k) * 100).toFixed(2) + '% 0 0)';
      if (reduced) { el.style.clipPath = to; return; }
      // observe the bar: a fully clipped element never reports as intersecting
      whenVisible(el.parentElement || el, function () { el.style.clipPath = to; });
    });
    $$('[data-track="today"]').forEach(function (el) {
      el.style.left = pos(Date.now());
    });
    $$('[data-tline] [data-date]').forEach(function (el) {
      var t = Date.parse(el.getAttribute('data-date') + 'T12:00:00Z');
      el.style.left = pos(t);
      if (t > Date.now()) el.hidden = true;
    });
    $$('[data-track="rebalance"]').forEach(function (el) {
      var s = C.trackSeries(), last = null;
      for (var i = s.length - 1; i >= 0; i--) if (s[i].rb) { last = s[i]; break; }
      var d = new Date((last ? last.t : Date.now()) + 17 * 60e3);
      el.textContent = String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ' UTC';
    });
  })();
  $$('[data-series]').forEach(function (cv) {
    // the full six-month view leaves only a sliver of data on a phone: start on 1M there
    var seg = cv.closest('.chart') && $('[data-series-seg]', cv.closest('.chart'));
    var view = seg && matchMedia('(max-width: 560px)').matches ? '1M' : 'ALL';
    if (seg) $$('button', seg).forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-value') === view)); });
    var chart = C.SeriesChart(cv, { kind: cv.getAttribute('data-series'), view: view });
    if (seg && C.segmented) C.segmented(seg, function (v) { chart.setView(v); });
  });

  /* ---------------- copy to clipboard ---------------- */
  $$('[data-copy]').forEach(function (btn) {
    var lab = $('[data-copy-label]', btn), orig = lab ? lab.textContent : '';
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      function done(ok) {
        btn.classList.toggle('is-done', ok);
        if (lab) lab.textContent = ok ? 'Copied' : 'Copy failed';
        setTimeout(function () { btn.classList.remove('is-done'); if (lab) lab.textContent = orig; }, 1400);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      else done(false);
    });
  });

  /* ---------------- portfolio: next note ---------------- */
  $$('[data-next-note]').forEach(function (el) {
    var due = Date.parse(el.getAttribute('data-next-note'));
    var out = $('[data-next-in]', el), label = $('span', el), now = new Date();
    if (!out || isNaN(due)) return;
    // notes come out at the end of a month: once the written date has passed, count to the next one
    if (due < now) {
      due = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0);
      if (label) label.textContent = new Date(due).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    }
    var d = Math.ceil((due - Date.now()) / DAY);
    out.textContent = d > 1 ? 'In ' + d + ' days' : d === 1 ? 'Tomorrow' : 'Publishing now';
  });

  /* ---------------- research note: contents + reading progress ---------------- */
  $$('[data-toc]').forEach(function (toc) {
    var links = $$('a[href^="#"]', toc);
    var secs = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); }).filter(Boolean);
    function set(id) { links.forEach(function (a) { if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); }); }
    var io = new IntersectionObserver(function () {
      // the last section whose top has passed the upper third of the viewport
      var cur = secs[0];
      secs.forEach(function (s) { if (s.getBoundingClientRect().top < window.innerHeight * 0.34) cur = s; });
      if (cur) set(cur.id);
    }, { rootMargin: '0px 0px -60% 0px', threshold: [0, 1] });
    secs.forEach(function (s) { io.observe(s); });
    window.addEventListener('scroll', function () {
      var cur = secs[0];
      secs.forEach(function (s) { if (s.getBoundingClientRect().top < window.innerHeight * 0.34) cur = s; });
      if (cur) set(cur.id);
    }, { passive: true });
  });
  $$('[data-progress]').forEach(function (bar) {
    var art = document.querySelector(bar.getAttribute('data-progress'));
    if (!art) return;
    function upd() {
      var r = art.getBoundingClientRect(), span = r.height - window.innerHeight * 0.6;
      var k = Math.max(0, Math.min(1, (-r.top + window.innerHeight * 0.2) / (span || 1)));
      bar.style.transform = 'scaleX(' + k + ')';
    }
    window.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', upd);
    upd();
  });

  /* ---------------- portfolio positions (demo connection) ----------------
     Front-end only: "Connect" switches to a sample wallet so the connected state
     can be reviewed. Replace with a real wallet connector (wagmi / RainbowKit). */
  $$('[data-positions]').forEach(function (root) {
    var empty = $('[data-pos-empty]', root), full = $('[data-pos-full]', root);
    var addrEls = $$('[data-pos-addr]'), connectBtns = $$('[data-pos-connect]');
    var disconnect = $$('[data-pos-disconnect]');
    var KEY = 'cherry-demo-wallet', ADDR = '0x3F9c…A91c';
    function set(on, animate) {
      empty.hidden = on; full.hidden = !on;
      root.classList.toggle('is-connected', on);
      C.walletOn = on;                                   // the deposit boxes in the hero open with it
      document.dispatchEvent(new CustomEvent('cherry:state'));
      addrEls.forEach(function (el) { el.textContent = on ? ADDR : ''; el.hidden = !on; });
      $$('[data-pos-off]').forEach(function (el) { el.hidden = on; });
      $$('[data-pos-on]').forEach(function (el) { el.hidden = !on; });
      $$('.nav__cta, .menu .btn').forEach(function (b) { b.textContent = on ? ADDR : 'Connect'; });
      try { on ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY); } catch (e) {}
      if (on && animate) $$('[data-countup]', full).forEach(function (el) { el.dispatchEvent(new CustomEvent('recount')); });
    }
    // the header button reads "Connect" here, so it connects too; once connected it opens the app
    connectBtns.concat($$('.nav__cta, .menu .btn')).forEach(function (b) {
      b.addEventListener('click', function (e) {
        if (root.classList.contains('is-connected')) return;
        e.preventDefault();
        if (b.getAttribute('aria-busy')) return;
        var orig = b.textContent;
        b.setAttribute('aria-busy', 'true');
        b.textContent = 'Connecting…';
        setTimeout(function () {
          b.removeAttribute('aria-busy');
          b.textContent = orig;
          set(true, true);
          var focus = $('[data-pos-focus]', full), hero = $('.phero');
          if (!focus) return;
          focus.focus({ preventScroll: true });
          // connected from the hero or the header: the boxes open in view, nothing scrolls away from them
          if (hero && hero.getBoundingClientRect().bottom > innerHeight * 0.5 && window.scrollY < innerHeight * 0.4) return;
          focus.scrollIntoView({ block: 'center' });
        }, 700);
      });
    });
    disconnect.forEach(function (b) { b.addEventListener('click', function () { set(false); }); });
    // withdraw: expands the fee breakdown for that row
    $$('[data-withdraw]', root).forEach(function (btn) {
      var row = btn.closest('tr'), detail = row && row.nextElementSibling;
      btn.addEventListener('click', function () {
        if (!detail) return;
        var open = detail.hidden;
        $$('[data-withdraw]', root).forEach(function (o) { o.setAttribute('aria-expanded', 'false'); var d = o.closest('tr').nextElementSibling; if (d) d.hidden = true; });
        detail.hidden = !open;
        btn.setAttribute('aria-expanded', String(open));
      });
    });
    var start = false;
    try { start = sessionStorage.getItem(KEY) === '1'; } catch (e) {}
    set(start, false);
  });
})();
