// Tabs, and the same line lit on both sides. Without this the page shows all four files, one after another.
{
  const tabs = [...document.querySelectorAll('[role=tab]')];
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
}
