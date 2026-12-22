/* Cat games: Catch the Fish, Cat Memory and Cat Quiz. No libraries. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- 1. Catch the Fish ---------- */
  const arena = $('catch-arena');
  if (arena) {
    const basket = $('catch-basket'), msg = $('catch-msg');
    const scoreEl = $('catch-score'), timeEl = $('catch-time'), bestEl = $('catch-best'), startBtn = $('catch-start');
    const BEST_KEY = 'bcw_catch_best';
    let W = 0, H = 0, bx = 0, playing = false, score = 0, fish = [], lastT = 0, timeLeft = 30, spawnT = 0, raf = 0, endT = 0;
    let best = 0;
    try { best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { best = 0; }
    if (bestEl) bestEl.textContent = best;

    const drawBasket = () => { basket.style.left = Math.max(0, Math.min(Math.max(0, W - 52), bx - 48)) + 'px'; };
    const measure = () => { W = arena.clientWidth; H = arena.clientHeight; if (!playing) { bx = W / 2; drawBasket(); } };
    const setFromPointer = clientX => {
      const r = arena.getBoundingClientRect();
      bx = Math.max(48, Math.min(r.width - 48, clientX - r.left));
      drawBasket();
    };
    arena.addEventListener('pointermove', e => { if (playing) setFromPointer(e.clientX); });
    arena.addEventListener('pointerdown', e => { if (playing) setFromPointer(e.clientX); });

    const keys = {}, hold = {};
    addEventListener('keydown', e => {
      if (!playing || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      if (document.activeElement === arena || document.activeElement === document.body) { e.preventDefault(); keys[e.key] = true; }
    });
    addEventListener('keyup', e => { keys[e.key] = false; });
    document.querySelectorAll('[data-catch-move]').forEach(b => {
      const d = parseInt(b.dataset.catchMove, 10);
      const on = e => { if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); hold[d] = true; };
      const off = () => { hold[d] = false; };
      b.addEventListener('pointerdown', on);
      b.addEventListener('keydown', on);
      ['pointerup', 'pointerleave', 'pointercancel', 'blur', 'keyup'].forEach(ev => b.addEventListener(ev, off));
    });

    const spawn = () => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      el.setAttribute('viewBox', '0 0 8 8');
      el.setAttribute('class', 'catch-fish');
      el.setAttribute('aria-hidden', 'true');
      const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      u.setAttribute('href', '#fish');
      el.append(u);
      const x = 8 + Math.random() * 84;
      const f = { x, y: -32, v: 105 + Math.random() * 85 + (30 - timeLeft) * 4, el };
      el.style.left = x + '%';
      el.style.top = '-32px';
      arena.append(el);
      fish.push(f);
    };
    const stop = () => { playing = false; cancelAnimationFrame(raf); clearInterval(endT); };
    const finish = () => {
      stop();
      fish.forEach(f => f.el.remove()); fish = [];
      msg.hidden = false;
      msg.textContent = `Time! You caught ${score} fish. ${score > best ? 'New best score!' : 'Press "Play again" to beat it.'}`;
      if (score > best) { best = score; bestEl.textContent = best; try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { } }
      startBtn.textContent = 'Play again';
      arena.classList.remove('playing');
    };
    const loop = t => {
      if (!playing) return;
      const dt = Math.min(.05, (t - lastT) / 1000 || 0);
      lastT = t;
      let dir = 0;
      if (keys.ArrowLeft || hold[-1]) dir -= 1;
      if (keys.ArrowRight || hold[1]) dir += 1;
      if (dir) { bx = Math.max(48, Math.min(W - 48, bx + dir * 460 * dt)); drawBasket(); }
      spawnT -= dt;
      if (spawnT <= 0) { spawn(); spawnT = Math.max(.38, .82 - (30 - timeLeft) * .012); }
      const catchTop = H - 150, catchBottom = H - 40, basketY = H - 84;
      for (let i = fish.length - 1; i >= 0; i--) {
        const f = fish[i];
        f.y += f.v * dt;
        f.el.style.top = f.y + 'px';
        const fx = (f.x / 100) * W;
        if (f.y >= catchTop && f.y <= catchBottom && Math.abs(fx - bx) < 56) {
          f.el.remove(); fish.splice(i, 1); score++; scoreEl.textContent = score;
          basket.classList.remove('pop'); void basket.offsetWidth; basket.classList.add('pop');
          continue;
        }
        if (f.y > H + 24) { f.el.remove(); fish.splice(i, 1); }
      }
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      stop();
      measure();
      fish.forEach(f => f.el.remove()); fish = [];
      score = 0; timeLeft = 30; spawnT = .2;
      scoreEl.textContent = '0'; timeEl.textContent = '30';
      msg.hidden = true;
      arena.classList.add('playing');
      startBtn.textContent = 'Playing...';
      playing = true; bx = W / 2; drawBasket();
      lastT = performance.now();
      raf = requestAnimationFrame(loop);
      endT = setInterval(() => {
        timeLeft -= 1;
        timeEl.textContent = Math.max(0, timeLeft);
        if (timeLeft <= 0) finish();
      }, 1000);
    };
    startBtn.addEventListener('click', start);
    addEventListener('resize', measure);
    measure();
  }

  /* ---------- 2. Cat Memory ---------- */
  const memGrid = $('memory-grid');
  if (memGrid) {
    const status = $('memory-status'), reset = $('memory-reset');
    const cats = [
      ['../assets/images/gallery-tabby.jpg', 'Tabby cat'],
      ['../assets/images/gallery-kitten.jpg', 'Kitten'],
      ['../assets/images/gallery-black.jpg', 'Black cat'],
      ['../assets/images/gallery-calico.jpg', 'Calico cat'],
      ['../assets/images/species/persian-cat.jpg', 'Persian cat'],
      ['../assets/images/species/maine-coon.jpg', 'Maine Coon'],
    ];
    let first = null, lock = false, moves = 0, pairs = 0;
    const drawStatus = () => { status.textContent = `Moves ${moves} · Pairs ${pairs} of ${cats.length}`; };
    const flip = b => {
      if (lock || b.classList.contains('open') || b.classList.contains('match')) return;
      b.classList.add('open');
      b.setAttribute('aria-label', b.querySelector('img').alt + ', face up');
      if (!first) { first = b; return; }
      moves += 1;
      if (first.dataset.pair === b.dataset.pair) {
        first.classList.add('match'); b.classList.add('match');
        first.disabled = true; b.disabled = true;
        first = null; pairs += 1;
        drawStatus();
        if (pairs === cats.length) status.textContent = `You matched all ${cats.length} pairs in ${moves} moves. Well done!`;
      } else {
        lock = true;
        const a = first; first = null;
        setTimeout(() => {
          a.classList.remove('open'); b.classList.remove('open');
          a.setAttribute('aria-label', 'Cat card, face down'); b.setAttribute('aria-label', 'Cat card, face down');
          lock = false;
        }, 760);
      }
    };
    const build = () => {
      first = null; lock = false; moves = 0; pairs = 0;
      drawStatus();
      const deck = [];
      cats.forEach((c, i) => { deck.push({ i, c }); deck.push({ i, c }); });
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
      memGrid.innerHTML = '';
      deck.forEach((d, n) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mem-card';
        b.dataset.pair = d.i;
        b.setAttribute('aria-label', `Cat card ${n + 1}, face down`);
        b.innerHTML = `<span class="mem-inner"><span class="mem-back" aria-hidden="true">?</span><img class="mem-front" src="${esc(d.c[0])}" alt="${esc(d.c[1])}" width="300" height="300" loading="lazy"></span>`;
        b.addEventListener('click', () => flip(b));
        memGrid.append(b);
      });
    };
    reset.addEventListener('click', build);
    build();
  }

  /* ---------- 3. Cat Quiz ---------- */
  const quizCard = $('quiz-card');
  if (quizCard) {
    const QUESTIONS = [
      { q: 'Which is the largest living cat?', options: ['Tiger', 'Lion', 'Jaguar', 'Cougar'], a: 0, note: 'The tiger is the largest living cat. A big male can weigh up to 300 kg.' },
      { q: 'How many hours a day can a cat sleep?', options: ['4 to 6 hours', '8 to 10 hours', '12 to 16 hours', '20 to 22 hours'], a: 2, note: 'Many cats sleep 12 to 16 hours a day, and kittens sleep even more.' },
      { q: 'Which wild cat is the fastest land animal?', options: ['Lion', 'Cheetah', 'Serval', 'Caracal'], a: 1, note: 'A cheetah can reach about 100 km/h in short bursts.' },
      { q: 'What is a group of lions called?', options: ['A pack', 'A clowder', 'A pride', 'A colony'], a: 2, note: 'Lions live in family groups called prides. A group of house cats is a clowder.' },
      { q: 'Which cat breed is famous for having almost no fur?', options: ['Sphynx', 'Ragdoll', 'Korat', 'Manx'], a: 0, note: 'The Sphynx has a fine down instead of a full coat, so it feels warm to touch.' },
      { q: 'Which is the smallest wild cat in the Americas?', options: ['Ocelot', 'Kodkod', 'Jaguarundi', 'Cougar'], a: 1, note: 'The kodkod lives in the forests of Chile and Argentina and weighs only about 2 to 3 kg.' },
      { q: 'Why do cats purr?', options: ['Only when they are happy', 'For many reasons, including comfort and healing', 'To scare away mice', 'Because they cannot meow'], a: 1, note: 'Cats purr when relaxed, but also when stressed, hurt or asking for food.' },
      { q: 'Which wild cat is the ancestor of the house cat?', options: ['Tiger', 'Sand cat', 'African wildcat', 'Pallas\'s cat'], a: 2, note: 'House cats descend from the African wildcat, Felis lybica.' },
    ];
    const progress = $('quiz-progress'), scoreEl = $('quiz-score'), qEl = $('quiz-question');
    const optsEl = $('quiz-options'), noteEl = $('quiz-note'), nextBtn = $('quiz-next'), restartBtn = $('quiz-restart');
    let order = [], idx = 0, score = 0, answered = false;

    const shuffle = a => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
    const restart = () => { order = shuffle(QUESTIONS); idx = 0; score = 0; answered = false; render(); };
    const render = () => {
      answered = false;
      const item = order[idx];
      progress.textContent = `Question ${idx + 1} of ${order.length}`;
      scoreEl.textContent = score;
      qEl.textContent = item.q;
      noteEl.textContent = '';
      optsEl.hidden = false;
      optsEl.innerHTML = '';
      nextBtn.hidden = true; restartBtn.hidden = true;
      nextBtn.textContent = idx === order.length - 1 ? 'See my score' : 'Next question';
      item.options.forEach((text, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'quiz-option'; b.textContent = text;
        b.addEventListener('click', () => {
          if (answered) return;
          answered = true;
          const right = i === item.a;
          if (right) { score += 1; scoreEl.textContent = score; }
          [...optsEl.children].forEach((c, n) => {
            c.disabled = true;
            if (n === item.a) c.classList.add('right');
            if (n === i && !right) c.classList.add('wrong');
          });
          noteEl.textContent = (right ? 'Correct! ' : 'Not quite. ') + item.note;
          nextBtn.hidden = false;
          nextBtn.focus({ preventScroll: true });
        });
        optsEl.append(b);
      });
    };
    nextBtn.addEventListener('click', () => {
      if (idx < order.length - 1) { idx += 1; render(); return; }
      optsEl.hidden = true; nextBtn.hidden = true; restartBtn.hidden = false;
      progress.textContent = 'Quiz complete';
      qEl.textContent = `You scored ${score} out of ${order.length}.`;
      noteEl.textContent = score === order.length ? 'Perfect score! Blacky is impressed.' : score >= order.length / 2 ? 'Nice work! Try again to beat your score.' : 'Good start! Read a few cat pages and try again.';
    });
    restartBtn.addEventListener('click', restart);
    restart();
  }
})();
