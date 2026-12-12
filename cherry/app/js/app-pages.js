/*
 * Cherry app pages. Each page is rendered from the demo data into
 * <main data-view> and re-rendered when the shell state changes
 * (wallet, network, prototype toggles).
 */
(function () {
  'use strict';
  var C = window.Cherry, A = C.app, S = C.shell, F = A.fmt, FL = C.flows, CH = C.appCharts;
  var $ = S.$, $$ = S.$$, I = S.I, st = S.state;
  var view = $('[data-view]');
  var page = document.body.getAttribute('data-page');
  if (!view) return;
  if (!st.filter) st.filter = 'all';
  if (st.positions === undefined) st.positions = true;

  /* ---------------- small builders ---------------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function hedgeLabel(inst) { return inst.strategy === 'aave-dns' ? 'Always hedged' : inst.state === 1 ? 'Hedge open' : 'Hedge closed'; }
  function tags(inst, withDeployed) {
    return '<div class="tags">' + (withDeployed ? '<span class="tag">Deployed</span>' : '') +
      '<span class="tag ' + (inst.inRange ? 'tag--ok' : 'tag--warn') + '">' + (inst.inRange ? 'In range' : 'Out of range') + '</span>' +
      '<span class="tag' + (inst.state === 1 || inst.strategy === 'aave-dns' ? ' tag--hot' : '') + '">' + hedgeLabel(inst) + '</span>' +
      (inst.paused ? '<span class="tag tag--warn">Flows paused</span>' : '') + '</div>';
  }
  function stat(k, v, sub, cls) { return '<div class="stat bx bx--hover' + (cls ? ' ' + cls : '') + '"><p class="k">' + k + '</p><p class="stat__v">' + v + '</p>' + (sub ? '<p class="stat__s">' + sub + '</p>' : '') + '</div>'; }
  function header(o) {
    return '<section class="phd ruled"><div class="wrap">' + (o.crumb || '') +
      '<div class="phd__grid"><div><p class="eyebrow">' + o.eyebrow + '</p><h1>' + o.title + '</h1>' + (o.sub ? '<div class="phd__sub">' + o.sub + '</div>' : '') + '</div>' + (o.right || '') + '</div></div></section>';
  }
  function netSeg() { return S.segHtml('net', [['all', 'All networks'], ['Ethereum', 'Ethereum'], ['Arbitrum', 'Arbitrum']], st.filter, 'Network filter'); }
  function wireNetSeg() {
    var seg = $('[data-seg="net"]');
    if (seg) S.segmented(seg, function (v) { S.set({ filter: v }, true); render(); });
  }
  function walletLine() {
    return st.connected ? '<span class="tag tag--ok">Connected</span><span><code style="font-family:var(--mono);font-size:13px">' + A.WALLET.short + '</code> · ' + st.chain + '</span>'
      : '<span class="tag">Not connected</span><span>Connect a wallet to see your portfolio.</span>';
  }
  function instLink(inst, small) {
    var s = A.strategy(inst.strategy);
    return '<div class="inst-cell"><a href="strategy.html?i=' + inst.id + '"><b>' + s.name + '</b><small>' + inst.pair + ' · ' + inst.chain + (small ? ' · ' + inst.fee : '') + '</small></a></div>';
  }
  function emptyConnect(title, text) {
    return '<div class="empty bx" data-intg data-shape="wallet" data-gamma="1.1"><div class="empty__art"><canvas data-intg-canvas aria-hidden="true"></canvas></div><h2>' + title + '</h2><p>' + text + '</p><button class="btn btn--primary" type="button" data-connect-cta>Connect wallet</button></div>';
  }
  function activityRows(list, cols) {
    return list.map(function (tx) {
      var inst = A.instance(tx.instance);
      return '<tr><td data-label="Type">' + (tx.type === 'deposit' ? 'Deposit' : 'Withdraw') + '</td>' +
        '<td class="span">' + instLink(inst) + '</td>' +
        '<td data-label="Amount" class="tnum">' + F.num(tx.amount, 0) + ' ' + tx.asset + '</td>' +
        '<td data-label="Status"><span class="status status--' + tx.status + '">' + tx.status + '</span></td>' +
        (cols === 'full' ? '<td data-label="Date" class="tnum muted">' + F.date(tx.t) + '</td>' : '') +
        '<td class="r" data-label="Transaction"><a class="tx" href="#" title="' + tx.hash + '">View ↗</a></td></tr>';
    }).join('');
  }
  function after() {
    // glyph marks, sparklines, connect buttons
    $$('[data-intg]', view).forEach(function (el) { if (!el.__gm) { el.__gm = 1; C.GlyphMark(el); } });
    $$('[data-spark]', view).forEach(function (cv) { var inst = A.instance(cv.getAttribute('data-spark')); CH.spark(cv, function () { return A.shareSeries(inst).filter(function (d, i, a) { return i % 4 === 0 || i === a.length - 1; }); }); });
    $$('[data-connect-cta]', view).forEach(function (b) { b.addEventListener('click', S.openConnect); });
    S.renderNotices($('[data-notices]', view), { chain: st.filter, instance: page === 'strategy' ? current : null });
  }

  /* ---------------- dashboard ---------------- */
  function dashboard() {
    var list = st.connected && st.positions ? A.positions(st.filter) : [], t = A.totals(list);
    var html = header({ eyebrow: 'Cherry app', title: 'Dashboard', sub: walletLine(), right: netSeg() });
    if (st.connected) {
      html += '<section class="sec"><div class="wrap"><div class="stats" style="--cols:4">' +
        stat('Total value', F.usd(t.value), list.length + ' position' + (list.length === 1 ? '' : 's')) +
        stat('Cost basis', F.usd(t.cost)) +
        stat('Profit', '<span class="' + (t.profit >= 0 ? 'up' : 'down') + '">' + F.usdSigned(t.profit) + '</span>', t.cost ? F.pct(t.profit / t.cost) : '') +
        stat('Fee if withdrawn now', F.usd(t.fee), Math.round(A.FEE_RATE * 100) + '% of profit') +
        '</div><div class="notices" data-notices style="margin-top:14px"></div></div></section>';
      html += '<section class="sec"><div class="wrap dash-split">' +
        '<div class="panel"><div class="panel__head"><h3>Positions snapshot</h3><a class="link link--muted" href="portfolio.html">View all ' + I.arrow + '</a></div>' +
        (list.length ? list.slice(0, 3).map(function (p) {
          return '<a class="prow" href="strategy.html?i=' + p.inst.id + '">' + instLink(p.inst).replace(/<\/?a[^>]*>/g, '') + '<div class="prow__v">' + F.usd(p.value) + '<small class="' + (p.profit >= 0 ? 'up' : 'down') + '">' + F.usdSigned(p.profit) + '</small></div>' +
            '<div style="grid-column:1/-1">' + tags(p.inst) + '</div></a>';
        }).join('') : '<div class="panel__body muted">No positions on ' + (st.filter === 'all' ? 'any network' : st.filter) + '. <a class="link" href="strategies.html">Browse strategies ' + I.arrow + '</a></div>') +
        '</div>' +
        '<div class="panel"><div class="panel__head"><h3>Value over time</h3>' + S.segHtml('vot', [['7D', '7D'], ['30D', '30D'], ['ALL', 'All']], '30D', 'Period') + '</div>' +
        '<div class="panel__body"><div class="chartbox"><canvas data-vot role="img" aria-label="Portfolio value over time"></canvas></div></div></div>' +
        '</div></section>';
    } else {
      html += '<section class="sec"><div class="wrap"><div class="notices" data-notices style="margin-bottom:14px"></div>' + emptyConnect('Connect a wallet to see your portfolio', 'See your total value, cost basis and profit, your positions and the fee payable if you withdraw today.') + '</div></section>';
    }
    // strategies snapshot
    html += '<section class="sec sec--tint"><div class="wrap"><div class="sec__head"><div><p class="eyebrow">Strategies</p><h2 style="margin-top:14px">Available to deposit</h2></div><a class="link link--muted" href="strategies.html">View all strategies ' + I.arrow + '</a></div><div class="scards">' +
      A.STRATEGIES.map(function (s) {
        var insts = A.instancesOf(s.id, st.filter), tvl = insts.reduce(function (a, i) { return a + i.tvl; }, 0);
        var lead = insts[0] || A.instancesOf(s.id)[0];
        return '<a class="scard bx bx--hover" href="strategies.html#' + s.id + '"><h3>' + s.name + '</h3><div class="tags"><span class="tag">' + s.hedgeTag + '</span></div>' +
          '<div class="spark"><canvas data-spark="' + lead.id + '" aria-hidden="true"></canvas></div>' +
          '<dl class="kv"><div><dt>TVL</dt><dd>' + F.compact(tvl) + '</dd></div><div><dt>Since start</dt><dd class="up">' + F.pct(A.sinceStart(lead)) + '</dd></div><div><dt>Vaults</dt><dd>' + insts.length + '</dd></div></dl></a>';
      }).join('') + '</div></div></section>';
    if (st.connected) {
      var acts = A.activity().filter(function (tx) { return st.filter === 'all' || tx.chain === st.filter; }).slice(0, 5);
      html += '<section class="sec"><div class="wrap"><div class="sec__head"><h2>Recent activity</h2><a class="link link--muted" href="portfolio.html#activity">View all ' + I.arrow + '</a></div>' +
        '<div class="panel" style="overflow:hidden"><table class="atable atable--cards"><thead><tr><th>Type</th><th>Vault</th><th>Amount</th><th>Status</th><th class="r">Tx</th></tr></thead><tbody>' + activityRows(acts) + '</tbody></table></div></div></section>';
    }
    view.innerHTML = html;
    wireNetSeg();
    var vc = $('[data-vot]', view);
    if (vc) {
      var chart = CH.line(vc, { view: '30D', series: function () { return A.valueSeries(st.filter); }, fmtY: function (v) { return F.compact(v); }, fmtTip: function (v) { return F.usd(v); } });
      S.segmented($('[data-seg="vot"]', view), function (v) { chart.setView(v); });
    }
    after();
  }

  /* ---------------- strategies ---------------- */
  function strategies() {
    var insts = A.INSTANCES.filter(function (i) { return st.filter === 'all' || i.chain === st.filter; });
    var tvl = insts.reduce(function (a, i) { return a + i.tvl; }, 0);
    var html = header({ eyebrow: 'Cherry app', title: 'Strategies', sub: '<span class="tag">Private pilot: approved wallets only</span><span>Deposit USDC or USDT and receive shares.</span>', right: netSeg() });
    html += '<section class="sec"><div class="wrap"><div class="stats" style="--cols:3">' + stat('Total value', F.compact(tvl), st.filter === 'all' ? 'All networks' : st.filter) + stat('Strategies', '3', 'One range engine, three hedge designs') + stat('Vaults', String(insts.length), 'Deployed instances') +
      '</div><div class="notices" data-notices style="margin-top:14px"></div></div></section>';
    html += '<section class="sec ruled"><div class="wrap">' + A.STRATEGIES.map(function (s) {
      var list = A.instancesOf(s.id, st.filter);
      return '<article class="sgrp" id="' + s.id + '"><div class="sgrp__head"><div><h2>' + s.name + '</h2><span class="tag">' + s.hedgeTag + '</span></div>' +
        '<div class="sgrp__mech">' + s.mech.map(function (m) { return '<p>' + m + '</p>'; }).join('') + '</div></div>' +
        '<ol class="states">' + s.states.map(function (x) { return '<li><b>' + x.k + '</b>' + x.d + '</li>'; }).join('') + '</ol>' +
        '<a class="link" href="' + S.SITE + 'methodology.html#hedging">View mechanism ' + I.arrow + '</a>' +
        '<div class="icards">' + (list.length ? list.map(icard).join('') : '<div class="empty" style="grid-column:1/-1;padding:28px"><p>No ' + s.name + ' vaults on ' + st.filter + ' yet.</p></div>') + '</div></article>';
    }).join('') + '</div></section>';
    html += '<section class="sec sec--tint ruled"><div class="wrap">' + costsPanel() + '</div></section>';
    view.innerHTML = html;
    wireNetSeg();
    after();
    if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(function () { t.scrollIntoView(); }, 60); }
  }
  function icard(inst) {
    return '<article class="icard bx bx--hover"><a class="icard__go" href="strategy.html?i=' + inst.id + '" aria-label="' + A.strategy(inst.strategy).name + ' ' + inst.pair + ' on ' + inst.chain + '"></a>' +
      '<div class="icard__pair"><b>' + inst.pair + '</b><span><span class="chain-dot chain-dot--' + inst.chain + '" style="display:inline-block;margin-right:6px"></span>' + inst.chain + ' · ' + inst.fee + '</span></div>' +
      tags(inst, true) + '<div class="spark"><canvas data-spark="' + inst.id + '" aria-hidden="true"></canvas></div>' +
      '<dl class="kv"><div><dt>TVL</dt><dd>' + F.compact(inst.tvl) + ' <span class="dim">/ ' + F.compact(inst.capacity) + '</span></dd></div><div><dt>Share price</dt><dd>' + F.num(inst.sharePrice, 4) + '</dd></div><div><dt>Since start</dt><dd class="up">' + F.pct(A.sinceStart(inst)) + '</dd></div></dl></article>';
  }
  function costsPanel() {
    return '<div class="panel"><div class="panel__head"><p class="eyebrow">What it costs</p><a class="link link--muted" href="#">Read the FAQ ' + I.arrow + '</a></div><div class="panel__body"><dl class="kv" style="border:0;padding:0;gap:14px">' +
      '<div><dt>Performance fee</dt><dd>' + Math.round(A.FEE_RATE * 100) + '% of profit, charged only at withdrawal</dd></div>' +
      '<div><dt>Swap cost</dt><dd>Shown in the quote before you confirm</dd></div>' +
      '<div><dt>Network gas</dt><dd>Paid in the wallet, estimated before you confirm</dd></div></dl></div></div>';
  }

  /* ---------------- strategy detail ---------------- */
  var current = null, dwTab = 'deposit', dwAsset = 'USDC';
  function strategy() {
    var id = new URLSearchParams(location.search).get('i');
    current = A.instance(id) || A.INSTANCES[0];
    var inst = current, s = A.strategy(inst.strategy), pos = st.connected && st.positions ? A.position(inst.id) : null;
    if (s.usdcOnly) dwAsset = 'USDC';
    document.title = s.name + ' · ' + inst.pair + ' | Cherry app';
    var crumb = '<nav class="crumb" aria-label="Breadcrumb" style="margin-bottom:18px"><a href="strategies.html">Strategies</a><span>/</span><a href="strategies.html#' + s.id + '">' + s.name + '</a><span>/</span><span style="color:var(--text)">' + inst.pair + '</span></nav>';
    var html = header({ crumb: crumb, eyebrow: s.name, title: inst.pair, sub: '<span><span class="chain-dot chain-dot--' + inst.chain + '" style="display:inline-block;margin-right:8px"></span>' + inst.chain + ' · fee tier ' + inst.fee + '</span>' + tags(inst, true) });
    html += '<div class="wrap"><div class="notices" data-notices style="margin-top:20px"></div></div>';
    var last = A.rangeSeries(inst).slice(-1)[0];
    html += '<div class="wrap idetail"><div class="idetail__main">' +
      '<div class="stats" style="--cols:' + (inst.ltv ? 5 : 4) + '">' + stat('TVL', F.compact(inst.tvl), 'Capacity ' + F.compact(inst.capacity), 'stat--sm') + stat('Share price', F.num(inst.sharePrice, 4), '', 'stat--sm') +
      stat('Since start', '<span class="up">' + F.pct(A.sinceStart(inst)) + '</span>', F.date(A.START), 'stat--sm') +
      stat('Range status', '<span class="' + (inst.inRange ? 'up' : 'down') + '">' + (inst.inRange ? 'In range' : 'Out of range') + '</span>', '', 'stat--sm') +
      (inst.ltv ? stat('LTV', F.num(inst.ltv * 100, 0) + '%', 'Aave borrow', 'stat--sm') : '') + '</div>' +
      '<div class="panel"><div class="panel__head"><h3>Share price</h3>' + S.segHtml('sp', [['7D', '7D'], ['30D', '30D'], ['ALL', 'All']], '30D', 'Period') + '</div><div class="panel__body"><div class="chartbox"><canvas data-sp role="img" aria-label="Share price over time"></canvas></div></div></div>' +
      '<div class="panel"><div class="panel__head"><h3>Range vs price</h3><span class="tag ' + (inst.inRange ? 'tag--ok' : 'tag--warn') + '">' + (inst.inRange ? 'In range' : 'Out of range') + '</span></div><div class="panel__body"><div class="chartbox chartbox--sm"><canvas data-rng role="img" aria-label="Price against the vault liquidity range, last 30 days"></canvas></div></div>' +
      '<div class="range-legend" data-rng-legend>' + rangeLegend(last, inst) + '</div></div>' +
      '<div class="panel"><div class="panel__head"><h3>Mechanics</h3><a class="link link--muted" href="' + S.SITE + 'methodology.html#hedging">View mechanism ' + I.arrow + '</a></div><div class="panel__body"><div class="sgrp__mech" style="margin-top:0;max-width:none">' + s.mech.map(function (m) { return '<p>' + m + '</p>'; }).join('') + '</div>' +
      '<ol class="states">' + s.states.map(function (x, k) { return '<li class="' + (k === inst.state ? 'is-now' : '') + '"' + (k === inst.state ? ' aria-current="step"' : '') + '><b>' + x.k + (k === inst.state ? ' · now' : '') + '</b>' + x.d + '</li>'; }).join('') + '</ol></div></div>' +
      costsPanel() +
      '<div class="panel"><div class="panel__head"><h3>Risks</h3><a class="link link--muted" href="#">Read the risk disclosure ' + I.arrow + '</a></div><div class="panel__body"><ul class="risk-list">' + s.risks.map(function (r) { return '<li>' + r + '</li>'; }).join('') + '</ul></div></div>' +
      '<div class="panel"><div class="panel__head"><h3>Contracts and transactions</h3></div><div class="panel__body" style="padding-top:4px;padding-bottom:4px"><div class="clist">' +
      '<div><span class="muted">Vault contract</span><a class="tx" href="#"><code>' + inst.vault + '</code> ↗</a></div>' +
      '<div><span class="muted">Strategy contract</span><a class="tx" href="#"><code>' + inst.contract + '</code> ↗</a></div>' +
      '<div><span class="muted">Last rebalance</span><a class="tx" href="#">' + F.date(A.NOW - 5 * 36e5) + ' ↗</a></div>' +
      '<div><span class="muted">Latest transaction</span><a class="tx" href="#">' + F.date(A.NOW - 40 * 6e4) + ' ↗</a></div></div></div></div>' +
      '</div><aside class="idetail__side" aria-label="Deposit and withdraw">' + dwPanel(inst, pos) + positionPanel(inst, pos) + '</aside></div>';
    view.innerHTML = html;
    var spc = CH.line($('[data-sp]', view), { view: '30D', series: function () { return A.shareSeries(inst); }, fmtY: function (v) { return F.num(v, 3); }, fmtTip: function (v) { return F.num(v, 4); } });
    S.segmented($('[data-seg="sp"]', view), function (v) { spc.setView(v); });
    var legend = $('[data-rng-legend]', view);
    CH.range($('[data-rng]', view), inst, function (d) { legend.innerHTML = rangeLegend(d, inst); });
    wireDw(inst, pos);
    after();
    if (location.hash === '#position') { var pe = document.getElementById('position'); if (pe) pe.scrollIntoView(); }
  }
  function rangeLegend(d, inst) {
    var dp = inst.price < 10 ? 4 : 2;
    return '<span>Price <b>' + F.num(d.v, dp) + '</b></span><span>Lower range <b>' + F.num(d.lo, dp) + '</b></span><span>Upper range <b>' + F.num(d.hi, dp) + '</b></span><span class="dim">' + F.date(d.t) + '</span>';
  }
  function dwPanel(inst, pos) {
    var s = A.strategy(inst.strategy);
    return '<div class="dw bx"><div class="dw__tabs" role="tablist"><button type="button" role="tab" aria-selected="' + (dwTab === 'deposit') + '" data-tab="deposit">Deposit</button><button type="button" role="tab" aria-selected="' + (dwTab === 'withdraw') + '" data-tab="withdraw">Withdraw</button></div>' +
      '<div class="dw__body" role="tabpanel" data-dw-body>' + (dwTab === 'deposit' ? dwDeposit(inst, s) : dwWithdraw(inst, pos)) + '</div></div>';
  }
  function gate(inst, kind) {
    var b = FL.blocked(inst, kind);
    if (b === 'connect') return '<p class="dw__hint">Connect a wallet to ' + kind + '.</p><button class="btn btn--primary btn--block" type="button" data-connect-cta>Connect wallet</button>';
    if (b === 'switch') return '<p class="dw__hint dw__hint--warn">This vault is on ' + inst.chain + '. Your wallet is on ' + st.chain + '.</p><button class="btn btn--primary btn--block" type="button" data-switch-net="' + inst.chain + '">Switch to ' + inst.chain + '</button>';
    return b;
  }
  function dwDeposit(inst, s) {
    var g = gate(inst, 'deposit');
    if (g && g.indexOf('<') === 0) return g;
    var bal = A.WALLET.balances[dwAsset];
    return '<div><div class="field-k"><span class="k">Asset</span></div><div class="assets" role="group" aria-label="Asset">' +
      ['USDC', 'USDT'].map(function (a) { return '<button type="button" aria-pressed="' + (a === dwAsset) + '" data-asset="' + a + '"' + ((s.usdcOnly && a === 'USDT') || g ? ' disabled' : '') + '>' + a + '</button>'; }).join('') + '</div>' + (s.usdcOnly ? '<p class="dw__hint" style="margin-top:8px">Lighter Simple accepts USDC only.</p>' : '') + '</div>' +
      '<div><div class="field-k"><span class="k">Amount</span><span class="k">Balance: ' + (st.connected ? F.num(bal, 2) : '—') + '</span></div>' +
      '<label class="amount"><span class="sr-only">Amount</span><input inputmode="decimal" placeholder="0.00" data-dw-amount' + (g ? ' disabled' : '') + '><span class="amount__unit">' + dwAsset + '</span><button class="amount__max" type="button" data-dw-max' + (g ? ' disabled' : '') + '>Max</button></label></div>' +
      '<div data-dw-quote>' + quoteRows(inst, 0) + '</div>' +
      '<button class="btn btn--primary btn--block" type="button" data-dw-go' + (g ? ' disabled' : '') + '>Deposit</button>' +
      (g ? '<p class="dw__hint dw__hint--warn">' + g + '</p>' : '<p class="dw__hint">No fee on deposit. The performance fee applies to profit only, at withdrawal.</p>');
  }
  function quoteRows(inst, amount) {
    var q = FL.quote(inst, amount);
    return '<div class="dw__row"><span>Swap cost</span><span>' + (amount ? F.usd(q.swap) : '—') + '</span></div><div class="dw__row"><span>Shares received</span><span>' + (amount ? F.num(q.shares, 2) : '—') + '</span></div>';
  }
  function dwWithdraw(inst, pos) {
    var g = gate(inst, 'withdraw');
    if (g && g.indexOf('<') === 0) return g;
    if (!pos) return '<p class="dw__hint">You have no position in this vault.</p><button class="btn btn--outline btn--block" type="button" data-tab-go="deposit">Deposit instead</button>';
    return '<div><div class="field-k"><span class="k">Shares</span><span class="k">Available: ' + F.num(pos.shares, 2) + '</span></div>' +
      '<label class="amount"><span class="sr-only">Shares</span><input inputmode="decimal" placeholder="0.00" data-dw-amount' + (g ? ' disabled' : '') + '><span class="amount__unit">Shares</span><button class="amount__max" type="button" data-dw-max' + (g ? ' disabled' : '') + '>Max</button></label></div>' +
      '<div data-dw-quote>' + previewRows(pos, 0) + '</div>' +
      '<button class="btn btn--primary btn--block" type="button" data-dw-go' + (g ? ' disabled' : '') + '>Withdraw</button>' +
      (g ? '<p class="dw__hint dw__hint--warn">' + g + '</p>' : '');
  }
  function previewRows(pos, shares) {
    var p = FL.preview(pos, shares), on = shares > 0;
    return '<div class="dw__row"><span>Value</span><span>' + (on ? F.usd(p.value) : '—') + '</span></div><div class="dw__row"><span>Profit</span><span>' + (on ? F.usdSigned(p.profit) : '—') + '</span></div>' +
      '<div class="dw__row"><span>Performance fee</span><span>' + (on ? F.usd(p.fee) : '—') + '</span></div><div class="dw__row dw__row--total"><span>Net receive</span><span>' + (on ? F.usd(p.net) : '—') + '</span></div>';
  }
  function positionPanel(inst, pos) {
    if (!st.connected) return '';
    if (!pos) return '<div class="panel" id="position"><div class="panel__head"><h3>My position</h3></div><div class="panel__body muted" style="font-size:14px">No position in this vault yet.</div></div>';
    return '<div class="panel" id="position"><div class="panel__head"><h3>My position</h3></div><div class="panel__body"><dl class="kv" style="border:0;padding:0">' +
      '<div><dt>Shares</dt><dd>' + F.num(pos.shares, 2) + '</dd></div><div><dt>Value</dt><dd>' + F.usd(pos.value) + '</dd></div><div><dt>Cost basis</dt><dd>' + F.usd(pos.cost) + '</dd></div>' +
      '<div><dt>Profit</dt><dd class="' + (pos.profit >= 0 ? 'up' : 'down') + '">' + F.usdSigned(pos.profit) + '</dd></div><div><dt>Fee if withdrawn now</dt><dd>' + F.usd(pos.fee) + '</dd></div></dl></div></div>';
  }
  function wireDw(inst, pos) {
    var side = $('.idetail__side', view);
    function rerender() { side.innerHTML = dwPanel(inst, pos) + positionPanel(inst, pos); wireDw(inst, pos); $$('[data-connect-cta]', side).forEach(function (b) { b.addEventListener('click', S.openConnect); }); }
    $$('[data-tab]', side).forEach(function (b) { b.addEventListener('click', function () { dwTab = b.getAttribute('data-tab'); rerender(); }); });
    $$('[data-tab-go]', side).forEach(function (b) { b.addEventListener('click', function () { dwTab = b.getAttribute('data-tab-go'); rerender(); }); });
    $$('[data-asset]', side).forEach(function (b) { b.addEventListener('click', function () { dwAsset = b.getAttribute('data-asset'); rerender(); }); });
    $$('[data-switch-net]', side).forEach(function (b) { b.addEventListener('click', function () { S.set({ chain: b.getAttribute('data-switch-net') }); S.renderNav(); S.toast('Wallet switched to ' + st.chain); }); });
    var input = $('[data-dw-amount]', side), q = $('[data-dw-quote]', side);
    function upd() { var v = parseFloat(String(input.value).replace(/,/g, '')) || 0; q.innerHTML = dwTab === 'deposit' ? quoteRows(inst, v) : previewRows(pos, Math.min(v, pos.shares)); }
    if (input) {
      input.addEventListener('input', upd);
      var mx = $('[data-dw-max]', side);
      if (mx) mx.addEventListener('click', function () { input.value = dwTab === 'deposit' ? A.WALLET.balances[dwAsset] : pos.shares; upd(); });
      $('[data-dw-go]', side).addEventListener('click', function () {
        var v = parseFloat(String(input.value).replace(/,/g, '')) || 0;
        if (dwTab === 'deposit') FL.deposit(inst, { asset: dwAsset, amount: v > 0 && v <= A.WALLET.balances[dwAsset] ? v : 0 });
        else FL.withdraw(inst, { shares: v > 0 && v <= pos.shares ? v : 0 });
      });
    }
  }

  /* ---------------- portfolio ---------------- */
  var actPage = 1, actF = { type: 'all', strategy: 'all', chain: 'all', period: '30' };
  function portfolio() {
    var tab = location.hash === '#activity' ? 'activity' : 'positions';
    var list = st.connected && st.positions ? A.positions() : [], t = A.totals(list);
    var html = header({ eyebrow: 'Cherry app', title: 'Portfolio', sub: walletLine() });
    if (!st.connected) {
      view.innerHTML = html + '<section class="sec"><div class="wrap">' + emptyConnect('Connect a wallet to see your positions', 'See value, cost basis and profit for every vault, your transaction history, and the fee payable on withdrawal.') + '</div></section>';
      after(); return;
    }
    html += '<section class="sec sec--tint"><div class="wrap"><div class="stats" style="--cols:3">' + stat('Total value', F.usd(t.value)) + stat('Total cost basis', F.usd(t.cost)) +
      stat('Total profit', '<span class="' + (t.profit >= 0 ? 'up' : 'down') + '">' + F.usdSigned(t.profit) + '</span>', t.cost ? F.pct(t.profit / t.cost) + ' on cost' : '') + '</div><div class="notices" data-notices style="margin-top:14px"></div></div></section>';
    html += '<section class="sec"><div class="wrap"><nav class="tabs" role="tablist" aria-label="Portfolio"><a href="#positions" role="tab" aria-selected="' + (tab === 'positions') + '">Positions</a><a href="#activity" role="tab" aria-selected="' + (tab === 'activity') + '">Activity</a></nav><div data-tabpanel></div></div></section>';
    view.innerHTML = html;
    var panel = $('[data-tabpanel]', view);
    if (tab === 'positions') {
      panel.innerHTML = list.length ? '<div class="panel" style="overflow:hidden"><table class="atable atable--cards"><thead><tr><th>Strategy / vault</th><th class="r">Shares</th><th class="r">Value</th><th class="r">Cost basis</th><th class="r">Profit</th><th class="r">Fee if withdrawn now</th><th><span class="sr-only">Action</span></th></tr></thead><tbody>' +
        list.map(function (p) {
          var blockedW = FL.blocked(p.inst, 'withdraw');
          return '<tr><td class="span">' + instLink(p.inst, true) + '</td><td class="r" data-label="Shares">' + F.num(p.shares, 2) + '</td><td class="r" data-label="Value">' + F.usd(p.value) + '</td><td class="r" data-label="Cost basis">' + F.usd(p.cost) + '</td>' +
            '<td class="r ' + (p.profit >= 0 ? 'up' : 'down') + '" data-label="Profit">' + F.usdSigned(p.profit) + '</td><td class="r" data-label="Fee if withdrawn now">' + F.usd(p.fee) + '</td>' +
            '<td class="r span">' + (p.inst.paused ? '<button class="btn btn--outline btn--sm" type="button" disabled title="Paused while the hedge is open">Paused</button>' : '<button class="btn btn--outline btn--sm" type="button" data-withdraw="' + p.inst.id + '">Withdraw</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div><p class="foot-note">Performance fee is charged only on withdrawal and only on profit.</p>'
        : '<div class="empty bx" data-intg data-shape="cycle" data-gamma="1.1"><div class="empty__art"><canvas data-intg-canvas aria-hidden="true"></canvas></div><h2>You have no positions yet</h2><p>Choose a strategy, deposit USDC or USDT and your shares will show up here.</p><a class="btn btn--primary" href="strategies.html">Browse strategies</a></div>';
      $$('[data-withdraw]', panel).forEach(function (b) {
        b.addEventListener('click', function () {
          var inst = A.instance(b.getAttribute('data-withdraw')), why = FL.blocked(inst, 'withdraw');
          if (why === 'switch') { S.set({ chain: inst.chain }); S.renderNav(); S.toast('Wallet switched to ' + inst.chain); }
          FL.withdraw(inst);
        });
      });
    } else {
      activity(panel);
    }
    after();
  }
  function activity(panel) {
    function opt(v, l, cur) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + l + '</option>'; }
    panel.innerHTML = '<div class="filters">' +
      '<label><span class="k">Type</span><span class="select"><select data-f="type">' + opt('all', 'Deposit / Withdraw', actF.type) + opt('deposit', 'Deposits', actF.type) + opt('withdraw', 'Withdrawals', actF.type) + '</select></span></label>' +
      '<label><span class="k">Strategy</span><span class="select"><select data-f="strategy">' + opt('all', 'All strategies', actF.strategy) + A.STRATEGIES.map(function (s) { return opt(s.id, s.name, actF.strategy); }).join('') + '</select></span></label>' +
      '<label><span class="k">Network</span><span class="select"><select data-f="chain">' + opt('all', 'All networks', actF.chain) + opt('Ethereum', 'Ethereum', actF.chain) + opt('Arbitrum', 'Arbitrum', actF.chain) + '</select></span></label>' +
      '<label><span class="k">Period</span><span class="select"><select data-f="period">' + opt('7', 'Last 7 days', actF.period) + opt('30', 'Last 30 days', actF.period) + opt('all', 'All time', actF.period) + '</select></span></label></div>' +
      '<div class="panel" style="overflow:hidden" data-act></div>';
    $$('[data-f]', panel).forEach(function (sel) { sel.addEventListener('change', function () { actF[sel.getAttribute('data-f')] = sel.value; actPage = 1; table(); }); });
    function table() {
      var rows = A.activity().filter(function (tx) {
        return (actF.type === 'all' || tx.type === actF.type) && (actF.strategy === 'all' || A.instance(tx.instance).strategy === actF.strategy) &&
          (actF.chain === 'all' || tx.chain === actF.chain) && (actF.period === 'all' || tx.t >= A.NOW - (+actF.period) * A.DAY);
      });
      var per = 8, pages = Math.max(1, Math.ceil(rows.length / per)); actPage = Math.min(actPage, pages);
      var slice = rows.slice((actPage - 1) * per, actPage * per), box = $('[data-act]', panel);
      box.innerHTML = rows.length ? '<table class="atable atable--cards"><thead><tr><th>Type</th><th>Vault</th><th>Amount</th><th>Status</th><th>Date</th><th class="r">Tx</th></tr></thead><tbody>' + activityRows(slice, 'full') + '</tbody></table>' +
        '<div class="pager"><span>Showing ' + ((actPage - 1) * per + 1) + ' to ' + Math.min(actPage * per, rows.length) + ' of ' + rows.length + ' transactions</span><div class="pager__btns"><button class="btn btn--outline btn--sm" type="button" data-pg="-1"' + (actPage === 1 ? ' disabled' : '') + '>Previous</button><span class="tnum">' + actPage + ' / ' + pages + '</span><button class="btn btn--outline btn--sm" type="button" data-pg="1"' + (actPage === pages ? ' disabled' : '') + '>Next</button></div></div>'
        : '<div class="panel__body muted">No transactions match these filters.</div>';
      $$('[data-pg]', box).forEach(function (b) { b.addEventListener('click', function () { actPage += +b.getAttribute('data-pg'); table(); }); });
    }
    table();
  }

  /* ---------------- 404 ---------------- */
  function notFound() {
    view.innerHTML = '<section class="ruled"><div class="wrap nf"><div class="nf__code" data-intg data-shape="n404" data-gamma="0.8"><canvas data-intg-canvas aria-hidden="true"></canvas></div><p class="eyebrow">404</p><h1>Page not found</h1><p>This page doesn’t exist or has moved. Your positions are safe; head back to the dashboard.</p><a class="btn btn--primary btn--lg" href="index.html">Back to Dashboard</a></div></section>';
    after();
  }

  function render() {
    if (page === 'dashboard') dashboard();
    else if (page === 'strategies') strategies();
    else if (page === 'strategy') strategy();
    else if (page === 'portfolio') portfolio();
    else notFound();
  }
  document.addEventListener('cherry:state', render);
  window.addEventListener('hashchange', function () { if (page === 'portfolio') portfolio(); });
  // headings word by word, like the site; re-renders on state changes don't replay them
  if (window.WordReveal) WordReveal.watch(document.body);
  render();
})();
