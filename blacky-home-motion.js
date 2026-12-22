/* Blacky homepage motion: floating hero Blacky, one hero parallax layer, fade-up entrances.
   This supplements blacky-sprite.js on the home page only. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  if (!document.body) return;

  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- hero Blacky floats gently on load ---- */
  function heroFloat() {
    var hb = $('hero-blacky');
    if (!hb) return;
    if (calm) {
      hb.classList.add('float-static');
      return;
    }
    var t = 0;
    function frame() {
      if (!hb.parentNode) return;
      t += 0.025;
      var dy = Math.sin(t) * 6;
      hb.style.transform = 'translateY(' + dy.toFixed(1) + 'px)';
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---- hero parallax on the first scroll out of the hero ---- */
  function heroParallaxOnce() {
    if (calm) return;
    var hero = document.querySelector('.hero');
    if (!hero) return;
    var layer = hero.querySelector('.hero-parallax');
    if (!layer) return;
    var base = 0.10;
    var done = false;
    function onScroll() {
      if (done) return;
      var sy = window.scrollY || window.pageYOffset || 0;
      var p = Math.min(1, sy / (hero.clientHeight || 1));
      if (p < 0.05) return;
      done = true;
      layer.style.transform = 'translateY(' + (-sy * base).toFixed(1) + 'px)';
    }
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---- fade-up on scroll ---- */
  function fadeUp() {
    var SEL = '.rv';
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });
    document.querySelectorAll(SEL).forEach(function (el) { io.observe(el); });
  }

  if (calm) {
    var hb = $('hero-blacky');
    if (hb) hb.classList.add('float-static');
    return;
  }

  heroFloat();
  heroParallaxOnce();
  fadeUp();
})();
