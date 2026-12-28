/*
 * Lines: copy that breaks into even lines at any width.
 *
 * The evening out itself is CSS (text-wrap: balance, see the base rules in css/style.css).
 * This file only says which words belong together, so the HTML keeps plain spaces and hyphens:
 *
 *   short words   "the range", "of a vault", "14 Sep": an article, a preposition or a number
 *                 stays with the word after it and never hangs at the end of a line
 *   compounds     "re-bracket", "delta-neutral", "ARB/USDC": no break inside
 *   last words    the last three words of a long paragraph stay together: browsers do not
 *                 balance text over six lines or so
 *
 *   C.lines(root)         one pass, safe to repeat; the page itself is done on load
 *   C.lines.watch(root)   the same for markup that scripts add later (the app)
 *
 * h1 and h2 are left out: js/word-reveal.js splits them into words, and their breaks are
 * set by hand in the HTML with &nbsp;. Switch it off anywhere with data-lines="off".
 */
(function () {
  'use strict';
  var C = window.Cherry = window.Cherry || {};
  var NB = '\u00a0';
  var BLOCKS = 'p, li, dd, dt, td, th, figcaption, small, h3, h4, label, summary, blockquote, .call__d, .perm__v, .trio__item > span';
  var SKIP = 'h1, h2, code, pre, script, style, textarea, select, svg, canvas, .katex, .nb, .w, [data-lines="off"]';
  var ALWAYS = /^[(“‘"']?(?:a|an|\d{1,3})$/i, SHORT = /^[(“‘"']?(?:the|of|to|in|on|at|by|or|as|and|for)$/i;

  // "re-bracket," or "ARB/USDC"; addresses, paths and emails are left alone
  function compound(w) { return w.length < 28 && (/[A-Za-z]-[A-Za-z]/.test(w) || /^\W?[A-Za-z]{2,6}\/[A-Za-z]{2,6}\W?$/.test(w)) && !/[@_:]|\/.*\//.test(w); }
  function inlineAfter(n) {
    var e = n.nextSibling;
    return !!(e && e.nodeType === 1 && e.tagName !== 'BR' && /\S/.test(e.textContent) && /^inline/.test(getComputedStyle(e).display));
  }

  // a long word or a compound is only tied to an article: in a narrow column "for stablecoins" would tear the line before it
  function ties(w, next) { return ALWAYS.test(w) || SHORT.test(w) && next.length < 11 && !/[-/]/.test(next); }

  // words at even places, the gaps between them at odd ones
  function words(n) { return n.nodeValue.split(/([ \t\r\n]+)/); }

  function join(n, last) {
    var p = words(n), i, run = 0, was = n.nodeValue, now;
    if (p.length < 3) return n.nodeValue;
    for (i = p.length - 2; i > 0; i -= 2) {
      // in "and for the range" the last two gaps close and "and" stays free
      if (p[i - 1] === '/' || p[i + 1] === '/') { p[i] = NB; run = 0; }
      else if (run < 2 && ties(p[i - 1], p[i + 1]) && (p[i + 1] || inlineAfter(n))) { p[i] = NB; run++; } else run = 0;
    }
    if (last && p.length > 9 && p[p.length - 1]) {
      i = p.length - 2;
      p[i] = NB;
      if ((p[i - 3] + p[i - 1] + p[i + 1]).length < 21) p[i - 2] = NB;
    }
    now = p.join('');
    if (now !== was) n.nodeValue = now;
    return now;
  }

  function hold(n) {
    var p = n.nodeValue.split(/([ \t\r\n\u00a0]+)/), f, text = '';
    // in a flex row the word would become an item of its own and shift the gaps
    if (!p.some(compound) || /flex|grid/.test(getComputedStyle(n.parentNode).display)) return;
    f = document.createDocumentFragment();
    p.forEach(function (w) {
      if (!compound(w)) { text += w; return; }
      if (text) f.appendChild(document.createTextNode(text));
      text = '';
      // a tag of its own: the site styles plain spans in many places (footnote numbers, card labels)
      var s = document.createElement('c-nb');
      s.className = 'nb'; s.textContent = w; f.appendChild(s);
    });
    if (text) f.appendChild(document.createTextNode(text));
    n.parentNode.replaceChild(f, n);
  }

  function pass(root) {
    if (!root || !root.ownerDocument && root.nodeType !== 9) return;
    root = root.nodeType === 9 ? root.body : root;
    var t = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [], ends = new Map(), n, b;
    while ((n = t.nextNode())) {
      if (!/\S/.test(n.nodeValue) || !n.parentElement) continue;
      b = n.parentElement.closest(BLOCKS);
      if (!b || n.parentElement.closest(SKIP)) continue;
      list.push(n); ends.set(b, n);
    }
    list.forEach(function (n) {
      var b = n.parentElement.closest(BLOCKS), s = join(n, ends.get(b) === n && b.textContent.length > 190);
      if (/[-/]/.test(s)) hold(n);
    });
  }

  C.lines = pass;
  C.lines.watch = function (root) {
    pass(root);
    // runs before the next paint, so new copy never jumps from one set of lines to another
    new MutationObserver(function (all) {
      var seen = new Set();
      all.forEach(function (m) { if (m.addedNodes.length) seen.add(m.target); });
      seen.forEach(function (el) { if (el.isConnected && el.nodeType === 1) pass(el); });
    }).observe(root, { childList: true, subtree: true });
  };
  pass(document);
})();
