/*
 * Cherry app: demo data.
 *
 * Everything here is a PLACEHOLDER for the prototype: strategies, vault
 * instances, the demo wallet's positions and its transaction history.
 * Replace with reads from the vault contracts / indexer when wiring the
 * real app (see the comments on each export).
 */
(function () {
  'use strict';
  var C = (window.Cherry = window.Cherry || {});
  var DAY = 864e5;
  var START = Date.UTC(2026, 8, 14);          // tracking window opened (matches the marketing site)
  var NOW = Date.UTC(2026, 9, 22, 14, 0);     // "today" for the demo, fixed so the screens stay stable

  /* ---------- strategy types (CMS content) ---------- */
  var STRATEGIES = [
    {
      id: 'aave-simple', name: 'Aave Simple', hedgeTag: 'Hedge: on demand (on Aave)',
      mech: [
        'A concentrated range on the pool earns trading fees.',
        'When the model flags a persistent trend, the vault borrows the volatile asset on Aave and sells it.'
      ],
      states: [
        { k: 'No hedge', d: 'Price trades inside the range. The vault earns fees with no borrow open.' },
        { k: 'Hedged', d: 'An Aave borrow offsets the range’s exposure while the trend lasts.' },
        { k: 'Hedge closed', d: 'The borrow is repaid and the vault returns to pure range provision.' }
      ],
      risks: ['Capital loss if price leaves the range faster than the model re-brackets.', 'Aave borrow and liquidation risk while a hedge is open.', 'Smart contract risk across the vault, the pool and Aave.']
    },
    {
      id: 'lighter-simple', name: 'Lighter Simple', hedgeTag: 'Hedge: on demand (on Lighter)', usdcOnly: true,
      mech: [
        'The same range engine, hedged with a short perpetual on Lighter when a trend persists.',
        'Deposits and withdrawals pause while the hedge is open.'
      ],
      states: [
        { k: 'No hedge', d: 'Price trades inside the range. No perpetual position is open.' },
        { k: 'Hedged', d: 'A short perpetual offsets the range’s exposure. Vault flows are paused.' },
        { k: 'Hedge closed', d: 'The perpetual is closed and settled. Deposits and withdrawals resume.' }
      ],
      risks: ['Funds are locked while the hedge is open: withdrawals wait for it to close.', 'Perpetual funding and liquidation risk on Lighter.', 'Smart contract risk across the vault, the pool and Lighter.']
    },
    {
      id: 'aave-dns', name: 'Aave DNS', hedgeTag: 'Hedge: always on',
      mech: [
        'Delta-neutral from the first deposit: the range is paired with a standing Aave borrow.',
        'The borrow is resized as price moves, so net exposure stays near zero.'
      ],
      states: [
        { k: 'Always hedged', d: 'The volatile leg is borrowed on Aave against stablecoin collateral.' },
        { k: 'Price moves', d: 'As price moves, the range’s delta drifts away from the borrow.' },
        { k: 'Adjust', d: 'The vault resizes the borrow to bring net delta back to zero.' }
      ],
      risks: ['Loan-to-value risk: a sharp move raises LTV before the borrow is resized.', 'Borrow cost on Aave reduces net yield in quiet markets.', 'Smart contract risk across the vault, the pool and Aave.']
    }
  ];

  /* ---------- vault instances (read from contracts in the real app) ---------- */
  // state: index into the strategy's states (the current hedge state)
  var INSTANCES = [
    { id: 'aave-simple-eth-usdc-eth', strategy: 'aave-simple', pair: 'ETH / USDC', chain: 'Ethereum', fee: '0.30%', tvl: 96.4e6, capacity: 150e6, sharePrice: 1.0412, state: 1, inRange: true, seed: 11, drift: 0.0019, vol: 0.008, price: 3182.07, lo: 3094, hi: 3268, vault: '0x71A2c4e9…9F3C', contract: '0x4B08d1a7…E1D7' },
    { id: 'aave-simple-wbtc-usdc-eth', strategy: 'aave-simple', pair: 'WBTC / USDC', chain: 'Ethereum', fee: '0.30%', tvl: 71.2e6, capacity: 100e6, sharePrice: 1.0388, state: 2, inRange: true, seed: 23, drift: 0.0016, vol: 0.007, price: 64213.5, lo: 62410, hi: 66080, vault: '0x9C31a0b2…44Ad', contract: '0x2E77f0c9…1B90' },
    { id: 'lighter-simple-eth-usdc-arb', strategy: 'lighter-simple', pair: 'ETH / USDC', chain: 'Arbitrum', fee: '0.05%', tvl: 58.9e6, capacity: 80e6, sharePrice: 1.0527, state: 1, inRange: true, paused: true, seed: 5, drift: 0.0024, vol: 0.011, price: 3181.4, lo: 3120, hi: 3246, vault: '0x5D0e7a14…C3e8', contract: '0x8D43b6f2…0C2F' },
    { id: 'lighter-simple-arb-usdc-arb', strategy: 'lighter-simple', pair: 'ARB / USDC', chain: 'Arbitrum', fee: '0.30%', tvl: 44.6e6, capacity: 60e6, sharePrice: 1.0291, state: 2, inRange: false, seed: 31, drift: 0.0013, vol: 0.012, price: 0.7142, lo: 0.6456, hi: 0.7020, vault: '0xA61f93d0…7b25', contract: '0x0F8c22e1…9a0d' },
    { id: 'aave-dns-eth-usdc-eth', strategy: 'aave-dns', pair: 'ETH / USDC', chain: 'Ethereum', fee: '0.05%', tvl: 86.1e6, capacity: 120e6, sharePrice: 1.0219, state: 0, inRange: true, ltv: 0.52, seed: 47, drift: 0.0011, vol: 0.003, price: 3182.07, lo: 3002, hi: 3360, vault: '0x2C91f5a8…7A6B', contract: '0x6Be4091c…d4F1' },
    { id: 'aave-dns-wbtc-usdc-arb', strategy: 'aave-dns', pair: 'WBTC / USDC', chain: 'Arbitrum', fee: '0.05%', tvl: 55.6e6, capacity: 80e6, sharePrice: 1.0184, state: 0, inRange: true, ltv: 0.49, seed: 59, drift: 0.001, vol: 0.0028, price: 64180.2, lo: 60240, hi: 68120, vault: '0xE3d70b5c…18cA', contract: '0x77A1e3f0…Bb62' }
  ];

  /* ---------- the demo wallet ---------- */
  var WALLET = {
    address: '0x3F9c5b2e8D41a7C06e9b3d12F40e7A6c1f58A91c',
    short: '0x3F9c…A91c',
    balances: { USDC: 250000, USDT: 100000 },
    approved: true
  };
  // shares held per instance; cost basis in USD
  var POSITIONS = [
    { instance: 'aave-simple-eth-usdc-eth', shares: 120000, cost: 120000 },
    { instance: 'lighter-simple-eth-usdc-arb', shares: 80000, cost: 80800 },
    { instance: 'aave-dns-eth-usdc-eth', shares: 150000, cost: 150000 }
  ];
  var FEE_RATE = 0.15;             // performance fee, on profit, at withdrawal (placeholder rate)
  var SWAP_BPS = 0.0005;           // quoted swap cost for a deposit (placeholder)

  /* ---------- helpers ---------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { var u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  var nfCache = {};
  function num(n, dp) {
    var f = nfCache[dp] || (nfCache[dp] = new Intl.NumberFormat('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }));
    return f.format(n);
  }
  function usd(n, dp) { return (n < 0 ? '−$' : '$') + num(Math.abs(n), dp == null ? 2 : dp); }
  function usdSigned(n) { return (n >= 0 ? '+$' : '−$') + num(Math.abs(n), 2); }
  function compact(n) {
    if (Math.abs(n) >= 1e9) return '$' + num(n / 1e9, 2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + num(n / 1e6, 1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + num(n / 1e3, 1) + 'K';
    return '$' + num(n, 0);
  }
  function pct(n, dp) { return (n >= 0 ? '+' : '−') + num(Math.abs(n) * 100, dp == null ? 2 : dp) + '%'; }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function date(ms) { var d = new Date(ms); return String(d.getUTCDate()).padStart(2, '0') + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function dateShort(ms) { var d = new Date(ms); return String(d.getUTCDate()).padStart(2, '0') + ' ' + MON[d.getUTCMonth()]; }

  var byId = {};
  STRATEGIES.forEach(function (s) { byId[s.id] = s; });
  var instById = {};
  INSTANCES.forEach(function (i) { instById[i.id] = i; });

  /* ---------- share price series: hourly since START, ends at the current price ---------- */
  var seriesCache = {};
  function shareSeries(inst) {
    if (seriesCache[inst.id]) return seriesCache[inst.id];
    var r = rng(inst.seed * 7919), n = Math.floor((NOW - START) / 36e5), raw = [], c = 0;
    for (var i = 0; i <= n; i++) {
      var storm = i > 452 && i < 500;            // the 03 Oct drawdown, same as the track record page
      c += 1 + gauss(r) * inst.vol * 520 - (storm ? inst.vol * 900 : 0);
      raw.push(c);
    }
    var last = raw[raw.length - 1] || 1, out = [];
    for (i = 0; i <= n; i++) out.push({ t: START + i * 36e5, v: 1 + (inst.sharePrice - 1) * raw[i] / last });
    seriesCache[inst.id] = out;
    return out;
  }
  // price with the vault's active range (steps), last 30 days
  var rangeCache = {};
  function rangeSeries(inst) {
    if (rangeCache[inst.id]) return rangeCache[inst.id];
    var r = rng(inst.seed * 104729), n = 30 * 24, p = inst.price, drift = 0, pts = [];
    for (var i = 0; i <= n; i++) {
      if (r() < 0.012) drift = (r() - 0.5) * 0.0016;
      drift *= 0.995;
      p *= Math.exp(drift + gauss(r) * 0.0042);
      pts.push(p);
    }
    // rescale so the walk ends at the instance's current price
    var k = inst.price / pts[pts.length - 1];
    var lo = inst.lo, hi = inst.hi, w = (hi - lo) / 2, out = [];
    // walk backwards: the current range holds for the recent stretch, earlier ranges re-centre on the price
    var curLo = lo, curHi = hi;
    for (i = n; i >= 0; i--) {
      var pv = pts[i] * k;
      if (pv > curHi + w * 0.1 || pv < curLo - w * 0.1) { curLo = pv - w; curHi = pv + w; }
      out.unshift({ t: NOW - (n - i) * 36e5, v: pv, lo: curLo, hi: curHi });
    }
    // the current state decides the last point: out of range instances end outside the band
    if (!inst.inRange) { var last = out[out.length - 1]; last.lo = lo; last.hi = hi; }
    rangeCache[inst.id] = out;
    return out;
  }
  // TVL-weighted since-start return
  function sinceStart(inst) { return inst.sharePrice - 1; }

  /* ---------- positions and portfolio ---------- */
  function position(p) {
    var inst = instById[p.instance], value = p.shares * inst.sharePrice, profit = value - p.cost;
    return { inst: inst, strategy: byId[inst.strategy], shares: p.shares, value: value, cost: p.cost, profit: profit, fee: Math.max(0, profit) * FEE_RATE };
  }
  function positions(chain) {
    return POSITIONS.map(position).filter(function (p) { return !chain || chain === 'all' || p.inst.chain === chain; });
  }
  function totals(list) {
    var t = { value: 0, cost: 0, profit: 0, fee: 0 };
    list.forEach(function (p) { t.value += p.value; t.cost += p.cost; t.profit += p.profit; t.fee += p.fee; });
    return t;
  }
  // portfolio value: sum of shares x share price, hourly
  function valueSeries(chain) {
    var list = positions(chain), out = [];
    if (!list.length) return out;
    var base = shareSeries(list[0].inst);
    for (var i = 0; i < base.length; i++) {
      var v = 0;
      list.forEach(function (p) { var s = shareSeries(p.inst); v += p.shares * (s[i] ? s[i].v : p.inst.sharePrice); });
      out.push({ t: base[i].t, v: v });
    }
    return out;
  }

  /* ---------- activity: 24 transactions since the window opened ---------- */
  var ACTIVITY = (function () {
    var r = rng(4242), out = [];
    var plan = [
      ['deposit', 'aave-simple-eth-usdc-eth', 60000, 'USDC'], ['deposit', 'aave-dns-eth-usdc-eth', 100000, 'USDC'],
      ['deposit', 'lighter-simple-eth-usdc-arb', 50000, 'USDC'], ['deposit', 'aave-simple-eth-usdc-eth', 40000, 'USDT'],
      ['withdraw', 'aave-simple-eth-usdc-eth', 5000, 'USDC'], ['deposit', 'aave-dns-eth-usdc-eth', 30000, 'USDT'],
      ['deposit', 'lighter-simple-eth-usdc-arb', 20000, 'USDC'], ['withdraw', 'aave-dns-eth-usdc-eth', 8000, 'USDC'],
      ['deposit', 'aave-simple-eth-usdc-eth', 25000, 'USDC'], ['deposit', 'aave-dns-eth-usdc-eth', 20000, 'USDC', 'failed'],
      ['deposit', 'aave-dns-eth-usdc-eth', 20000, 'USDC'], ['withdraw', 'lighter-simple-eth-usdc-arb', 4200, 'USDC'],
      ['deposit', 'lighter-simple-eth-usdc-arb', 15000, 'USDC'], ['withdraw', 'aave-simple-eth-usdc-eth', 3000, 'USDC'],
      ['deposit', 'aave-dns-eth-usdc-eth', 12000, 'USDT'], ['withdraw', 'aave-dns-eth-usdc-eth', 4000, 'USDC'],
      ['deposit', 'aave-simple-eth-usdc-eth', 7500, 'USDC'], ['withdraw', 'aave-simple-eth-usdc-eth', 2500, 'USDC'],
      ['deposit', 'lighter-simple-eth-usdc-arb', 10000, 'USDC'], ['withdraw', 'lighter-simple-eth-usdc-arb', 1000, 'USDC', 'failed'],
      ['deposit', 'aave-dns-eth-usdc-eth', 8000, 'USDC'], ['withdraw', 'aave-simple-eth-usdc-eth', 1500, 'USDC'],
      ['deposit', 'aave-simple-eth-usdc-eth', 2500, 'USDC'], ['withdraw', 'lighter-simple-eth-usdc-arb', 1000, 'USDC', 'pending']
    ];
    var t = START + 6 * 36e5;
    plan.forEach(function (p, i) {
      t += (1.2 + r() * 1.9) * DAY * (i < 23 ? 1 : 0.2);
      if (i === plan.length - 1) t = NOW - 40 * 6e4;
      var inst = instById[p[1]];
      out.push({ id: 'tx' + i, type: p[0], instance: p[1], chain: inst.chain, amount: p[2], asset: p[3], status: p[4] || 'confirmed', t: Math.min(t, NOW - 3 * 36e5 * (plan.length - i)), hash: '0x' + Math.floor(r() * 0xffffffff).toString(16).padStart(8, '0') + '…' + Math.floor(r() * 0xffff).toString(16).padStart(4, '0') });
    });
    return out.sort(function (a, b) { return b.t - a.t; });
  })();

  C.app = {
    DAY: DAY, START: START, NOW: NOW, FEE_RATE: FEE_RATE, SWAP_BPS: SWAP_BPS,
    STRATEGIES: STRATEGIES, INSTANCES: INSTANCES, WALLET: WALLET,
    strategy: function (id) { return byId[id]; },
    instance: function (id) { return instById[id]; },
    instancesOf: function (sid, chain) { return INSTANCES.filter(function (i) { return i.strategy === sid && (!chain || chain === 'all' || i.chain === chain); }); },
    positions: positions, position: function (instId) { var p = POSITIONS.filter(function (x) { return x.instance === instId; })[0]; return p ? position(p) : null; },
    totals: totals, valueSeries: valueSeries, shareSeries: shareSeries, rangeSeries: rangeSeries, sinceStart: sinceStart,
    activity: function () { return ACTIVITY; },
    fmt: { num: num, usd: usd, usdSigned: usdSigned, compact: compact, pct: pct, date: date, dateShort: dateShort },
    rng: rng, gauss: gauss
  };
})();
