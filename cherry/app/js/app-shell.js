/*
 * Cherry app shell: navbar, footer, theme, wallet network, demo wallet
 * connection, modals, toasts, notice banners and the prototype states drawer.
 *
 * State lives in localStorage (per viewer, demo only). In the real app the
 * wallet / network come from the wallet connector (wagmi / RainbowKit) and
 * approval + pause flags from the contracts.
 */
(function () {
  'use strict';
  var C = window.Cherry, A = C.app;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var SITE = '../';                              // marketing site root (footer links)
  var KEY = 'cherry-app-state';
  var CHAINS = ['Ethereum', 'Arbitrum'];

  /* ---------- state ---------- */
  var defaults = { connected: true, positions: true, approved: true, stale: false, failTx: false, chain: 'Ethereum', theme: 'dark', filter: 'all' };
  var state = Object.assign({}, defaults);
  try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function set(patch, quiet) {
    Object.assign(state, patch); save();
    if (!quiet) document.dispatchEvent(new CustomEvent('cherry:state', { detail: patch }));
  }
  document.documentElement.setAttribute('data-theme', state.theme);

  /* ---------- icons ---------- */
  var I = {
    chev: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5l3-3"/></svg>',
    sun: '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1"/></svg>',
    moon: '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M13.2 10.1A5.6 5.6 0 0 1 5.9 2.8a5.6 5.6 0 1 0 7.3 7.3Z"/></svg>',
    x: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2 2 12"/></svg>',
    ext: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M5 2.5h6.5V9M11.5 2.5 3 11"/></svg>',
    arrow: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8.5 4l4 4-4 4"/></svg>',
    check: '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3.5 8.5 6.7 11.7 12.8 4.8"/></svg>',
    menu: '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 5h12"/><path d="M2 11h12"/></svg>'
  };

  /* ---------- navbar ---------- */
  var page = document.body.getAttribute('data-page');
  function navLinks(cls) {
    return [['dashboard', 'index.html', 'Dashboard'], ['strategies', 'strategies.html', 'Strategies'], ['portfolio', 'portfolio.html', 'Portfolio']]
      .map(function (l) { return '<a href="' + l[1] + '"' + (page === l[0] || (page === 'strategy' && l[0] === 'strategies') ? ' aria-current="page"' : '') + (cls ? ' class="' + cls + '"' : '') + '>' + l[2] + '</a>'; }).join('');
  }
  function walletHtml() {
    if (!state.connected) return '<button class="btn btn--primary btn--sm" type="button" data-connect>Connect wallet</button>';
    return '<div class="dd" data-dd><button class="chip wallet-btn" type="button" aria-haspopup="menu" aria-expanded="false" data-dd-btn><span class="chain-dot"></span><code>' + A.WALLET.short + '</code>' + I.chev + '</button>' +
      '<div class="dd__menu" role="menu"><p class="k dd__k">Connected to ' + state.chain + '</p>' +
      '<button class="dd__item" role="menuitem" type="button" data-copy-addr>Copy address</button>' +
      '<a class="dd__item" role="menuitem" href="#" data-explorer>View on explorer</a>' +
      '<a class="dd__item" role="menuitem" href="portfolio.html">My positions</a>' +
      '<div class="dd__sep"></div><button class="dd__item" role="menuitem" type="button" data-disconnect>Disconnect</button></div></div>';
  }
  function netHtml(extra) {
    return '<div class="dd dd--net' + (extra || '') + '" data-dd><button class="chip" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Network: ' + state.chain + '" data-dd-btn><span class="chain-dot chain-dot--' + state.chain + '"></span>' + state.chain + I.chev + '</button>' +
      '<div class="dd__menu" role="menu"><p class="k dd__k">Wallet network</p>' +
      CHAINS.map(function (c) { return '<button class="dd__item" role="menuitemradio" type="button" aria-checked="' + (c === state.chain) + '" data-chain="' + c + '"><span class="chain-dot chain-dot--' + c + '"></span>' + c + '</button>'; }).join('') + '</div></div>';
  }
  function themeHtml(extra) {
    return '<button class="chip icon-btn icon-btn--theme' + (extra || '') + '" type="button" data-theme-toggle aria-label="Switch to ' + (state.theme === 'dark' ? 'light' : 'dark') + ' theme">' + (state.theme === 'dark' ? I.sun : I.moon) + '</button>';
  }
  function renderNav() {
    var el = $('[data-app-nav]');
    if (!el) return;
    el.className = 'anav';
    el.innerHTML = '<div class="anav__in">' +
      '<a class="brand" href="index.html" aria-label="Cherry app, dashboard">' + C.LOGO + '</a>' +
      '<nav class="anav__links" aria-label="App">' + navLinks() + '</nav>' +
      '<div class="anav__tools">' + netHtml() + themeHtml() + walletHtml() +
      '<button class="chip icon-btn anav__toggle" type="button" aria-expanded="false" aria-controls="amenu" aria-label="Open menu" data-menu-toggle>' + I.menu + '</button></div></div>';
    var menu = $('#amenu');
    if (!menu) { menu = document.createElement('div'); menu.id = 'amenu'; menu.className = 'amenu'; menu.hidden = true; el.after(menu); }
    menu.innerHTML = navLinks() + '<div class="amenu__row">' + netHtml() + themeHtml() + '</div>';
    wireNav(el); wireNav(menu);
  }
  function closeDropdowns(except) {
    $$('[data-dd]').forEach(function (d) { if (d !== except) { d.classList.remove('is-open'); var b = $('[data-dd-btn]', d); if (b) b.setAttribute('aria-expanded', 'false'); } });
  }
  function wireNav(root) {
    $$('[data-dd]', root).forEach(function (dd) {
      var btn = $('[data-dd-btn]', dd);
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = !dd.classList.contains('is-open');
        closeDropdowns(dd);
        dd.classList.toggle('is-open', open); btn.setAttribute('aria-expanded', String(open));
        if (open) { var first = $('.dd__item', dd); if (first) first.focus(); }
      });
    });
    $$('[data-chain]', root).forEach(function (b) {
      b.addEventListener('click', function () { set({ chain: b.getAttribute('data-chain') }); renderNav(); toast('Wallet switched to ' + state.chain); });
    });
    $$('[data-theme-toggle]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        set({ theme: state.theme === 'dark' ? 'light' : 'dark' }, true);
        document.documentElement.setAttribute('data-theme', state.theme);
        document.dispatchEvent(new CustomEvent('cherry:theme'));
        renderNav();
      });
    });
    $$('[data-connect]', root).forEach(function (b) { b.addEventListener('click', openConnect); });
    $$('[data-disconnect]', root).forEach(function (b) { b.addEventListener('click', function () { set({ connected: false }); renderNav(); toast('Wallet disconnected'); }); });
    $$('[data-copy-addr]', root).forEach(function (b) {
      b.addEventListener('click', function () {
        closeDropdowns();
        if (navigator.clipboard) navigator.clipboard.writeText(A.WALLET.address).then(function () { toast('Address copied'); }, function () { toast('Copy failed', true); });
      });
    });
    var t = $('[data-menu-toggle]', root);
    if (t) t.addEventListener('click', function () {
      var m = $('#amenu'), open = m.hidden;
      m.hidden = !open; t.setAttribute('aria-expanded', String(open)); t.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
  }
  document.addEventListener('click', function () { closeDropdowns(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeDropdowns(); closeModal(); } });

  /* ---------- footer ---------- */
  function renderFoot() {
    var el = $('[data-app-foot]');
    if (!el) return;
    el.className = 'afoot';
    el.innerHTML = '<div class="wrap afoot__in"><a href="' + SITE + 'index.html" class="brand" aria-label="Cherry on Finance website">' + C.LOGO + '</a>' +
      '<nav aria-label="Legal">' +
      '<a href="' + SITE + 'methodology.html">Methodology</a><a href="' + SITE + 'risk.html">Risk disclosure</a><a href="' + SITE + 'terms.html">Terms</a><a href="' + SITE + 'privacy.html">Privacy</a></nav>' +
      '<div class="afoot__end"><p class="afoot__copy">&copy; 2026 Cherry on Finance. All rights reserved. Prototype: figures and wallet are sample data.</p></div></div>';
  }

  /* ---------- modal ---------- */
  var modalEl = null, lastFocus = null;
  function openModal(html, opts) {
    closeModal(true);
    opts = opts || {};
    lastFocus = document.activeElement;
    modalEl = document.createElement('div');
    modalEl.className = 'modal';
    modalEl.innerHTML = '<div class="modal__bg" data-close></div><div class="modal__box" role="dialog" aria-modal="true" aria-labelledby="modal-title" style="--mw:' + (opts.width || 460) + 'px">' + html + '</div>';
    document.body.appendChild(modalEl);
    document.body.style.overflow = 'hidden';
    modalEl.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeModal(); });
    var f = $('[data-autofocus]', modalEl) || $('button, input, a', $('.modal__box', modalEl));
    if (f) f.focus();
    return $('.modal__box', modalEl);
  }
  function closeModal(silent) {
    if (!modalEl) return;
    modalEl.remove(); modalEl = null;
    document.body.style.overflow = '';
    if (!silent && lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function modalHead(title) { return '<div class="modal__head"><h2 id="modal-title">' + title + '</h2><button class="modal__x" type="button" aria-label="Close" data-close>' + I.x + '</button></div>'; }

  /* ---------- connect wallet ---------- */
  var WALLETS = [['MetaMask', 'MM'], ['WalletConnect', 'WC'], ['Coinbase Wallet', 'CB'], ['Rabby', 'RB']];
  function openConnect() {
    closeDropdowns();
    var box = openModal(modalHead('Connect a wallet') + '<div class="modal__body" data-connect-body></div>', { width: 440 });
    showList();
    function body() { return $('[data-connect-body]', box); }
    function showList() {
      body().innerHTML = '<div class="wallets">' + WALLETS.map(function (w, i) {
        return '<button type="button" data-wallet="' + w[0] + '"' + (i ? '' : ' data-autofocus') + '><span class="wallet-ico" aria-hidden="true"><code style="position:absolute;inset:0;display:grid;place-items:center;font-family:var(--mono);font-size:11px;color:var(--muted)">' + w[1] + '</code></span>' + w[0] + '<span>' + (i === 1 ? 'QR' : 'Browser') + '</span></button>';
      }).join('') + '</div><p class="modal__foot">By connecting, you agree to the <a href="' + SITE + 'terms.html">Terms</a> and <a href="' + SITE + 'privacy.html">Privacy Policy</a>. Access is limited to approved wallets during the private pilot.</p>';
      $$('[data-wallet]', body()).forEach(function (b) { b.addEventListener('click', function () { connecting(b.getAttribute('data-wallet')); }); });
      var f = $('[data-wallet]', body()); if (f) f.focus();
    }
    function connecting(name) {
      body().innerHTML = '<div class="state"><span class="spinner" aria-hidden="true"></span><h3>Opening ' + name + '</h3><p>Confirm the connection in your wallet.</p><button class="link link--muted" type="button" data-cancel>Cancel</button></div>';
      var timer = setTimeout(function () {
        if (state.failTx) return rejected(name);
        set({ connected: true });
        closeModal(); renderNav();
        toast('Connected: ' + A.WALLET.short);
      }, 1500);
      $('[data-cancel]', body()).addEventListener('click', function () { clearTimeout(timer); showList(); });
    }
    function rejected(name) {
      body().innerHTML = '<div class="state"><span class="state__ico state__ico--err" aria-hidden="true">!</span><h3>Connection rejected</h3><p>The request was rejected in ' + name + '. Nothing was connected.</p><div class="btn-row" style="width:100%"><button class="btn btn--outline" type="button" data-back>Back</button><button class="btn btn--primary" type="button" data-retry>Try again</button></div></div>';
      $('[data-back]', body()).addEventListener('click', showList);
      $('[data-retry]', body()).addEventListener('click', function () { connecting(name); });
    }
  }

  /* ---------- toast ---------- */
  function toast(msg, err) {
    var wrap = $('.toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toasts'; wrap.setAttribute('role', 'status'); wrap.setAttribute('aria-live', 'polite'); document.body.appendChild(wrap); }
    var t = document.createElement('div'); t.className = 'toast' + (err ? ' toast--err' : ''); t.textContent = msg;
    wrap.appendChild(t);
    setTimeout(function () { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(function () { t.remove(); }, 320); }, 2600);
  }

  /* ---------- notices ---------- */
  // ctx: { instance } on the detail page; otherwise global notices for the current network filter
  function notices(ctx) {
    ctx = ctx || {};
    var out = [];
    if (ctx.instance && state.connected && state.chain !== ctx.instance.chain) {
      out.push({ warn: true, t: '<b>Wrong network.</b> Your wallet is on ' + state.chain + '; this vault is on ' + ctx.instance.chain + '.', action: '<button class="btn btn--outline btn--sm" type="button" data-switch="' + ctx.instance.chain + '">Switch to ' + ctx.instance.chain + '</button>' });
    }
    if (state.connected && !state.approved) out.push({ warn: true, t: '<b>Wallet not approved.</b> Only approved wallets can deposit during the private pilot.', action: '<a class="link" href="' + SITE + 'index.html#access">Request access ' + I.arrow + '</a>' });
    var paused = A.INSTANCES.filter(function (i) { return i.paused && (!ctx.instance || ctx.instance.id === i.id) && (!ctx.chain || ctx.chain === 'all' || ctx.chain === i.chain); });
    paused.forEach(function (i) {
      out.push({ warn: !!ctx.instance, live: true, t: (ctx.instance ? '<b>Deposits and withdrawals are paused</b>' : '<b>' + A.strategy(i.strategy).name + ', ' + i.pair + ' on ' + i.chain + ':</b> deposits and withdrawals are paused') + ' while the hedge is open.', action: ctx.instance ? '' : '<a class="link link--muted" href="strategy.html?i=' + i.id + '">Open vault ' + I.arrow + '</a>' });
    });
    if (state.stale) out.push({ warn: true, t: '<b>Price feed stale.</b> The last price update is over 30 minutes old. Values may be out of date; new deposits are held until it refreshes.' });
    return out;
  }
  function renderNotices(el, ctx) {
    if (!el) return;
    var list = notices(ctx);
    el.hidden = !list.length;
    el.innerHTML = list.map(function (n) {
      return '<div class="notice' + (n.warn ? ' notice--warn' : '') + (n.live ? ' notice--live' : '') + '" role="' + (n.warn ? 'alert' : 'status') + '"><span class="notice__m" aria-hidden="true"></span><p class="notice__t">' + n.t + '</p>' + (n.action || '') + '</div>';
    }).join('');
    $$('[data-switch]', el).forEach(function (b) { b.addEventListener('click', function () { set({ chain: b.getAttribute('data-switch') }); renderNav(); toast('Wallet switched to ' + state.chain); }); });
  }

  /* ---------- prototype states drawer ---------- */
  function renderProto() {
    var el = document.createElement('div');
    el.className = 'proto';
    el.innerHTML = '<div class="proto__panel" id="proto-panel" hidden><p>Switch a state to see how the screens react.</p>' +
      [['connected', 'Wallet connected'], ['positions', 'Wallet has positions'], ['approved', 'Wallet approved'], ['stale', 'Price feed stale'], ['failTx', 'Fail transactions']]
        .map(function (s) { return '<label class="sw"><span>' + s[1] + '</span><input type="checkbox" data-proto="' + s[0] + '"' + (state[s[0]] ? ' checked' : '') + '></label>'; }).join('') +
      '</div><button class="proto__btn" type="button" aria-expanded="false" aria-controls="proto-panel">Prototype states' + I.chev + '</button>';
    ($('.afoot__end') || document.body).appendChild(el);   // in the footer, so it never covers a screen
    var btn = $('.proto__btn', el), panel = $('.proto__panel', el);
    function show(on) { panel.hidden = !on; btn.setAttribute('aria-expanded', String(on)); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); show(panel.hidden); });
    document.addEventListener('click', function () { show(false); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { show(false); btn.focus(); } });
    panel.addEventListener('click', function (e) { e.stopPropagation(); });
    $$('[data-proto]', el).forEach(function (i) {
      i.addEventListener('change', function () { var p = {}; p[i.getAttribute('data-proto')] = i.checked; set(p); renderNav(); });
    });
    document.addEventListener('cherry:state', function () { $$('[data-proto]', el).forEach(function (i) { i.checked = !!state[i.getAttribute('data-proto')]; }); });
  }

  /* ---------- segmented control (same behaviour as the site) ---------- */
  function segmented(el, onChange) {
    var btns = $$('button', el), thumb = $('.seg__thumb', el);
    function current() { return btns.filter(function (b) { return b.getAttribute('aria-checked') === 'true'; })[0] || btns[0]; }
    function place() { var b = current(); thumb.style.width = b.offsetWidth + 'px'; thumb.style.transform = 'translateX(' + b.offsetLeft + 'px)'; }
    function select(b, focus) {
      btns.forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); x.tabIndex = x === b ? 0 : -1; });
      place(); if (focus) b.focus();
      onChange(b.getAttribute('data-value'));
    }
    btns.forEach(function (b) { b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1; b.addEventListener('click', function () { select(b); }); });
    el.addEventListener('keydown', function (e) {
      var i = btns.indexOf(document.activeElement); if (i < 0) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); select(btns[(i + 1) % btns.length], true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); select(btns[(i - 1 + btns.length) % btns.length], true); }
    });
    new ResizeObserver(place).observe(el);
    if (document.fonts) document.fonts.ready.then(place);
    place();
  }
  function segHtml(name, options, value, label) {
    return '<div class="seg" role="radiogroup" aria-label="' + label + '" data-seg="' + name + '"><span class="seg__thumb" aria-hidden="true"></span>' +
      options.map(function (o) { return '<button type="button" role="radio" aria-checked="' + (o[0] === value) + '" data-value="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
  }

  renderNav(); renderFoot(); renderProto();
  document.documentElement.classList.remove('no-js');

  C.shell = {
    state: state, set: set, I: I, SITE: SITE,
    openModal: openModal, closeModal: closeModal, modalHead: modalHead, openConnect: openConnect,
    toast: toast, renderNotices: renderNotices, renderNav: renderNav,
    segmented: segmented, segHtml: segHtml, $: $, $$: $$
  };
})();
