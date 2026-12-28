/*
 * Page wiring: nav, hero cherry + controls, approach diagram, KPI counters,
 * strategy charts, banner, CTA form, reveals, footer texture.
 */
(function () {
  'use strict';
  var C = window.Cherry;
  document.documentElement.classList.remove('no-js');
  document.documentElement.classList.add('js-ok');

  // both access forms send through here; the address is accessForm in js/links.js
  C.accessDemo = !(window.CherryLinks && window.CherryLinks.accessForm);
  C.sendAccess = function (data) {
    if (C.accessDemo) return Promise.resolve();
    return fetch(window.CherryLinks.accessForm, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); });
  };
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function onVisible(el, fn, margin) {
    var io = new IntersectionObserver(function (es) { fn(es[0].isIntersecting); }, { rootMargin: margin || '0px' });
    io.observe(el);
    return io;
  }
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs) { var e = document.createElementNS(SVGNS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }

  /* ---------------- nav ---------------- */
  var nav = $('[data-nav]');
  var sentinel = document.createElement('div');
  sentinel.setAttribute('aria-hidden', 'true');
  sentinel.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:24px;pointer-events:none;';
  document.body.prepend(sentinel);
  var atTop = true;
  var toggle = $('[data-menu-toggle]'), menu = $('[data-menu]');
  function syncNav() { nav.classList.toggle('is-scrolled', !atTop || toggle.getAttribute('aria-expanded') === 'true'); }
  onVisible(sentinel, function (v) { atTop = v; syncNav(); });
  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    $('.sr-only', toggle).textContent = open ? 'Close menu' : 'Open menu';
    menu.hidden = !open;
    syncNav();
  }
  toggle.addEventListener('click', function () { setMenu(toggle.getAttribute('aria-expanded') !== 'true'); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); toggle.focus(); } });

  /* ---------------- hero (home only) ---------------- */
  var frame = $('[data-hero-frame]');
  var spacer = $('[data-hero-spacer]');
  var mq = matchMedia('(max-width: 900px)');
  var hero = null;
  if (frame) {
    C.Grid($('[data-grid]', frame), { eventTarget: frame, cell: 22 });
    function heroLayout() {
      if (mq.matches) {
        var H = frame.clientHeight || 1, top = spacer.offsetTop, h = spacer.offsetHeight;
        return { cx: 0.5, cy: (top + h * 0.5) / H, size: (h / H) * 0.94, maxWidth: 0.94, line: 10.5, avoid: false };
      }
      // anchored to the centre of the frame; it overlaps "behind the range." from above
      // on small laptops it steps aside for the copy on the right
      var tight = Math.max(0, Math.min(1, (1180 - frame.clientWidth) / 160));
      return { cx: 0.5 - 0.07 * tight, cy: 0.5, size: 0.64, maxWidth: 0.5 - 0.04 * tight, line: 12.5, avoid: textBoxes() };
    }
    // copy the orbiting digits should not cross, in frame px
    function textBoxes() {
      var f = frame.getBoundingClientRect();
      return $$('.hero__pitch p, .hero__pitch .btn', frame).map(function (e) {
        var r = e.getBoundingClientRect();
        return [r.left - f.left, r.top - f.top, r.right - f.left, r.bottom - f.top];
      });
    }
    var withLoader = !!(C.Loader && C.Loader.active);
    hero = C.GlyphCherry($('[data-cherry]', frame), { palette: 'hero', eventTarget: frame, seed: 11, intro: !withLoader, assemble: withLoader, layout: heroLayout, fonts: ['400 40px "Montserrat"', '400 16px "Instrument Sans"', '500 16px "Instrument Sans"', '600 16px "Instrument Sans"'] });
    if (withLoader) C.Loader.attach(hero, $('[data-cherry]', frame));
    var relayT = 0;
    window.addEventListener('resize', function () { clearTimeout(relayT); relayT = setTimeout(function () { hero.setLayout(heroLayout()); }, 160); });
    mq.addEventListener('change', function () { hero.setLayout(heroLayout()); });
  }

  $$('.reveal-hero').forEach(function (el, i) { el.style.setProperty('--d', (0.3 + i * 0.12) + 's'); });
  // with the intro loader, the hero copy waits until the curtain starts lifting
  function markLoaded() { requestAnimationFrame(function () { requestAnimationFrame(function () { document.body.classList.add('is-loaded'); }); }); }
  // and after a page transition it waits until the new page is landing (inline script in <head>)
  if (C.Loader && C.Loader.active) C.Loader.onReveal(markLoaded);
  else (window.__arrive || Promise.resolve()).then(markLoaded);

  // segmented controls (radio groups with a sliding thumb)
  // opts.toggle: a click anywhere on the control flips to the next option
  function segmented(el, onChange, opts) {
    var btns = $$('button', el), thumb = $('.seg__thumb', el);
    var toggle = opts && opts.toggle;
    function current() { return btns.filter(function (b) { return b.getAttribute('aria-checked') === 'true'; })[0] || btns[0]; }
    function place() {
      var b = current();
      thumb.style.width = b.offsetWidth + 'px';
      thumb.style.transform = 'translateX(' + b.offsetLeft + 'px)';
    }
    function select(b, focus) {
      btns.forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
      place();
      if (focus) b.focus();
      onChange(b.getAttribute('data-value'));
    }
    btns.forEach(function (b) {
      b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
      if (!toggle) b.addEventListener('click', function () { select(b); });
    });
    if (toggle) {
      el.style.cursor = 'pointer';
      el.addEventListener('click', function () {
        var i = btns.indexOf(current());
        select(btns[(i + 1) % btns.length], document.activeElement && el.contains(document.activeElement));
      });
    }
    el.addEventListener('keydown', function (e) {
      var i = btns.indexOf(document.activeElement);
      if (i < 0) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); select(btns[(i + 1) % btns.length], true); }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); select(btns[(i - 1 + btns.length) % btns.length], true); }
    });
    new ResizeObserver(place).observe(el);
    if (document.fonts) document.fonts.ready.then(place);
    place();
  }
  C.segmented = segmented;
  if (hero) segmented($('[data-seg="mode"]'), function (v) { hero.setMode(v); }, { toggle: true });

  /* ---------------- approach diagram ---------------- */
  var approachEl = $('[data-approach]');
  if (approachEl) C.Approach(approachEl);

  /* ---------------- glyph marks (integrations, steps, note covers) ---------------- */
  $$('[data-intg]').forEach(function (el) { C.GlyphMark(el); });
  if (C.GlyphScene) $$('[data-scene]').forEach(function (cv) { C.GlyphScene(cv, cv.closest('.pain') || cv); });

  /* ---------------- line-art draw-on ---------------- */
  $$('.draw').forEach(function (el) { el.setAttribute('pathLength', '1'); });

  /* ---------------- headings: word by word, blur and slide in (js/word-reveal.js) ---------------- */
  // before reveals() below: headings inside a .reveal block listen for its 'reveal' event
  if (window.WordReveal) WordReveal.auto();

  /* ---------------- reveals ---------------- */
  var revealIO = null;
  (function reveals() {
    var els = $$('.reveal');
    els.forEach(function (el) {
      var sib = el.parentElement ? $$(':scope > .reveal', el.parentElement) : [el];
      var i = sib.indexOf(el);
      if (i > 0) el.style.setProperty('--d', (i * 0.08) + 's');
    });
    if (reduced) { els.forEach(function (el) { el.classList.add('is-in'); el.dispatchEvent(new CustomEvent('reveal')); }); return; }
    revealIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        e.target.dispatchEvent(new CustomEvent('reveal'));
        revealIO.unobserve(e.target);
      });
    }, { threshold: 0.16, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (el) { revealIO.observe(el); });
  })();

  /* ---------------- KPI cards ---------------- */
  (function kpis() {
    // shared gradient for spark areas
    var defs = svgEl('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' });
    defs.innerHTML = '<defs><linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e3243f" stop-opacity=".32"/><stop offset="1" stop-color="#e3243f" stop-opacity="0"/></linearGradient></defs>';
    document.body.appendChild(defs);

    function series(kind) {
      var r = C.rng(kind.length * 97 + 13), n = 60, v = [], x = 0, i;
      for (i = 0; i < n; i++) {
        if (kind === 'aum') x += 0.8 + C.gauss(r) * 0.9 + i * 0.02;
        else if (kind === 'yield') x = 24 + Math.sin(i / 6) * 2.2 + C.gauss(r) * 0.9;
        else if (kind === 'sharpe') x += 0.04 + C.gauss(r) * 0.05;
        else { // drawdown: underwater curve, worst point -4.12
          var dip = -4.12 * Math.exp(-Math.pow((i - 38) / 6, 2)) - 1.6 * Math.exp(-Math.pow((i - 14) / 4, 2));
          x = Math.min(0, dip + C.gauss(r) * 0.12);
        }
        v.push(x);
      }
      return v;
    }
    $$('[data-kpi]').forEach(function (card) {
      var kind = card.getAttribute('data-kpi'), svg = $('.kpi__spark', card), v = series(kind);
      var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
      if (kind === 'drawdown') hi = 0;
      var W = 200, H = 48, pad = 4;
      function y(val) { return pad + (1 - (val - lo) / ((hi - lo) || 1)) * (H - pad * 2); }
      var d = '';
      v.forEach(function (val, i) { d += (i ? 'L' : 'M') + (i / (v.length - 1) * W).toFixed(1) + ' ' + y(val).toFixed(1); });
      if (kind === 'drawdown') {
        svg.appendChild(svgEl('line', { class: 'zero', x1: 0, x2: W, y1: y(0), y2: y(0) }));
        svg.appendChild(svgEl('path', { class: 'area', d: d + 'L' + W + ' ' + y(0) + 'L0 ' + y(0) + 'Z' }));
      } else {
        svg.appendChild(svgEl('path', { class: 'area', d: d + 'L' + W + ' ' + H + 'L0 ' + H + 'Z' }));
      }
      var line = svgEl('path', { class: 'line draw', d: d, pathLength: 1 });
      svg.appendChild(line);

      // cursor spotlight
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });

      // count up on reveal
      var valEl = $('.kpi__value', card);
      var target = parseFloat(valEl.getAttribute('data-count'));
      var dp = parseInt(valEl.getAttribute('data-dp') || '0', 10);
      var pre = valEl.getAttribute('data-prefix') || '', suf = valEl.getAttribute('data-suffix') || '';
      function show(x) { valEl.textContent = (x < 0 ? '-' : '') + pre + C.fmt(Math.abs(x), dp) + suf; }
      card.addEventListener('reveal', function () {
        if (reduced) { show(target); return; }
        var t0 = performance.now();
        show(0);
        (function step(now) {
          var k = Math.min(1, (now - t0) / 1600), e = 1 - Math.pow(1 - k, 3);
          show(target * e);
          if (k < 1) requestAnimationFrame(step);
        })(t0);
      }, { once: true });
    });
  })();

  /* ---------------- strategy charts ---------------- */
  (function strategies() {
    $$('[data-strat]').forEach(function (card) {
      var box = $('[data-chart]', card);
      var r = C.rng(parseInt(card.getAttribute('data-seed'), 10));
      var drift = parseFloat(card.getAttribute('data-drift')), vol = parseFloat(card.getAttribute('data-vol'));
      var n = 90, v = [0], i;
      for (i = 1; i < n; i++) v.push(v[i - 1] + (drift + C.gauss(r) * vol) * 100);
      var lo = Math.min(0, Math.min.apply(null, v)), hi = Math.max.apply(null, v);
      var W = 300, H = 120;
      function y(val) { return 8 + (1 - (val - lo) / ((hi - lo) || 1)) * (H - 16); }
      var d = '';
      v.forEach(function (val, k) { d += (k ? 'L' : 'M') + (k / (n - 1) * W).toFixed(1) + ' ' + y(val).toFixed(1); });
      var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
      [30, 60, 90].forEach(function (gy) { svg.appendChild(svgEl('line', { class: 'grid', x1: 0, x2: W, y1: gy, y2: gy })); });
      svg.appendChild(svgEl('path', { class: 'area', d: d + 'L' + W + ' ' + H + 'L0 ' + H + 'Z' }));
      svg.appendChild(svgEl('path', { class: 'line draw', d: d, pathLength: 1 }));
      box.appendChild(svg);
      var cross = document.createElement('span'); cross.className = 'strat__cross';
      var dot = document.createElement('span'); dot.className = 'strat__dot';
      var tip = document.createElement('span'); tip.className = 'strat__tip';
      box.appendChild(cross); box.appendChild(dot); box.appendChild(tip);
      box.setAttribute('role', 'img');
      box.setAttribute('aria-label', 'Illustrative cumulative return over 90 days, ending at ' + C.pct(v[n - 1]));

      function at(clientX) {
        var rect = box.getBoundingClientRect();
        var k = Math.round(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * (n - 1));
        var px = k / (n - 1) * rect.width, py = y(v[k]) / H * rect.height;
        cross.style.transform = 'translateX(' + px + 'px)';
        dot.style.left = px + 'px'; dot.style.top = py + 'px';
        tip.style.left = Math.max(40, Math.min(rect.width - 40, px)) + 'px';
        tip.style.top = (py - 10) + 'px';
        tip.textContent = 'D' + String(k + 1).padStart(2, '0') + '  ' + C.pct(v[k]);
      }
      box.addEventListener('pointerenter', function (e) { box.classList.add('is-hover'); at(e.clientX); });
      box.addEventListener('pointermove', function (e) { at(e.clientX); });
      box.addEventListener('pointerleave', function () { box.classList.remove('is-hover'); });
    });
  })();

  /* ---------------- security banner: contract bytes ---------------- */
  (function hex() {
    var el = $('[data-hex]');
    if (!el) return;
    var r = C.rng(808), lines = [];
    for (var i = 0; i < 9; i++) {
      var s = '';
      while (s.length < 240) {
        var roll = r();
        s += (roll < 0.5 ? C.fragments.address(r) : roll < 0.8 ? '0x' + C.fragments.hex(r, 24) : 'PUSH1 0x' + C.fragments.hex(r, 2) + ' MSTORE') + '   ';
      }
      lines.push(s + s);
    }
    el.textContent = '';
    lines.forEach(function (l, k) { if (k) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(l)); });
  })();

  /* ---------------- outside links: addresses live in js/links.js ---------------- */
  (function links() {
    var L = window.CherryLinks || {};
    $$('[data-link]').forEach(function (a) {
      var url = L[a.getAttribute('data-link')];
      if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; }
      else { a.removeAttribute('href'); a.classList.add('is-soon'); a.setAttribute('aria-disabled', 'true'); }
    });
    // every address of a group is still missing: the group says so once
    $$('.foot__cols nav, [data-soon-group]').forEach(function (g) {
      var a = $$('a[data-link]', g), other = $$('a:not([data-link])', g);
      if (a.length > 1 && (g.hasAttribute('data-soon-group') || !other.length) && a.every(function (x) { return x.classList.contains('is-soon'); })) g.classList.add('is-soon-all');
    });
  })();

  /* ---------------- final CTA ---------------- */
  (function cta() {
    var wrap = $('[data-cta]');
    if (!wrap) return;
    var open = $('[data-cta-open]', wrap), form = $('[data-form]', wrap);
    var input = $('input[type="email"]', form), msg = $('[data-form-msg]', form);
    open.addEventListener('click', function () {
      open.hidden = true;
      open.setAttribute('aria-expanded', 'true');
      form.hidden = false;
      input.focus();
    });
    input.addEventListener('input', function () { form.classList.remove('is-error'); if (!form.classList.contains('is-ok')) msg.textContent = ''; });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var val = input.value.trim();
      form.classList.remove('is-ok', 'is-error');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) {
        form.classList.add('is-error');
        msg.textContent = val ? 'That email looks incomplete. Check it and try again.' : 'Enter your work email to continue.';
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      input.removeAttribute('aria-invalid');
      if (form.classList.contains('is-busy')) return;
      form.classList.add('is-busy');
      msg.textContent = 'Sending…';
      Promise.all([C.sendAccess({ email: val }), new Promise(function (r) { setTimeout(r, 800); })]).then(function () {
        form.classList.remove('is-busy');
        form.classList.add('is-ok');
        msg.textContent = 'Request received. We will reach out to ' + val + '. ';
        var more = document.createElement('a');
        more.className = 'form__more'; more.href = 'access.html'; more.textContent = 'Add entity details';
        msg.appendChild(more);
        if (C.accessDemo) { var demo = document.createElement('small'); demo.textContent = 'Demo: this form is not connected yet, nothing was sent.'; msg.appendChild(demo); }
        input.value = '';
        try { sessionStorage.setItem('cherry-access-email', val); } catch (err) {}   // access.html fills it in
        form.dispatchEvent(new CustomEvent('cherry:sent'));
      }, function () {
        form.classList.remove('is-busy');
        form.classList.add('is-error');
        msg.textContent = 'The request did not go through. Check the connection and try again.';
      });
    });
  })();

  /* ---------------- closing part: tape and ring around the CTA, footer wordmark (js/glyph-outro.js) ---------------- */
  if (C.GlyphCta) $$('[data-field]').forEach(function (cv) { C.GlyphCta(cv, cv.closest('.cta')); });
  if (C.GlyphWordmark) $$('[data-wordmark]').forEach(function (cv) { C.GlyphWordmark(cv, cv.closest('.foot')); });
})();
