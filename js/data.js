/*
 * Cherry on Finance: on-chain fragments + simulated live feed.
 *
 * Every glyph on the page comes from here: pool pairs, prices, liquidity
 * ranges, ticks, fee tiers, volatility indices, vault addresses, hashes and
 * rates. Prices are SIMULATED placeholders (random walk around a seed value).
 * To go live, replace `feed.tick()` with your indexer / websocket and keep
 * calling the listeners with the same payload shape.
 */
(function () {
  'use strict';
  var C = (window.Cherry = window.Cherry || {});

  /* ---------- deterministic randomness ---------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    var u = 1 - r(), v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function pick(r, arr) { return arr[(r() * arr.length) | 0]; }

  /* ---------- formatting ---------- */
  var nf = {};
  function fmt(n, dp) {
    var f = nf[dp] || (nf[dp] = new Intl.NumberFormat('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
    return f.format(n);
  }
  function pct(n) { return (n >= 0 ? '+' : '-') + Math.abs(n).toFixed(2) + '%'; }

  var HEX = '0123456789abcdef';
  function hex(r, n) { var s = ''; for (var i = 0; i < n; i++) s += HEX[(r() * 16) | 0]; return s; }
  function mixedCase(r, s) {
    var o = '';
    for (var i = 0; i < s.length; i++) { var ch = s[i]; o += ch >= 'a' && r() > 0.5 ? ch.toUpperCase() : ch; }
    return o;
  }
  function address(r) { return '0x' + mixedCase(r, hex(r, 40)); }
  function shortHex(h, head, tail) { return h.slice(0, 2 + head) + '…' + h.slice(h.length - tail); }

  /* ---------- pools + volatility indices ---------- */
  function M(sym, kind, price, dp, vol, fee, chain, liq) {
    return { sym: sym, kind: kind, price: price, open: price, dp: dp, vol: vol, fee: fee || 0, chain: chain || '', liq: liq || 0, hist: [], hi: price, lo: price };
  }
  var markets = [
    M('ETH/USDC', 'pool', 3182.07, 2, 0.0011, 0.0005, 'Arbitrum', 184.2),
    M('WBTC/ETH', 'pool', 20.1834, 4, 0.0008, 0.003, 'Mainnet', 96.4),
    M('USDC/USDT', 'pool', 1.0001, 4, 0.00004, 0.0001, 'Mainnet', 412.8),
    M('cbBTC/USDC', 'pool', 64213.5, 2, 0.001, 0.0005, 'Base', 71.9),
    M('wstETH/ETH', 'pool', 1.1824, 4, 0.00006, 0.0001, 'Mainnet', 238.5),
    M('ARB/USDC', 'pool', 0.7142, 4, 0.0016, 0.003, 'Arbitrum', 22.6),
    M('OP/USDC', 'pool', 1.842, 4, 0.0015, 0.003, 'Optimism', 18.3),
    M('AERO/USDC', 'pool', 1.214, 4, 0.0019, 0.003, 'Base', 14.7),
    M('ETH IV', 'index', 54.2, 1, 0.003),
    M('BTC IV', 'index', 48.7, 1, 0.003)
  ];
  var bySym = {};
  markets.forEach(function (m, i) { m.idx = i; bySym[m.sym] = m; });
  var pools = markets.filter(function (m) { return m.kind === 'pool'; });

  // seed a plausible history ending at the current price
  (function seedHistory() {
    var r = rng(20261001);
    markets.forEach(function (m) {
      var p = m.price, pts = [p];
      for (var i = 1; i < 48; i++) { p = p / Math.exp(m.vol * 2.2 * gauss(r) + m.vol * 0.25); pts.push(p); }
      pts.reverse();
      m.hist = pts;
      m.open = pts[0];
      m.hi = Math.max.apply(null, pts);
      m.lo = Math.min.apply(null, pts);
    });
  })();

  // half-width of the managed range, as a fraction of price (wider when vol is higher)
  function rangeHalf(m) { return Math.max(0.0012, m.vol * 60); }
  function quote(m, k) {
    switch (k) {
      case 'price': return fmt(m.price, m.dp);
      case 'chg': return pct((m.price / m.open - 1) * 100);
      case 'range': var h = rangeHalf(m); return fmt(m.price * (1 - h), m.dp) + '-' + fmt(m.price * (1 + h), m.dp);
      case 'tick': return fmt(Math.floor(Math.log(m.price) / Math.log(1.0001)), 0);
      case 'fee': return (m.fee * 100).toFixed(2) + '%';
      case 'liq': return '$' + m.liq.toFixed(1) + 'M';
      case 'hi': return fmt(m.hi, m.dp);
      case 'lo': return fmt(m.lo, m.dp);
    }
    return '';
  }

  /* ---------- live feed (simulated) ---------- */
  var listeners = [];
  var feedRng = rng(Date.now() & 0xffffffff);
  var tickCount = 0;
  var feed = {
    markets: markets,
    pools: pools,
    get: function (sym) { return bySym[sym]; },
    quote: quote,
    rangeHalf: rangeHalf,
    ticks: function () { return tickCount; },
    on: function (fn) { listeners.push(fn); return function () { listeners.splice(listeners.indexOf(fn), 1); }; },
    tick: function () {
      var n = 2 + ((feedRng() * 4) | 0), changed = [];
      for (var i = 0; i < n; i++) {
        var m = markets[(feedRng() * markets.length) | 0];
        var prev = m.price;
        m.price = m.price * Math.exp(m.vol * gauss(feedRng) + (m.open - m.price) / m.open * 0.002);
        if (m.price > m.hi) m.hi = m.price;
        if (m.price < m.lo) m.lo = m.price;
        if (m.liq) m.liq = Math.max(1, m.liq + (feedRng() - 0.5) * 0.2);
        if (feedRng() < 0.2) { m.hist.push(m.price); if (m.hist.length > 48) m.hist.shift(); }
        else m.hist[m.hist.length - 1] = m.price;
        changed.push({ market: m, prev: prev });
        tickCount++;
      }
      for (var j = 0; j < listeners.length; j++) listeners[j](changed);
    }
  };

  /* ---------- fragment tokens ----------
   * A token is either static text {s:'ETH/USDC'} or a live quote {m:idx, k:'price'}.
   * Renderers keep tokens so they can re-render only the digits that moved.
   */
  function S(s) { return { s: s }; }
  function Q(m, k) { return { m: m.idx, k: k }; }
  function ivFor(m) { return bySym[m.sym.indexOf('BTC') >= 0 ? 'BTC IV' : 'ETH IV']; }

  // body: the pools themselves (pairs, prices, ranges, ticks, fee tiers, vol)
  function bodyTokens(r, only) {
    var m = only || pick(r, pools);
    var roll = r();
    if (roll < 0.28) return [S(m.sym + ' '), Q(m, 'price')];
    if (roll < 0.40) return [S(m.sym + ' '), Q(m, 'chg')];
    if (roll < 0.54) return [S('RANGE '), Q(m, 'range')];
    if (roll < 0.62) return [S('TICK '), Q(m, 'tick')];
    if (roll < 0.68) return [S('FEE '), Q(m, 'fee')];
    if (roll < 0.76) { var iv = ivFor(m); return [S(iv.sym + ' '), Q(iv, 'price')]; }
    if (roll < 0.83) return [S('TVL '), Q(m, 'liq')];
    if (roll < 0.94) return [Q(m, 'price')];
    return [S(m.sym)];
  }
  // stem: vault + pool contracts, transaction hashes, blocks
  function stemTokens(r) {
    var roll = r();
    if (roll < 0.45) return [S(address(r))];
    if (roll < 0.70) return [S(shortHex('0x' + hex(r, 64), 6, 4))];
    if (roll < 0.85) return [S('#' + fmt(21000000 + ((r() * 900000) | 0), 0))];
    return [S('0x' + mixedCase(r, hex(r, 8)))];
  }
  // leaf: yields, fee APRs, volatility, greeks
  var RATE_FORMS = [
    function (r) { return 'APY ' + (8 + r() * 22).toFixed(2) + '%'; },
    function (r) { return 'APR ' + (4 + r() * 30).toFixed(2) + '%'; },
    function (r) { return (0.0005 + r() * 0.006).toFixed(4); },
    function (r) { return 'σ ' + (0.2 + r() * 0.6).toFixed(3); },
    function (r) { return 'Δ ' + (r() * 0.2 - 0.1).toFixed(4); },
    function (r) { return 'bp ' + (r() * 40).toFixed(1); },
    function (r) { return (2 + r() * 2).toFixed(2); },
    function (r) { return (1 + r() * 0.4).toFixed(4); }
  ];
  function leafTokens(r) { return [S(pick(r, RATE_FORMS)(r))]; }

  // Build a token stream at least `minLen` characters long.
  function stream(kind, r, minLen, only) {
    var gen = kind === 'stem' ? stemTokens : kind === 'leaf' ? leafTokens : bodyTokens;
    var toks = [], len = 0;
    while (len < minLen) {
      var t = gen(r, only);
      for (var i = 0; i < t.length; i++) toks.push(t[i]);
      toks.push(S('  '));
      len += render(t).length + 2;
    }
    return toks;
  }
  function render(tokens) {
    var s = '';
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      s += t.s !== undefined ? t.s : quote(markets[t.m], t.k);
    }
    return s;
  }

  C.rng = rng;
  C.gauss = gauss;
  C.fmt = fmt;
  C.pct = pct;
  C.feed = feed;
  C.fragments = {
    stream: stream,
    render: render,
    address: address,
    shortHex: shortHex,
    hex: hex
  };

  // drive the simulated feed
  setInterval(feed.tick, 260);
})();
