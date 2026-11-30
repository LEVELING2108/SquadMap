(function () {
  // Where the app lives: the app-url meta tag in index.html, set per deployment.
  const APP = document.querySelector('meta[name="app-url"]').content.replace(/\/$/, '');
  document.querySelectorAll('[data-app]').forEach((a) => {
    a.href = APP + a.dataset.app;
  });

  document.documentElement.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;

  // Theme switch: remembered on this device only.
  const themeBtn = $('themeBtn');
  const syncTheme = () => themeBtn.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
  themeBtn.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem('squadmap.landing.theme', root.dataset.theme);
    } catch (e) {}
    syncTheme();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let pick = null;
    try {
      pick = localStorage.getItem('squadmap.landing.theme');
    } catch (err) {}
    if (!pick) {
      root.dataset.theme = e.matches ? 'dark' : 'light';
      syncTheme();
    }
  });
  syncTheme();

  // Join box: opens the app's join screen with the code filled in.
  const form = $('joinForm');
  const code = $('code');
  const hint = $('joinHint');
  code.addEventListener('input', () => {
    code.value = code.value
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8);
    hint.classList.remove('bad');
    hint.textContent = 'Opens the join screen. No account needed.';
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!/^[A-Z0-9]{8}$/.test(code.value)) {
      hint.classList.add('bad');
      hint.textContent = 'A trip code is 8 letters or numbers, like K7QX2P9T.';
      code.focus();
      return;
    }
    location.href = APP + '/join/' + code.value;
  });
  document.querySelectorAll('a[href="#code"]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      setTimeout(() => code.focus({ preventScroll: true }), reduce ? 0 : 500);
    }),
  );

  // Hero: after a moment the live map moves on, and Aman arrives.
  const heroPhone = $('heroPhone');
  const caption = $('heroCaption');
  function arrive() {
    heroPhone.classList.add('arrived');
    caption.textContent = 'Aman has arrived, the others are close';
  }
  if (!reduce) setTimeout(arrive, 3200);

  // Blocks fade in once as they scroll into view.
  if (!reduce) {
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            seen.unobserve(e.target);
          }
        }),
      { threshold: 0.2 },
    );
    document.querySelectorAll('.rv').forEach((el) => seen.observe(el));
  }

  // How it works: the step in the middle of the screen lights up and the phone shows its screen.
  const steps = Array.from(document.querySelectorAll('.step'));
  const shots = Array.from(document.querySelectorAll('.tour-phone .shot'));
  const fill = $('trackfill');
  const stepsBox = $('steps');
  let current = -1;
  function show(i) {
    if (i === current) return;
    current = i;
    steps.forEach((s, n) => s.classList.toggle('on', n <= i));
    shots.forEach((s, n) => s.classList.toggle('on', n === i));
  }
  function onScroll() {
    const mid = innerHeight / 2;
    let active = 0;
    steps.forEach((s, n) => {
      if (s.getBoundingClientRect().top < mid) active = n;
    });
    show(active);
    // The dotted route fills down to the active step's dot, a little ahead of it as you scroll.
    const box = stepsBox.getBoundingClientRect();
    const reach = Math.min(box.height - 24, Math.max(0, mid - box.top - 12));
    fill.style.height = reach + 'px';
    // Phones: the start button docks at the bottom between the hero and the closing section.
    const heroGone = $('heroActions').getBoundingClientRect().bottom < 0;
    const closingIn = $('closing').getBoundingClientRect().top < innerHeight;
    $('dock').classList.toggle('show', heroGone && !closingIn);
  }
  let ticking = false;
  addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          onScroll();
        });
      }
    },
    { passive: true },
  );
  addEventListener('resize', onScroll);
  onScroll();

  // Questions: one open at a time.
  const faq = [
    [
      'Do my friends need an account?',
      'No. They open the link, enter a name and choose whether to share their location. If they sign in, the trip is saved to their history.',
    ],
    [
      'How many people can join one trip?',
      'Up to 10 people per trip. You can have up to three trips running at the same time.',
    ],
    [
      'How long does a trip last?',
      'You choose 1, 2, 4 or 8 hours when you start. The host can extend it by 30 minutes, 1 hour or 2 hours, up to 12 hours in total, or end it for everyone.',
    ],
    [
      'What happens to my location afterwards?',
      'Live positions are short-lived and are deleted when the trip ends. SquadMap keeps a simple summary of the trip, not a raw track of where you went.',
    ],
    [
      'Does it work with my screen locked?',
      'Phone browsers limit location updates when the screen is locked, so keep the app open during a trip. A native app for true background tracking is planned for later.',
    ],
  ];
  const list = $('faqList');
  faq.forEach(([q, a], i) => {
    const item = document.createElement('div');
    item.className = 'qa';
    item.innerHTML =
      '<button type="button" aria-expanded="false" aria-controls="qa' +
      i +
      '"><span></span>' +
      '<svg class="plus" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>' +
      '<p class="answer" id="qa' +
      i +
      '" hidden></p>';
    item.querySelector('span').textContent = q;
    item.querySelector('p').textContent = a;
    list.appendChild(item);
  });
  function openOnly(index) {
    Array.from(list.children).forEach((item, i) => {
      item.querySelector('button').setAttribute('aria-expanded', String(i === index));
      item.querySelector('.answer').hidden = i !== index;
    });
  }
  list.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const index = Array.from(list.children).indexOf(button.parentElement);
    openOnly(button.getAttribute('aria-expanded') === 'true' ? -1 : index);
  });
  openOnly(0);
})();
