(function () {
  var root = document.documentElement;
  var deadline = Date.parse(CONFIG.deadline);
  var ctas = document.querySelectorAll('[data-cta]');
  var timers = document.querySelectorAll('[data-timer]');

  ctas.forEach(function (a) { a.href = CONFIG.payUrl; });

  /* Таймер: оновлюється раз на хвилину, рахує до однієї дати для всіх */
  timers.forEach(function (t) {
    t.innerHTML = '<span class="timer-label">До кінця пропозиції</span>' + ['дн.', 'год', 'хв'].map(function (unit) {
      return '<span class="timer-part"><b></b>' + unit + '</span>';
    }).join('');
  });

  function expire() {
    root.classList.add('is-expired');
    ctas.forEach(function (a) {
      a.href = CONFIG.fallbackUrl;
      a.textContent = 'Написати авторці';
      var note = a.parentNode.querySelector('.micro');
      if (note) note.textContent = 'Пропозиція завершилась';
    });
  }

  var tickId;
  function tick() {
    clearTimeout(tickId);
    var left = deadline - Date.now();
    if (left <= 0) { expire(); return; }
    var min = Math.floor(left / 60000);
    var values = [Math.floor(min / 1440), Math.floor(min / 60) % 24, min % 60];
    timers.forEach(function (t) {
      t.querySelectorAll('b').forEach(function (b, i) { b.textContent = values[i]; });
      t.classList.add('is-on');
    });
    tickId = setTimeout(tick, (left % 60000) + 50);
  }
  tick();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });

  /* Цілі: вкладки на широкому екрані, акордеон на вузькому */
  var box = document.getElementById('goals');
  var goals = Array.prototype.slice.call(box.querySelectorAll('.goal'));
  var mq = window.matchMedia('(max-width: 768px)');
  var current = 0;
  var list = document.createElement('div');
  list.className = 'tablist';
  var chips = goals.map(function (goal, i) {
    var chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.id = 'goal-tab-' + i;
    chip.textContent = goal.querySelector('strong').textContent.replace(/\.$/, '');
    chip.setAttribute('aria-controls', 'goal-panel-' + i);
    goal.id = 'goal-panel-' + i;
    chip.addEventListener('click', function () {
      select(mq.matches && current === i ? -1 : i);
    });
    chip.addEventListener('keydown', function (e) {
      if (mq.matches) return;
      var n = goals.length;
      var next = { ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i + n - 1) % n, ArrowUp: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      select(next);
      chips[next].focus();
    });
    return chip;
  });

  function select(index) {
    current = index;
    var accordion = mq.matches;
    chips.forEach(function (chip, i) {
      var on = i === index;
      if (accordion) {
        chip.setAttribute('aria-expanded', on);
        chip.removeAttribute('aria-selected');
        chip.tabIndex = 0;
      } else {
        chip.setAttribute('aria-selected', on);
        chip.removeAttribute('aria-expanded');
        chip.tabIndex = on ? 0 : -1;
      }
      goals[i].hidden = !on;
    });
  }

  function layout() {
    var accordion = mq.matches;
    box.className = 'goals js ' + (accordion ? 'acc' : 'tabs');
    if (accordion) {
      list.remove();
      goals.forEach(function (goal, i) {
        box.appendChild(chips[i]);
        box.appendChild(goal);
        chips[i].removeAttribute('role');
        goal.setAttribute('role', 'region');
        goal.removeAttribute('tabindex');
      });
    } else {
      list.setAttribute('role', 'tablist');
      list.setAttribute('aria-labelledby', 'goals-title');
      box.appendChild(list);
      goals.forEach(function (goal, i) {
        list.appendChild(chips[i]);
        box.appendChild(goal);
        chips[i].setAttribute('role', 'tab');
        goal.setAttribute('role', 'tabpanel');
        goal.tabIndex = 0;
      });
    }
    goals.forEach(function (goal, i) { goal.setAttribute('aria-labelledby', 'goal-tab-' + i); });
    select(current < 0 && !accordion ? 0 : current);
  }
  mq.addEventListener('change', layout);
  layout();

  if (!('IntersectionObserver' in window)) return;

  /* Мобільна плашка: після hero-кнопки, ховається біля фіналу та футера */
  var sticky = document.getElementById('sticky');
  var passedHero = false;
  var covered = {};
  function updateSticky() {
    sticky.classList.toggle('is-shown', passedHero && !covered.final && !covered.footer);
  }
  new IntersectionObserver(function (entries) {
    var e = entries[entries.length - 1];
    passedHero = !e.isIntersecting && e.boundingClientRect.top < 0;
    updateSticky();
  }).observe(document.getElementById('heroCta'));
  [['final', document.getElementById('final')], ['footer', document.querySelector('.footer')]].forEach(function (pair) {
    new IntersectionObserver(function (entries) {
      covered[pair[0]] = entries[entries.length - 1].isIntersecting;
      updateSticky();
    }).observe(pair[1]);
  });

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var reveal = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('visible');
      reveal.unobserve(entry.target);
    });
  }, { threshold: 0.08 });
  document.querySelectorAll('.fade-in').forEach(function (el) {
    el.classList.add('fade-in--armed');
    reveal.observe(el);
  });
})();
