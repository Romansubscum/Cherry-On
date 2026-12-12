/*
 * WordReveal: headings appear word by word, blur and slide in.
 *
 *   each word   opacity 0 -> 1, rise .36em -> 0, blur 5px -> 0
 *   timing      520ms per word, 44ms between words, cubic-bezier(.2, .72, .22, 1)
 *
 * The words are spans (.w) inside the heading (.wsplit); the motion itself is CSS
 * (see .wsplit in css/style.css). A heading plays when it gets .is-in; the start
 * delay comes from --wd on the heading, each word adds --wi * 44ms.
 *
 *   WordReveal.auto(opts)   static pages: split every h1/h2 once, then
 *                           - hero headings (.reveal-hero) play on load (body.is-loaded)
 *                             at the delay their fade had, replacing that fade
 *                           - headings inside a scroll-reveal block (.reveal) play
 *                             when the block fires its 'reveal' event
 *                           - the rest play when they scroll into view
 *   WordReveal.watch(root)  rendered UI (an app): splits headings as they are added;
 *                           a heading whose text was already shown on this page
 *                           (a re-render after a state change) appears at once
 *                           instead of replaying.
 *
 * Words joined by &nbsp; stay one span. <br> and nested inline elements are kept.
 * Skip a heading with data-no-split on it or on any ancestor.
 * prefers-reduced-motion: headings are shown complete, nothing moves.
 */
(function () {
  'use strict';
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SEL = 'h1, h2';

  function wrap(node, list) {
    Array.prototype.slice.call(node.childNodes).forEach(function (n) {
      if (n.nodeType === 1) {
        if (n.tagName !== 'BR' && !n.classList.contains('sr-only') && !n.classList.contains('w')) wrap(n, list);
        return;
      }
      if (n.nodeType !== 3 || !/\S/.test(n.nodeValue)) return;
      var frag = document.createDocumentFragment();
      n.nodeValue.split(/([ \t\n\r]+)/).forEach(function (part) {
        if (!part) return;
        if (!/\S/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        var s = document.createElement('span');
        s.className = 'w'; s.textContent = part;
        list.push(s); frag.appendChild(s);
      });
      n.parentNode.replaceChild(frag, n);
    });
  }

  // split one heading into word spans; returns false if there is nothing to animate
  function split(h) {
    if (h.classList.contains('wsplit')) return true;
    if (h.closest('[data-no-split]')) return false;
    var words = [];
    wrap(h, words);
    if (!words.length) return false;
    words.forEach(function (w, i) { w.style.setProperty('--wi', i); });
    h.classList.add('wsplit');
    return true;
  }
  function play(h, delay) {
    if (delay != null) h.style.setProperty('--wd', delay);
    h.classList.add('is-in');
  }
  function show(h) { h.classList.add('wsplit--now', 'is-in'); }

  var io = reduced || !window.IntersectionObserver ? null : new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { play(e.target); io.unobserve(e.target); } });
  }, { threshold: 0.2, rootMargin: '0px 0px -6% 0px' });
  function whenVisible(h) { if (io) io.observe(h); else show(h); }

  function auto(o) {
    o = o || {};
    var heroCls = o.hero || 'reveal-hero', blockCls = o.block || 'reveal', ev = o.event || 'reveal';
    Array.prototype.slice.call((o.root || document).querySelectorAll(o.selector || SEL)).forEach(function (h) {
      if (!split(h)) return;
      if (reduced) { show(h); return; }
      // hero: take over the heading's (or its lines') fade, keep its place in the load sequence
      var rh = h.classList.contains(heroCls) ? h : h.querySelector('.' + heroCls);
      if (rh) {
        h.style.setProperty('--wd', rh.style.getPropertyValue('--d') || '0.3s');
        h.classList.remove(heroCls);
        Array.prototype.slice.call(h.querySelectorAll('.' + heroCls)).forEach(function (el) { el.classList.remove(heroCls); });
        h.classList.add('wsplit--hero');
        return;
      }
      var host = h.closest('.' + blockCls);
      if (host) {
        // the block's own stagger (--d) may be set later, so read it when it fires
        host.addEventListener(ev, function () {
          play(h, 'calc(' + (host.style.getPropertyValue('--d') || '0s') + ' + 0.08s)');
        }, { once: true });
        return;
      }
      whenVisible(h);
    });
  }

  function watch(root, o) {
    o = o || {};
    root = root || document.body;
    var seen = {}, page = o.key || location.pathname, sel = o.selector || SEL;
    function scan() {
      Array.prototype.slice.call(root.querySelectorAll(sel)).forEach(function (h) {
        if (h.classList.contains('wsplit')) return;
        var key = page + '|' + h.textContent.replace(/\s+/g, ' ').trim();
        if (!split(h)) return;
        if (reduced || seen[key]) { show(h); return; }
        seen[key] = 1;
        var r = h.getBoundingClientRect();
        if (r.height && r.bottom > 0 && r.top < innerHeight) {
          // two frames so the hidden state is painted before the transition starts
          requestAnimationFrame(function () { requestAnimationFrame(function () { play(h); }); });
        } else whenVisible(h);
      });
    }
    scan();
    // runs before the next paint, so a fresh heading never flashes in full first
    new MutationObserver(scan).observe(root, { childList: true, subtree: true });
  }

  window.WordReveal = { split: split, play: play, show: show, whenVisible: whenVisible, auto: auto, watch: watch };
})();
