/* Faculty photo carousel: one-card steps with responsive four/three/two/one-card views. */
(function () {
  'use strict';
  document.querySelectorAll('.faculty-carousel').forEach(function (carousel) {
    var viewport = carousel.querySelector('.faculty-carousel-viewport');
    var track = carousel.querySelector('.faculty-carousel-track');
    var cards = Array.prototype.slice.call(carousel.querySelectorAll('.faculty-card'));
    var prev = carousel.querySelector('[data-faculty-prev]');
    var next = carousel.querySelector('[data-faculty-next]');
    var index = 0;
    if (!viewport || !track || !cards.length || !prev || !next) return;

    function metrics() {
      var style = window.getComputedStyle(track);
      var gap = parseFloat(style.columnGap || style.gap) || 0;
      var step = cards[0].getBoundingClientRect().width + gap;
      var visible = Math.max(1, Math.floor((viewport.clientWidth + gap) / step + 0.001));
      return { step: step, visible: visible, max: Math.max(0, cards.length - visible) };
    }
    function render() {
      var m = metrics();
      index = Math.min(index, m.max);
      var sign = window.getComputedStyle(track).direction === 'rtl' ? 1 : -1;
      track.style.transform = 'translate3d(' + (sign * index * m.step) + 'px,0,0)';
      prev.disabled = index <= 0;
      next.disabled = index >= m.max;
      carousel.classList.toggle('is-at-start', index <= 0);
      carousel.classList.toggle('is-at-end', index >= m.max);
    }
    prev.addEventListener('click', function () { index = Math.max(0, index - 1); render(); });
    next.addEventListener('click', function () { index = Math.min(metrics().max, index + 1); render(); });
    window.addEventListener('resize', render, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(render).observe(viewport);
    render();
  });
})();
