// Tabs, and the same line lit on both sides. Without this the page shows all there is, one after another.
{
  for (const list of document.querySelectorAll('[role=tablist]')) {
    const tabs = [...list.querySelectorAll('[role=tab]')];
    const show = (tab) => {
      for (const x of tabs) {
        const on = x === tab;
        x.setAttribute('aria-selected', on);
        x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
      }
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => show(tab));
      tab.addEventListener('keydown', (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        const next = tabs[(i + step + tabs.length) % tabs.length];
        show(next);
        next.focus();
      });
    });
    if (tabs[0]) show(tabs[0]);
  }

  for (const pair of document.querySelectorAll('.pair')) {
    const light = (n) => {
      for (const x of pair.querySelectorAll('.line')) x.classList.toggle('lit', x.dataset.n === n);
    };
    for (const on of ['pointerover', 'click']) {
      pair.addEventListener(on, (e) => {
        const line = e.target.closest('.line');
        if (line) light(line.dataset.n);
      });
    }
    // One line stands lit from the start, so the match is seen before it is looked for.
    const first = [...pair.querySelectorAll('.line')].find((x) => /\b(let by|pay\(|order\.lines|"IN")/.test(x.textContent));
    if (first) light(first.dataset.n);
  }

  // The form is here to be looked at.
  document.querySelector('.drawn form')?.addEventListener('submit', (e) => e.preventDefault());

  // The film plays once it is seen, for whoever minds nothing that moves, and rests when it is out of sight.
  const reel = document.getElementById('reel');
  if (reel && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let begun = false;
    new IntersectionObserver(
      ([seen]) => {
        if (!seen.isIntersecting) return reel.pause();
        if (!begun) reel.play().catch(() => {});
        begun = true;
      },
      { threshold: 0.6 },
    ).observe(reel);
  }

  // The bike shop: a RaktUI app of `live/`, once somebody comes near it. Until then, and where it cannot be drawn, a picture of it stands there.
  const live = document.getElementById('live');
  if (live && location.protocol !== 'file:') {
    const note = document.getElementById('live-note');
    import('./live-85f005d0/js/embed.js')
      .then(({ embed }) => embed(live, { wasm: 'live-85f005d0/app.wasm', work: null, assets: 'live-85f005d0/assets', look: 'bloodscript', palette: 'clot', dark: true, density: 'comfortable' }))
      .then((app) => {
        note.textContent = app ? 'The shop is open. It is all real, down to the inner tubes.' : 'This browser cannot draw it, so this is a picture.';
      })
      .catch(() => (note.textContent = 'It would not start here, so this is a picture.'));
  }

  // A biscuit is for eating. Four bites, and there is another in the tin.
  const bite = document.getElementById('bite');
  if (bite) {
    const teeth = document.getElementById('teeth');
    const BITES = [[278, 70], [300, 176], [236, 268], [120, 292], [40, 220], [34, 104], [122, 44], [160, 160]];
    let eaten = 0;
    bite.addEventListener('click', () => {
      if (eaten === BITES.length) {
        teeth.replaceChildren();
        eaten = 0;
        bite.setAttribute('aria-label', 'Take a bite of the biscuit');
        return;
      }
      const [x, y] = BITES[eaten];
      const last = eaten === BITES.length - 1;
      for (const [dx, dy, r] of last ? [[0, 0, 170]] : [[0, 0, 40], [-26, 18, 26], [22, 24, 26], [-20, -26, 26], [26, -20, 26]]) {
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        for (const [k, v] of Object.entries({ cx: x + dx, cy: y + dy, r })) c.setAttribute(k, v);
        teeth.append(c);
      }
      eaten += 1;
      bite.setAttribute('aria-label', last ? 'All gone. Take another biscuit' : 'Take another bite of the biscuit');
    });
  }

  // A pint by the end of the page.
  const end = document.getElementById('biscuit');
  if (end) {
    const drip = document.createElement('div');
    drip.className = 'drip';
    drip.setAttribute('aria-hidden', 'true');
    drip.innerHTML = '<svg viewBox="0 0 22 30"><path d="M4 4h14a2 2 0 0 1 2 2v16a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V6a2 2 0 0 1 2-2Z" fill="#ffe4e2" stroke="#b5091f" stroke-width="1.6"/><clipPath id="drip-in"><path d="M4 5h14v17a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V6Z"/></clipPath><rect x="0" y="5" width="22" height="22" fill="#b5091f" clip-path="url(#drip-in)"/><path d="M9 1h4v3H9z" fill="#b5091f"/></svg><span></span>';
    document.body.append(drip);
    const level = drip.querySelector('rect');
    const said = drip.querySelector('span');
    let waits = false;
    const draw = () => {
      waits = false;
      const given = Math.min(1, Math.max(0, scrollY / (end.offsetTop - innerHeight * 0.6)));
      drip.classList.toggle('on', given > 0.04);
      level.setAttribute('y', 27 - 21 * given);
      said.textContent = given === 1 ? 'A pint. Thank you' : `${given.toFixed(1)} pint`;
    };
    addEventListener('scroll', () => {
      if (!waits) requestAnimationFrame(draw);
      waits = true;
    }, { passive: true });
    draw();
  }
}
