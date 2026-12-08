/*
 * Deposit and withdraw flows (global layer, opened as a modal).
 *   Deposit:  1 amount + asset  2 review quote  3 approve + confirm  4 result
 *   Withdraw: 1 amount           2 preview (fee) 3 confirm            4 result
 * Transactions are simulated; "Fail next transaction" in the prototype drawer
 * shows the error state.
 */
(function () {
  'use strict';
  var C = window.Cherry, A = C.app, S = C.shell, F = A.fmt;
  var $ = S.$, $$ = S.$$;
  var GAS = { Ethereum: 2.4, Arbitrum: 0.12 };

  function stepsHtml(names, now) {
    return '<ol class="steps" style="--n:' + names.length + '" aria-label="Progress">' + names.map(function (n, i) {
      return '<li class="' + (i < now ? 'is-done' : i === now ? 'is-now' : '') + '"' + (i === now ? ' aria-current="step"' : '') + '>' + (i + 1) + ' · ' + n + '</li>';
    }).join('') + '</ol>';
  }
  function row(k, v, cls) { return '<div class="dw__row' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><span>' + v + '</span></div>'; }
  function parse(v) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : 0; }

  // why an action is blocked (or null): shared by the detail panel and the flows
  function blocked(inst, kind) {
    var st = S.state;
    if (!st.connected) return 'connect';
    if (inst.paused) return 'Deposits and withdrawals are paused while the hedge is open.';
    if (st.chain !== inst.chain) return 'switch';
    if (kind === 'deposit' && !st.approved) return 'Your wallet is not approved for the private pilot.';
    if (kind === 'deposit' && st.stale) return 'Deposits are held until the price feed refreshes.';
    return null;
  }

  function quote(inst, amount) {
    var swap = amount * A.SWAP_BPS, shares = (amount - swap) / inst.sharePrice;
    return { swap: swap, shares: shares, gas: GAS[inst.chain] };
  }
  function preview(pos, shares) {
    var k = pos.shares ? shares / pos.shares : 0;
    var value = shares * pos.inst.sharePrice, cost = pos.cost * k, profit = value - cost, fee = Math.max(0, profit) * A.FEE_RATE;
    return { value: value, cost: cost, profit: profit, fee: fee, net: value - fee };
  }

  /* ---------------- deposit ---------------- */
  function deposit(inst, opts) {
    opts = opts || {};
    var strat = A.strategy(inst.strategy);
    var asset = strat.usdcOnly ? 'USDC' : (opts.asset || 'USDC');
    var amount = opts.amount || 0, step = opts.amount ? 1 : 0, approved = false;
    var names = ['Amount', 'Quote', 'Confirm', 'Result'];
    var box = S.openModal(S.modalHead('Deposit') + '<div class="modal__body" data-flow></div>', { width: 480 });
    var body = $('[data-flow]', box);
    function head() { return '<p class="flow-title"><b>' + strat.name + ' · ' + inst.pair + '</b> · ' + inst.chain + ' · fee tier ' + inst.fee + '</p>' + stepsHtml(names, step); }
    function render() {
      if (step === 0) {
        var bal = A.WALLET.balances[asset];
        body.innerHTML = head() +
          '<div><div class="field-k"><span class="k">Asset</span></div><div class="assets" role="group" aria-label="Asset">' +
          ['USDC', 'USDT'].map(function (a) { return '<button type="button" aria-pressed="' + (a === asset) + '" data-asset="' + a + '"' + (strat.usdcOnly && a === 'USDT' ? ' disabled title="Lighter Simple accepts USDC only"' : '') + '>' + a + '</button>'; }).join('') + '</div>' +
          (strat.usdcOnly ? '<p class="dw__hint" style="margin-top:8px">Lighter Simple accepts USDC only.</p>' : '') + '</div>' +
          '<div><div class="field-k"><span class="k">Amount</span><span class="k">Balance: ' + F.num(bal, 2) + ' ' + asset + '</span></div>' +
          '<label class="amount"><span class="sr-only">Amount in ' + asset + '</span><input inputmode="decimal" placeholder="0.00" value="' + (amount ? amount : '') + '" data-amount data-autofocus><span class="amount__unit">' + asset + '</span><button class="amount__max" type="button" data-max>Max</button></label>' +
          '<p class="field-err" data-err aria-live="polite"></p></div>' +
          '<button class="btn btn--primary btn--block" type="button" data-next>Continue</button>';
        var input = $('[data-amount]', body), err = $('[data-err]', body);
        input.focus();
        $$('[data-asset]', body).forEach(function (b) { b.addEventListener('click', function () { asset = b.getAttribute('data-asset'); amount = parse(input.value); render(); }); });
        $('[data-max]', body).addEventListener('click', function () { input.value = bal; });
        $('[data-next]', body).addEventListener('click', function () {
          var a = parse(input.value), room = inst.capacity - inst.tvl;
          if (a <= 0) { err.textContent = 'Enter an amount to deposit.'; input.focus(); return; }
          if (a > bal) { err.textContent = 'That is more than your ' + asset + ' balance.'; input.focus(); return; }
          if (a > room) { err.textContent = 'The vault has ' + F.compact(room) + ' of capacity left.'; input.focus(); return; }
          amount = a; step = 1; render();
        });
      } else if (step === 1) {
        var q = quote(inst, amount);
        body.innerHTML = head() +
          '<div class="dw__body" style="padding:0">' +
          row('You deposit', F.num(amount, 2) + ' ' + asset) + row('Swap cost', F.usd(q.swap)) + row('Share price', F.num(inst.sharePrice, 4)) +
          row('Network gas (estimate)', F.usd(q.gas)) + row('Shares received', F.num(q.shares, 2), 'dw__row--total') + '</div>' +
          '<p class="dw__hint">The swap cost is fixed in this quote. No performance fee is charged on deposit.</p>' +
          '<div class="btn-row"><button class="btn btn--outline" type="button" data-back>Back</button><button class="btn btn--primary" type="button" data-next data-autofocus>Continue</button></div>';
        $('[data-back]', body).addEventListener('click', function () { step = 0; render(); });
        $('[data-next]', body).addEventListener('click', function () { step = 2; render(); });
        $('[data-next]', body).focus();
      } else if (step === 2) {
        body.innerHTML = head() +
          '<p class="dw__hint" style="font-size:14px">Approve ' + asset + ' first, then confirm the deposit in your wallet.</p>' +
          '<button class="btn ' + (approved ? 'btn--outline' : 'btn--primary') + ' btn--block" type="button" data-approve' + (approved ? ' disabled' : '') + '>' + (approved ? 'Approved ✓' : 'Approve ' + asset) + '</button>' +
          '<button class="btn btn--primary btn--block" type="button" data-confirm' + (approved ? '' : ' disabled') + '>Confirm deposit</button>' +
          '<div data-wallet hidden class="state"><span class="spinner" aria-hidden="true"></span><p>Confirm in your wallet.</p></div>';
        var w = $('[data-wallet]', body);
        $('[data-approve]', body).addEventListener('click', function () {
          w.hidden = false; this.disabled = true;
          setTimeout(function () { approved = true; render(); }, 1100);
        });
        $('[data-confirm]', body).addEventListener('click', function () {
          w.hidden = false; this.disabled = true;
          setTimeout(function () { step = 3; render(); }, 1100);
        });
        (approved ? $('[data-confirm]', body) : $('[data-approve]', body)).focus();
      } else {
        result();
      }
    }
    function result() {
      body.innerHTML = head() + '<div class="state"><span class="spinner" aria-hidden="true"></span><h3>Transaction confirming</h3><div class="progress" style="width:100%"><i></i></div><p>This usually takes under a minute on ' + inst.chain + '.</p></div>';
      setTimeout(function () {
        if (S.state.failTx) {
          body.innerHTML = head() + '<div class="state"><span class="state__ico state__ico--err" aria-hidden="true">!</span><h3>Transaction failed</h3><p>The deposit was not completed and no funds were moved. Please try again.</p></div>' +
            '<div class="btn-row"><button class="btn btn--outline" type="button" data-close>Close</button><button class="btn btn--primary" type="button" data-retry data-autofocus>Try again</button></div>';
          $('[data-retry]', body).addEventListener('click', function () { step = 2; approved = true; render(); });
          S.toast('Deposit failed', true);
          return;
        }
        var q = quote(inst, amount);
        body.innerHTML = head() + '<div class="state"><span class="state__ico state__ico--ok" aria-hidden="true">✓</span><h3>Deposit confirmed</h3><p>' + F.num(q.shares, 2) + ' shares added to your position.</p></div>' +
          '<div class="dw__body" style="padding:0">' + row('Deposited', F.num(amount, 2) + ' ' + asset) + row('Shares received', F.num(q.shares, 2)) + '</div>' +
          '<div class="btn-row"><a class="btn btn--outline" href="#" data-close>View transaction</a><a class="btn btn--primary" href="strategy.html?i=' + inst.id + '#position">View position</a></div>';
        S.toast('Deposit confirmed · ' + F.num(amount, 0) + ' ' + asset);
      }, 1800);
    }
    render();
  }

  /* ---------------- withdraw ---------------- */
  function withdraw(inst, opts) {
    opts = opts || {};
    var pos = A.position(inst.id), strat = A.strategy(inst.strategy);
    if (!pos) { S.toast('No position in this vault', true); return; }
    var shares = opts.shares || 0, step = opts.shares ? 1 : 0;
    var names = ['Amount', 'Preview', 'Confirm', 'Result'];
    var box = S.openModal(S.modalHead('Withdraw') + '<div class="modal__body" data-flow></div>', { width: 480 });
    var body = $('[data-flow]', box);
    function head() { return '<p class="flow-title"><b>' + strat.name + ' · ' + inst.pair + '</b> · ' + inst.chain + '</p>' + stepsHtml(names, step); }
    function render() {
      if (step === 0) {
        body.innerHTML = head() +
          '<div><div class="field-k"><span class="k">Shares</span><span class="k">Available: ' + F.num(pos.shares, 2) + '</span></div>' +
          '<label class="amount"><span class="sr-only">Shares to withdraw</span><input inputmode="decimal" placeholder="0.00" value="' + (shares || '') + '" data-amount data-autofocus><span class="amount__unit">Shares</span><button class="amount__max" type="button" data-max>Max</button></label>' +
          '<p class="field-err" data-err aria-live="polite"></p></div>' +
          '<button class="btn btn--primary btn--block" type="button" data-next>Continue</button>';
        var input = $('[data-amount]', body), err = $('[data-err]', body);
        input.focus();
        $('[data-max]', body).addEventListener('click', function () { input.value = pos.shares; });
        $('[data-next]', body).addEventListener('click', function () {
          var s = parse(input.value);
          if (s <= 0) { err.textContent = 'Enter the shares to withdraw.'; input.focus(); return; }
          if (s > pos.shares) { err.textContent = 'You hold ' + F.num(pos.shares, 2) + ' shares.'; input.focus(); return; }
          shares = s; step = 1; render();
        });
      } else if (step === 1) {
        var p = preview(pos, shares);
        body.innerHTML = head() +
          '<div class="dw__body" style="padding:0">' + row('Value', F.usd(p.value)) + row('Cost basis', F.usd(p.cost)) + row('Profit', '<span class="' + (p.profit >= 0 ? 'up' : 'down') + '">' + F.usdSigned(p.profit) + '</span>') +
          row('Performance fee (' + Math.round(A.FEE_RATE * 100) + '% of profit)', F.usd(p.fee)) + row('Network gas (estimate)', F.usd(GAS[inst.chain])) + row('You receive', F.usd(p.net) + ' USDC', 'dw__row--total') + '</div>' +
          '<p class="dw__hint">The fee is charged only on profit, and only at withdrawal.</p>' +
          '<div class="btn-row"><button class="btn btn--outline" type="button" data-back>Back</button><button class="btn btn--primary" type="button" data-next data-autofocus>Continue</button></div>';
        $('[data-back]', body).addEventListener('click', function () { step = 0; render(); });
        $('[data-next]', body).addEventListener('click', function () { step = 2; render(); });
        $('[data-next]', body).focus();
      } else if (step === 2) {
        var pv = preview(pos, shares);
        body.innerHTML = head() + '<p class="dw__hint" style="font-size:14px">Review the net amount, then confirm the withdrawal in your wallet.</p>' +
          '<div class="dw__body" style="padding:0">' + row('Net receive', F.usd(pv.net) + ' USDC', 'dw__row--total') + '</div>' +
          '<button class="btn btn--primary btn--block" type="button" data-confirm data-autofocus>Confirm withdrawal</button>' +
          '<div data-wallet hidden class="state"><span class="spinner" aria-hidden="true"></span><p>Confirm in your wallet.</p></div>';
        $('[data-confirm]', body).focus();
        $('[data-confirm]', body).addEventListener('click', function () {
          $('[data-wallet]', body).hidden = false; this.disabled = true;
          setTimeout(function () { step = 3; render(); }, 1100);
        });
      } else {
        body.innerHTML = head() + '<div class="state"><span class="spinner" aria-hidden="true"></span><h3>Transaction confirming</h3><div class="progress" style="width:100%"><i></i></div></div>';
        setTimeout(function () {
          if (S.state.failTx) {
            body.innerHTML = head() + '<div class="state"><span class="state__ico state__ico--err" aria-hidden="true">!</span><h3>Transaction failed</h3><p>Your shares were not redeemed. Please try again.</p></div>' +
              '<div class="btn-row"><button class="btn btn--outline" type="button" data-close>Close</button><button class="btn btn--primary" type="button" data-retry data-autofocus>Try again</button></div>';
            $('[data-retry]', body).addEventListener('click', function () { step = 2; render(); });
            S.toast('Withdrawal failed', true);
            return;
          }
          var p2 = preview(pos, shares);
          body.innerHTML = head() + '<div class="state"><span class="state__ico state__ico--ok" aria-hidden="true">✓</span><h3>Withdrawal confirmed</h3><p>' + F.usd(p2.net) + ' USDC sent to your wallet.</p></div>' +
            '<div class="dw__body" style="padding:0">' + row('Amount received', F.usd(p2.net) + ' USDC') + row('Performance fee paid', F.usd(p2.fee)) + '</div>' +
            '<a class="btn btn--outline btn--block" href="#" data-close>View transaction</a>';
          S.toast('Withdrawal confirmed · ' + F.usd(p2.net, 0));
        }, 1800);
      }
    }
    render();
  }

  C.flows = { deposit: deposit, withdraw: withdraw, blocked: blocked, quote: quote, preview: preview, GAS: GAS };
})();
