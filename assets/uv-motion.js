/* ==========================================================================
   uv-motion.js — motion & micro-interaction runtime (pairs with uv-motion.css)
     1. click ripple on buttons
     2. clickable cards get .uvm-lift; featured cards get a pointer tilt
     3. scroll reveal with per-group stagger, for sections the page's own
        .rv system does not already cover, plus lists rendered later by JS
     4. tab panels and <details> open/close smoothly
     5. dropdown + drawer stagger indices, lazy image fade
   Everything is skipped under prefers-reduced-motion except the card
   classes (which then only change shadows). Content is never left hidden:
   reveal has a timed safety net and a print hook.
   Revert: delete the <script> line for this file and the uv-motion.css link.
   ========================================================================== */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  var RM = false, FINE = false;
  try { RM = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  try { FINE = matchMedia('(hover: hover) and (pointer: fine)').matches; } catch (e) {}
  var EASE = 'cubic-bezier(.16,1,.3,1)';
  var hasWAAPI = typeof Element !== 'undefined' && !!Element.prototype.animate;
  function all(sel, ctx) { return Array.prototype.slice.call((ctx || d).querySelectorAll(sel)); }
  function shown(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }

  /* ---- 1. ripple ------------------------------------------------------- */
  var BTN = '.btn,.btn-fill,.btn-line,.btn-login,.srch-go,.apply-chip,.md-apply,.md-login,.md-lang,.hcta,.pk-add,' +
    '.uv-send,.mbcta,.pfind-all,.ggo,.next,.back,.primary,.ghost,.fbtn,.ck button,.addrow,.lnav a,.pf-lk,.pf-act button';
  function ripple(e) {
    if (e.button) return;
    var b = e.target.closest && e.target.closest(BTN);
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    var r = b.getBoundingClientRect();
    if (r.width < 28 || r.height < 18) return;
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
    var x = e.clientX - r.left, y = e.clientY - r.top;
    var s = 2 * Math.sqrt(Math.pow(Math.max(x, r.width - x), 2) + Math.pow(Math.max(y, r.height - y), 2));
    var host = d.createElement('span');
    host.className = 'uvm-rip';
    host.setAttribute('aria-hidden', 'true');
    var i = d.createElement('i');
    i.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' + (x - s / 2) + 'px;top:' + (y - s / 2) + 'px';
    host.appendChild(i);
    b.insertBefore(host, b.firstChild);
    setTimeout(function () { if (host.parentNode) host.parentNode.removeChild(host); }, 700);
  }

  /* ---- 2. cards ---------------------------------------------------------- */
  var CARD = '[class*="card"],.news-feat,.ev-item,.qac,.cc,.dc,.dr-cell,.ritem,.tl-item,.step,.pk,.tcard,.jb,.job';
  var NO_LIFT = '.dm-card,.mg-c,.dm-cards,.map-card,.ck';            // already lift, or not cards
  var TILT = '.scard,.fi-card,.news-feat';
  function isClickable(el) {
    if (el.matches('a[href],button,[role=button],[data-course],[data-goto],[data-opencourse]')) return true;
    return getComputedStyle(el).cursor === 'pointer';
  }
  function markCards(ctx) {
    all(CARD, ctx).forEach(function (el) {
      if (el.classList.contains('uvm-lift') || el.matches(NO_LIFT)) return;
      if (el.closest('header,nav,footer,.dd,.mdraw,#srch,#uvChat,.uv-asst')) return;
      if (el.querySelector(CARD)) return;                            // a container of cards, not a card
      if (!isClickable(el)) return;
      el.classList.add('uvm-lift');
      if (FINE && !RM && el.matches(TILT) && el.offsetWidth < 700) tilt(el);   // wide cards tilt too far
    });
  }
  function tilt(el) {
    var raf = 0, MAX = 3;
    el.classList.add('uvm-tilt');
    if (el.parentElement) el.parentElement.style.perspective = '1100px';
    el.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = el.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(function () {
        el.classList.add('uvm-tilting');
        var ax = -py, ay = px, m = Math.sqrt(ax * ax + ay * ay) || 1;
        el.style.rotate = (ax / m).toFixed(3) + ' ' + (ay / m).toFixed(3) + ' 0 ' + (Math.min(m, 0.71) * 2 * MAX).toFixed(2) + 'deg';
      });
    });
    el.addEventListener('pointerleave', function () {
      cancelAnimationFrame(raf);
      el.classList.remove('uvm-tilting');
      el.style.rotate = '';
    });
  }

  /* ---- 3. scroll reveal -------------------------------------------------- */
  var io = null, pending = [];
  var SKIP_SECT = '.phead,.hero,#hero,.subnav,.pnl,.uv-asst,#uvChat';
  function settle(el) {
    // drop the reveal classes once played so the element's own transitions return
    var delay = parseFloat(el.style.getPropertyValue('--uvm-d')) || 0;
    setTimeout(function () {
      el.classList.remove('uvm-r', 'uvm-in');
      el.style.removeProperty('--uvm-d');
    }, delay + 950);
  }
  function show(el) { el.classList.add('uvm-in'); settle(el); }
  function hide(el, idx) {
    if (el.classList.contains('uvm-r') || el.classList.contains('rv') || el.classList.contains('uvsplit') ||
        el.classList.contains('uvrise')) return;
    var r = el.getBoundingClientRect();
    // already on screen on a slow load: leave it, hiding it now would flicker
    if (r.top < innerHeight && r.bottom > 0 && performance.now() > 1500) return;
    el.style.setProperty('--uvm-d', Math.min(idx || 0, 8) * 70 + 'ms');
    el.classList.add('uvm-r');
    pending.push(el);
    io.observe(el);
  }
  function isGroup(el) {
    if (el.children.length < 2 || el.children.length > 40) return false;
    var cs = getComputedStyle(el);
    return cs.display.indexOf('grid') > -1 || (cs.display.indexOf('flex') > -1 && cs.flexWrap === 'wrap' && el.children.length > 2);
  }
  function stagger(group) {
    var i = 0;
    Array.prototype.forEach.call(group.children, function (c) {
      if (c.tagName === 'SCRIPT' || c.tagName === 'TEMPLATE' || !shown(c)) return;
      hide(c, i++);
    });
  }
  function revealSection(sec) {
    if (sec.matches(SKIP_SECT) || sec.closest('header,footer,#srch,.mdraw')) return;
    var w = sec.querySelector(':scope > .wrap') || sec;
    if (w.children.length === 1 && !isGroup(w.children[0]) && w.children[0].children.length > 1) w = w.children[0];
    if (sec.querySelector('.rv')) {
      // the page's own system reveals the blocks; add a cascade inside its grids
      all('.rv', sec).forEach(function (rv) { if (isGroup(rv) && rv.children.length > 2) stagger(rv); });
      return;
    }
    var i = 0;
    Array.prototype.forEach.call(w.children, function (c) {
      if (/^(SCRIPT|STYLE|TEMPLATE|NAV)$/.test(c.tagName) || !shown(c)) return;
      if (isGroup(c)) stagger(c); else hide(c, i++);
    });
  }
  function initReveal() {
    io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        show(e.target);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
    all('body > section, main > section, main > div > section, body > main > .wrap > section, .bm-panel > section, .v10sec')
      .forEach(revealSection);
    // safety net: IO can stall (background tabs, capture tools, restored pages),
    // so a throttled scroll sweep and two timed passes show whatever is on screen
    var net = function () {
      pending = pending.filter(function (el) {
        if (!el.classList.contains('uvm-r') || el.classList.contains('uvm-in')) return false;
        var r = el.getBoundingClientRect();
        // on screen, or already scrolled past (a fast fling or an anchor jump)
        if (r.top < innerHeight * 0.95) { io.unobserve(el); show(el); return false; }
        return true;
      });
    };
    var swT = 0;
    addEventListener('scroll', function () {
      if (swT || !pending.length) return;
      swT = setTimeout(function () { swT = 0; net(); }, 90);
    }, { passive: true });
    addEventListener('load', function () { setTimeout(net, 1400); });
    setTimeout(net, 2600);
    addEventListener('beforeprint', function () { pending.forEach(function (el) { el.classList.add('uvm-in'); }); });
  }

  /* lists that scripts render later (filters, calendars, directories) */
  var LIVE_SKIP = 'header,nav,footer,#srch,#srchRes,.mdraw,#uvChat,.uv-log,.uv-asst,#uvToast,.ck,.dd,select,datalist,table';
  function watchLists() {
    var queue = new Map(), t = 0;
    var mo = new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        Array.prototype.forEach.call(m.addedNodes, function (n) {
          if (n.nodeType !== 1 || n.classList.contains('uvm-rip') || n.closest(LIVE_SKIP)) return;
          var p = n.parentElement;
          if (!p || !(p.closest('main') || p.closest('body > section'))) return;
          if (!queue.has(p)) queue.set(p, []);
          queue.get(p).push(n);
        });
        if (m.addedNodes.length && !shown(m.target)) queue.delete(m.target);
      });
      clearTimeout(t);
      t = setTimeout(flush, 0);
    });
    function flush() {
      queue.forEach(function (nodes, p) {
        if (nodes.length < 2 || nodes.length > 80 || !isGroup(p)) return;
        nodes.slice(0, 40).forEach(function (n, i) {
          if (!n.isConnected) return;
          n.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }],
            { duration: 420, delay: Math.min(i * 24, 320), easing: EASE, fill: 'backwards' });
        });
        markCards(p);
      });
      queue.clear();
    }
    mo.observe(d.body, { childList: true, subtree: true });
  }

  /* ---- 4. tab panels + <details> ---------------------------------------- */
  function watchPanels() {
    var panels = all('[role=tabpanel],.pnl,.bm-panel');
    if (!panels.length) return;
    var vis = new Map();
    panels.forEach(function (p) { vis.set(p, shown(p)); });
    var mo = new MutationObserver(function () {
      panels.forEach(function (p) {
        var now = shown(p), was = vis.get(p);
        vis.set(p, now);
        if (now && !was) {
          p.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }],
            { duration: 420, easing: EASE });
          markCards(p);
        }
      });
    });
    panels.forEach(function (p) { mo.observe(p, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] }); });
  }
  function smoothDetails() {
    all('details').forEach(function (dt) {
      var sm = dt.querySelector(':scope > summary');
      if (!sm || dt.closest('#srch,.mdraw')) return;
      sm.addEventListener('click', function (e) {
        if (e.defaultPrevented) return;
        e.preventDefault();
        if (dt._uvm) dt._uvm.cancel();
        var from = dt.offsetHeight, opening = !dt.open;
        dt.open = true;
        if (!opening) dt.open = false;
        var to = dt.offsetHeight;
        dt.open = true;                                   // keep content visible while it animates
        dt.style.overflow = 'hidden';
        var a = dt._uvm = dt.animate({ height: [from + 'px', to + 'px'] }, { duration: 340, easing: EASE });
        a.onfinish = function () {
          dt.open = opening;
          dt.style.overflow = '';
          dt._uvm = null;
        };
        a.oncancel = function () { dt.style.overflow = ''; };
      });
    });
  }

  /* ---- 5. nav indices, images, reading progress ------------------------- */
  function navIndices() {
    all('.mnav .dd').forEach(function (dd) {
      all('a', dd).forEach(function (a, i) { a.style.setProperty('--uvm-i', Math.min(i, 10)); });
    });
    var n = 0;
    all('.mdraw .md-b > *, .mdraw .md-a > *').forEach(function (el) { el.style.setProperty('--uvm-i', Math.min(n++, 12)); });
  }
  function lazyImages() {
    all('img[loading="lazy"]').forEach(function (im) {
      if (im.complete && im.naturalWidth) return;
      if (im.closest('header,.dd,.mdraw')) return;
      var p = im.parentElement;
      var sk = p && p.children.length === 1 && p.tagName !== 'A' && p.offsetHeight > 40;
      im.classList.add('uvm-img');
      if (sk) p.classList.add('uvm-sk');
      var done = function () {
        im.classList.add('uvm-img-in');
        if (sk) p.classList.remove('uvm-sk');
        setTimeout(function () { im.classList.remove('uvm-img', 'uvm-img-in'); }, 700);
      };
      im.addEventListener('load', done, { once: true });
      im.addEventListener('error', done, { once: true });
      if (im.complete) done();
    });
  }
  /* ---- run ----------------------------------------------------------------- */
  function run() {
    var safe = function (fn) { try { fn(); } catch (e) { if (window.console) console.warn('uv-motion:', e); } };
    safe(function () { markCards(d); });
    safe(navIndices);
    setTimeout(function () { safe(navIndices); }, 600);          // site.js may still be building the drawer
    if (RM) return;
    d.addEventListener('pointerdown', ripple, { passive: true });
    if ('IntersectionObserver' in window) safe(initReveal);
    if (hasWAAPI && 'MutationObserver' in window) { safe(watchLists); safe(watchPanels); safe(smoothDetails); }
    safe(lazyImages);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', run);
  else run();
})();
