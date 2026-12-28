/*
 * Support pages: the FAQ search and the access request form.
 * Each block looks for its own data-attribute. Load after main.js and pages.js.
 */
(function () {
  'use strict';
  var C = window.Cherry;
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }

  /* ---------------- FAQ: search, deep links ---------------- */
  var faq = $('[data-faq]');
  if (faq) (function () {
    var items = $$('[data-qa]', faq), input = $('[data-faq-q]', faq), count = $('[data-faq-count]', faq), none = $('[data-faq-none]', faq), before = null;
    // js/lines.js ties words together with no-break spaces: a search has to match them too
    function plain(el) { return el.textContent.replace(/\u00a0/g, ' '); }
    items.forEach(function (d) { d.__q = $('summary span', d); d.__title = plain(d.__q); d.__text = plain(d).toLowerCase(); });
    function mark(d, q) {
      var s = d.__title, i = q ? s.toLowerCase().indexOf(q) : -1;
      d.__q.textContent = s;
      if (i < 0) return;
      var m = document.createElement('mark'); m.textContent = s.slice(i, i + q.length);
      d.__q.textContent = s.slice(0, i); d.__q.appendChild(m); d.__q.appendChild(document.createTextNode(s.slice(i + q.length)));
    }
    function run() {
      var q = input.value.trim().toLowerCase(), n = 0;
      if (q && !before) before = items.map(function (d) { return d.open; });
      items.forEach(function (d, i) {
        var hit = !q || d.__text.indexOf(q) >= 0;
        d.hidden = !hit; if (hit) n++;
        mark(d, q);
        if (!q && before) d.open = before[i];
      });
      // one or two matches are worth opening right away
      if (q && n && n <= 2) items.forEach(function (d) { if (!d.hidden) d.open = true; });
      if (!q) before = null;
      // a shorter list must not leave the reader below its end
      var top = faq.getBoundingClientRect().top;
      if (q && top < -8) window.scrollTo({ top: window.scrollY + top - 60, behavior: 'instant' });
      $$('.qgroup', faq).forEach(function (g) { g.hidden = !$$('[data-qa]', g).some(function (d) { return !d.hidden; }); });
      none.hidden = n > 0;
      count.textContent = q ? n + (n === 1 ? ' answer' : ' answers') : '';
    }
    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) { if (e.key === 'Escape' && input.value) { input.value = ''; run(); e.preventDefault(); } });
    // "/" jumps to the search, as in most documentation
    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
      e.preventDefault(); input.focus();
    });
    function openHash() { var d = location.hash && document.getElementById(location.hash.slice(1)); if (d && d.matches('[data-qa]')) d.open = true; }
    openHash(); window.addEventListener('hashchange', openHash);
  })();

  /* ---------------- access request ----------------
     Sent through C.sendAccess (js/main.js) to the address in js/links.js. */
  var form = $('[data-ask]');
  if (form) (function () {
    var KEY = 'cherry-access-email', card = $('[data-pass-card]'), done = $('[data-asked]');
    // the short form on the other pages passes the email along
    try { var saved = sessionStorage.getItem(KEY); if (saved && !form.elements.email.value) form.elements.email.value = saved; } catch (e) {}
    var pass = card && C.GlyphPass ? C.GlyphPass(card, form) : null;
    var MSG = {
      entity: function (v) { return v ? '' : 'Choose an entity type.'; },
      size: function (v) { return v ? '' : 'Choose a size. A rough range is enough.'; },
      chain: function (v) { return v ? '' : 'Choose the chain you use most.'; },
      email: function (v) { return !v ? 'Enter a work email.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'This email is missing something. It should look like you@fund.com.'; },
      wallet: function (v) { return !v ? 'Enter the wallet to approve.' : /^0x[0-9a-fA-F]{40}$/.test(v) ? '' : 'A wallet address starts with 0x and has 42 characters. This one has ' + v.length + '.'; }
    };
    function value(n) { return String(form.elements[n].value || '').trim(); }
    function check(n) {
      var box = $('[data-field-name="' + n + '"]', form), text = MSG[n](value(n)), err = $('[data-err]', box);
      box.classList.toggle('is-bad', !!text); err.textContent = text;
      $$('input', box).forEach(function (i) { i.setAttribute('aria-invalid', String(!!text)); });
      return !text;
    }
    Object.keys(MSG).forEach(function (n) {
      var box = $('[data-field-name="' + n + '"]', form);
      box.addEventListener('focusout', function (e) { if (!box.contains(e.relatedTarget) && value(n)) check(n); });
      box.addEventListener('input', function () { if (box.classList.contains('is-bad')) check(n); });
    });
    $$('[data-ask-demo]').forEach(function (el) { el.hidden = !C.accessDemo; });
    var submit = $('[type="submit"]', form), fail = $('[data-ask-fail]', form), busy = false;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = Object.keys(MSG).filter(function (n) { return !check(n); });
      if (bad.length) { var f = $('[data-field-name="' + bad[0] + '"] input', form); f.focus(); return; }
      if (busy) return;
      busy = true; fail.hidden = true; submit.setAttribute('aria-busy', 'true'); submit.textContent = 'Sending…';
      function free() { busy = false; submit.removeAttribute('aria-busy'); submit.textContent = 'Submit request'; }
      C.sendAccess({ entity: value('entity'), size: value('size'), chain: value('chain'), email: value('email'), wallet: value('wallet'), note: value('note') }).then(function () {
        free();
        $('[data-asked-mail]', done).textContent = value('email');
        form.hidden = true; done.hidden = false; done.focus({ preventScroll: true });
        if (pass) pass.send();
        var r = done.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight) done.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, function () { free(); fail.hidden = false; });
    });
    $('[data-asked-edit]', done).addEventListener('click', function () {
      done.hidden = true; form.hidden = false; if (pass) pass.edit(); form.elements.email.focus();
    });
  })();
})();
