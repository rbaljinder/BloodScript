// Has the components that remember something go on in the browser. Blood works out what is remembered and draws the component; this tells
// it what was done, and changes in the page what differs from what it drew.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const DONE = [
  'visible',
  'click',
  'dblclick',
  'input',
  'change',
  'submit',
  'keydown',
  'keyup',
  'focus',
  'blur',
  'close',
  'pointerdown',
  'pointerup',
];
const LIVE = '[data-live]';

/** Has whatever says `on visible` told when it is about to be seen. */
const seen = new IntersectionObserver(
  (all) => {
    for (const x of all) if (x.isIntersecting) x.target.dispatchEvent(new CustomEvent('visible'));
  },
  { rootMargin: '200px' },
);

/** The program, once it is here: one for all the components of an app. */
let wasm;
const program = WebAssembly.instantiateStreaming(fetch(import.meta.url.replace(/js$/, 'wasm')), {}).then(({ instance }) => {
  wasm = instance.exports;
});

/**
 * What a component answers when that was done in it, or was answered: what it remembers then, the action it did, what it is given if that is
 * another for now, what is to be asked of the server, and its HTML.
 */
function ask(view, props, state, what) {
  const text = encoder.encode(`{"props":${props},"state":${state},${JSON.stringify(what).slice(1)}`);
  const name = encoder.encode(view);
  const given = wasm.blood_alloc(name.length + text.length, 16) >>> 0;
  new Uint8Array(wasm.memory.buffer, given, name.length).set(name);
  new Uint8Array(wasm.memory.buffer, given + name.length, text.length).set(text);
  let room = text.length * 2 + 65536;
  for (;;) {
    const made = wasm.blood_alloc(room, 16) >>> 0;
    const length = Number(wasm.bs_live(given, name.length, given + name.length, text.length, made, room));
    const out = length > room ? '' : decoder.decode(new Uint8Array(wasm.memory.buffer, made, Math.max(length, 0)));
    wasm.blood_free(made, room);
    if (length <= room) {
      wasm.blood_free(given, name.length + text.length);
      if (length < 0) throw new Error(`${view} could not read what it was given`);
      const lines = [];
      let from = 0;
      for (let i = 0; i < 4; i += 1) {
        const end = out.indexOf('\n', from);
        lines.push(out.slice(from, end));
        from = end + 1;
      }
      return [...lines, out.slice(from)];
    }
    room = length;
  }
}

const key = (node) => (node.nodeType === 1 ? node.getAttribute('data-key') : null);

/** What stands over the page and keeps it waiting: said to be so, and not only drawn. */
const MODAL = 'dialog[aria-modal=true]';

/** Those that are open so, and those that were put away by what was drawn and not by whoever reads the page. */
const held = new WeakSet();
const shut = new WeakSet();
addEventListener('close', ({ target }) => held.delete(target), true);

/** Opens what is drawn open the way that has the rest of the page wait: with Escape, and the focus kept in it. */
function over(root) {
  for (const x of root.querySelectorAll(`${MODAL}[open]`)) {
    if (held.has(x)) continue;
    held.add(x);
    x.removeAttribute('open');
    x.showModal();
  }
}

/** A menu is what it says to be: put away once something in it was chosen, and gone through by the arrows, as tabs are. */
const MENU = '[popover][role=menu]';
const items = (all) => [...all.querySelectorAll('[role=menuitem]:not(:disabled), [role=tab]:not(:disabled)')];
addEventListener('click', ({ target }) => target.closest?.('[role=menuitem]')?.closest(MENU)?.hidePopover());
addEventListener('toggle', ({ target, newState }) => newState === 'open' && target.matches(MENU) && items(target)[0]?.focus(), true);
addEventListener('keydown', (event) => {
  const [step, among] =
    { ArrowDown: [1, MENU], ArrowUp: [-1, MENU], ArrowRight: [1, '[role=tablist]'], ArrowLeft: [-1, '[role=tablist]'] }[event.key] ?? [];
  const all = step && event.target.closest?.(among);
  if (!all) return;
  event.preventDefault();
  const each = items(all);
  each.at((each.indexOf(event.target) + step) % each.length).focus();
});

/** The components in the page that go on by themselves, by their element. */
const views = new WeakMap();

/** What a component was given comes in it, last. */
function given(root) {
  const last = root.lastElementChild;
  const props = last.textContent;
  last.remove();
  for (const x of root.querySelectorAll(':scope > script[type=module]')) x.remove();
  return props;
}

/** Has every component in this, one just put into the page, go on. */
function start(node) {
  if (node.nodeType !== 1) return;
  if (node.matches(LIVE)) live(node);
  else for (const x of node.querySelectorAll(LIVE)) if (!views.has(x)) live(x);
}

/**
 * Makes `from` what `to` is, leaving alone whatever is so already: that keeps the cursor, the focus and what is selected.
 * `touched` is what somebody has just done something in, which may be other than its HTML says.
 */
function become(from, to, touched) {
  if (from.nodeType !== 1) {
    if (from.data !== to.data) from.data = to.data;
    return;
  }
  // A component in this one draws itself, and is told what it is given now.
  if (views.has(from) && from.dataset.live === to.dataset.live) {
    views.get(from)(given(to));
    return;
  }
  // A component written in JavaScript has its element for itself, and is told by this what it is given.
  if (to.dataset.use) {
    for (const { name, value } of to.attributes) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
    return;
  }
  if (from.matches(MODAL) && from.open && !to.hasAttribute('open')) {
    held.delete(from);
    shut.add(from);
    from.close();
  }
  const had = from.attributes;
  for (let i = had.length - 1; i >= 0; i -= 1) if (!to.hasAttribute(had[i].name)) from.removeAttribute(had[i].name);
  for (const { name, value } of to.attributes) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  const tag = from.nodeName;
  if (tag === 'INPUT') {
    // What is in a field is no longer its attribute once somebody has typed in it.
    if (from.checked !== to.checked) from.checked = to.checked;
    if (from.type !== 'checkbox' && from.type !== 'radio' && from.value !== to.value) from.value = to.value;
  }
  within(from, to, touched);
  if ((tag === 'TEXTAREA' || tag === 'SELECT') && from.value !== to.value) from.value = to.value;
}

/** Whether one may go on as the other: another component in its place begins anew. */
const alike = (a, b) =>
  a.nodeName === b.nodeName && (a.nodeType !== 1 || (a.dataset.live === b.dataset.live && a.dataset.use === b.dataset.use));

function within(from, to, touched) {
  let a = from.firstChild;
  let b = to.firstChild;
  // Whatever has a key is found by it, once there is something that is not where it was.
  let there;
  let wanted;
  while (b) {
    const after = b.nextSibling;
    const k = key(b);
    if (a && key(a) === k && alike(a, b)) {
      if (k === null || !a.isEqualNode(b) || a.contains(touched)) become(a, b, touched);
      a = a.nextSibling;
    } else {
      if (!there) {
        there = new Map();
        wanted = new Set();
        for (let x = a; x; x = x.nextSibling) if (key(x) !== null) there.set(key(x), x);
        for (let x = b; x; x = x.nextSibling) if (key(x) !== null) wanted.add(key(x));
      }
      // What is no longer wanted goes first, so that what stays need not be moved.
      if (a && key(a) !== null && !wanted.has(key(a))) {
        const gone = a;
        a = a.nextSibling;
        gone.remove();
        continue;
      }
      const same = k !== null && there.get(k);
      if (same && alike(same, b)) {
        become(same, b, touched);
        from.insertBefore(same, a);
      } else {
        from.insertBefore(b, a);
        start(b);
      }
    }
    b = after;
  }
  while (a) {
    const gone = a;
    a = a.nextSibling;
    gone.remove();
  }
}

/** What the server took each of these for where the address said nothing of it, which then need not be said. */
const unsaid = {};

/** The page at its own address with these in it: `?search=stone`. */
function address(names, values) {
  const to = new URL(location.href);
  for (const name of names) {
    const value = values[name];
    if (value === '' || value === null || value === false || value === unsaid[name]) to.searchParams.delete(name);
    else to.searchParams.set(name, value);
  }
  return to;
}

/** The page as it is at an address now. Whoever is no longer signed in is sent elsewhere, and so is this. */
async function fresh(to, signal) {
  const page = await fetch(to, { signal, headers: { accept: 'text/html' } });
  if (page.redirected) return void location.assign(to);
  if (!page.ok) throw new Error(`${to} answered with ${page.status}`);
  return new DOMParser().parseFromString(await page.text(), 'text/html');
}

/** The element in another page that is there what this one is here. */
function twin(root, there) {
  const same = (page) => [...page.querySelectorAll(LIVE)].filter((x) => x.dataset.live === root.dataset.live);
  return same(there)[same(document).indexOf(root)];
}

/** How many things were sent and are not answered. */
let out = 0;

/** What components were given at an address, and when: that is good again for as long as they say. */
const kept = new Map();
function keep(at, props) {
  kept.delete(at);
  kept.set(at, [props, Date.now()]);
  if (kept.size > 100) kept.delete(kept.keys().next().value);
}

/** What stands in the address by now, as each entry of the way back has it too. */
let standing = {};
function stand(values, to, push) {
  standing = { ...standing, ...values };
  history[push ? 'pushState' : 'replaceState']({ ...(push ? {} : history.state), bs: standing }, '', to);
}
addEventListener('popstate', ({ state }) => {
  // A link to a part of the page makes an entry too, which is as things are now.
  if (!state?.bs) return void stand({}, location.href);
  standing = state.bs;
  for (const root of document.querySelectorAll('[data-at]')) root.dispatchEvent(new CustomEvent('bs-back'));
});

/** How often something that was sent has been answered, for what was asked for before that and comes after it. */
let changes = 0;

/** How each component that loads something says whether that is old. */
const old = new WeakMap();

/** What was loaded a while ago is asked for again once somebody is back at the page, or online. */
const back = () => {
  if (document.visibilityState !== 'visible' || out) return;
  if ([...document.querySelectorAll('[data-loads]')].some((x) => old.get(x)?.())) refresh();
};
document.addEventListener('visibilitychange', back);
addEventListener('online', back);

/** Gives every component what the server has for it now, as something was sent that may have changed any of it. */
async function refresh() {
  const at = location.href;
  try {
    const there = await fresh(at);
    // What was asked for since is what counts.
    if (!there || out || location.href !== at) return;
    kept.clear();
    for (const root of document.querySelectorAll(LIVE)) {
      // One that waits for what it asked for gets that.
      const same = !root.parentElement.closest(LIVE) && !root.hasAttribute('aria-busy') && twin(root, there);
      if (same) views.get(root)?.(given(same));
    }
  } catch (error) {
    console.error(error);
  }
}

/** What a server says is wrong, in words: `{"errors":{"sku":["There is one already."]}}`. */
function words(text, status) {
  try {
    const all = Object.values(JSON.parse(text).errors).flat();
    if (all.length) return all.join(' ');
  } catch {
    // It is no JSON of ours.
  }
  return `The server answered with ${status}.`;
}

function live(root) {
  const view = root.dataset.live;
  // What of the state stands in the address, what of that the way back goes through, and what of it something is loaded by.
  const marks = root.dataset.at?.split(' ') ?? [];
  const at = marks.map((x) => x.replace('+', ''));
  const pushes = marks.filter((x) => x[0] === '+').map((x) => x.slice(1));
  const by = root.dataset.by?.split(' ') ?? [];
  const keeps = Number(root.dataset.keep ?? 0);
  let props = given(root);
  // What is drawn: the same, but for what was changed here and the server has not answered for yet.
  let shown = props;
  let state = 'null';
  let sending = 0;
  let loading = false;
  let failed = false;
  let waiting = [];
  let had = Date.now();
  let later;
  let asking;

  const watch = () => {
    for (const x of root.querySelectorAll('[data-on~=visible]')) seen.observe(x);
  };

  const draw = (html, touched) => {
    const drawn = document.createElement('template');
    drawn.innerHTML = html;
    const to = drawn.content.querySelector(LIVE);
    // What is said of it here, and by whoever draws it, it knows nothing of.
    for (const name of ['data-key', 'data-ready', 'aria-busy']) if (root.hasAttribute(name)) to.setAttribute(name, root.getAttribute(name));
    views.delete(root);
    become(root, to, touched);
    views.set(root, again);
    over(root);
    watch();
  };

  const answer = (what, touched) => {
    const [now, did, other, more, html] = ask(view, shown, state, { ...what, loading, sending: sending > 0, failed });
    state = now;
    if (other) shown = other;
    draw(html, touched);
    if (at.length) move();
    if (did) did_(did);
    if (!more) return;
    const { load: anew, sends } = JSON.parse(more);
    if (anew) load(0);
    for (const x of sends) send(x);
  };

  /** Draws it again where it says something of what it waits for. */
  const tell = () => {
    if (wasm && 'waits' in root.dataset) answer({});
  };

  const again = (now) => {
    had = Date.now();
    if (keeps) keep(same(), now);
    if (now === props && now === shown) return false;
    props = now;
    shown = now;
    if (wasm) answer({});
    // There may be more of it, and what asks for that be seen still.
    for (const x of root.querySelectorAll('[data-on~=visible]')) seen.unobserve(x);
    watch();
    return true;
  };

  const send = async ({ to, with: what, next, kept }) => {
    sending += 1;
    out += 1;
    failed = false;
    tell();
    let why = '';
    try {
      const headers = { accept: 'application/json', 'content-type': 'application/json' };
      // Where a form would be sent on to is nothing to somebody who stays here.
      const got = await fetch(to, { method: 'POST', redirect: 'manual', headers, body: what });
      if (got.status >= 400) why = words(await got.text(), got.status);
    } catch {
      why = 'The server cannot be reached.';
    }
    sending -= 1;
    out -= 1;
    changes += 1;
    if (why) {
      failed = true;
      shown = props;
    }
    if (next) answer({ next, kept, ok: !why, said: why });
    else answer({});
    if (!out) refresh();
  };

  const values = (from) => Object.fromEntries(at.map((name) => [name, from[name] ?? null]));

  /** What of the state the address has, or is about to have. */
  let said = values(JSON.parse(props));

  /** What goes by the name of what was loaded with these. */
  const same = () => `${view} ${address(by, said).href}`;

  /** Has the address say what the state does, and asks for what is loaded where that goes by what is another. */
  const move = () => {
    const now = values(JSON.parse(state));
    const others = at.filter((name) => now[name] !== said[name]);
    if (!others.length) return;
    said = now;
    const push = others.some((name) => pushes.includes(name));
    if (push || others.some((name) => !by.includes(name))) stand(said, address(at, said), push);
    if (others.some((name) => by.includes(name))) load(120);
  };

  const done = (how) => {
    loading = false;
    failed = how;
    root.removeAttribute('aria-busy');
  };

  /** Asks the page for what the component is given, once nobody has typed for this long. */
  const load = (wait) => {
    clearTimeout(later);
    asking?.abort();
    const [was, when] = (wait && kept.get(same())) || [];
    if (was && Date.now() - when < keeps) {
      stand(said, address(at, said));
      done(false);
      if (!again(was)) tell();
      // It is as old as it was.
      kept.get(same())[1] = when;
      had = when;
      return;
    }
    root.setAttribute('aria-busy', 'true');
    loading = true;
    failed = false;
    tell();
    later = setTimeout(async () => {
      const to = address(at, said);
      stand(said, to);
      asking = new AbortController();
      const { signal } = asking;
      const before = changes;
      try {
        const there = await fresh(to, signal);
        if (!there) return;
        const other = twin(root, there);
        if (!other) return void location.assign(to);
        // Something that was sent was done meanwhile, and this may be from before that.
        if (changes !== before) return void load(0);
        done(false);
        if (!again(given(other))) tell();
      } catch (error) {
        if (signal.aborted) return;
        // What is there stays, and the next try is another search, or a `load`.
        done(true);
        console.error(error);
        tell();
      }
    }, wait);
  };

  root.addEventListener('bs-back', () => {
    if (!wasm) return;
    if (state === 'null') answer({});
    const now = values(standing);
    const others = by.some((name) => now[name] !== said[name]);
    said = now;
    state = JSON.stringify({ ...JSON.parse(state), ...now });
    if (others) load(1);
    answer({});
  });
  watch();
  for (const name of at) if (!new URL(location.href).searchParams.has(name)) unsaid[name] ??= said[name];
  if (at.length) stand(said, location.href);
  if (keeps) keep(same(), props);
  if ('loads' in root.dataset) old.set(root, () => !loading && Date.now() - had > Math.max(keeps, 5000));

  /** What can be done in this component, in the order it was drawn in, but for what the components in it do themselves. */
  const did = (what, on, given) => {
    let place = 0;
    for (const x of [root, ...root.querySelectorAll(`[data-on], [data-use], ${LIVE}`)]) {
      const inner = x !== root && x.matches(`[data-use], ${LIVE}`);
      if (x.parentElement?.closest('[data-use]')) continue;
      if (!inner && x.closest(LIVE) !== root) continue;
      if (inner && x.parentElement.closest(LIVE) !== root) continue;
      const all = ((inner ? x.dataset.does : x.dataset.on) ?? '')
        .split(' ')
        .filter(Boolean)
        .map((y) => y.split(':')[0]);
      if (x === on) {
        // It may be gone, or no longer for this, by the time what was done before it has been.
        if (all.includes(what)) {
          const said = inner ? given : on.type === 'checkbox' ? String(on.checked) : (on.value ?? '');
          answer({ ask: place + all.indexOf(what), said }, on);
        }
        return;
      }
      place += all.length;
    }
  };

  /** An action of this component is seen to by the one it is in. */
  const did_ = (action) => {
    const [name, given] = [action.slice(0, action.indexOf(' ')), action.slice(action.indexOf(' ') + 1)];
    root.parentElement?.closest(LIVE)?.dispatchEvent(new CustomEvent('bs-does', { detail: [name.split('.')[1], root, given] }));
  };
  root.addEventListener('bs-does', ({ detail }) => (wasm ? did(...detail) : waiting.push(detail)));

  for (const what of DONE) {
    root.addEventListener(
      what,
      (event) => {
        if (what === 'close' && shut.delete(event.target)) return;
        let on = event.target.closest?.(`[data-on~=${what}]`);
        // In a component in this one, it may still be about something of this one that stands round that.
        while (on && on.closest(LIVE) !== root) on = root.contains(on) ? on.parentElement?.closest(`[data-on~=${what}]`) : null;
        if (!on) return;
        if (what === 'submit') event.preventDefault();
        // What is done before the program is here is done once it is.
        if (wasm) did(what, on);
        else waiting.push([what, on]);
      },
      true,
    );
  }

  views.set(root, again);
  over(root);
  for (const x of root.querySelectorAll(LIVE)) if (!views.has(x) && x.parentElement.closest(LIVE) === root) live(x);

  const ready = () => {
    // What was typed before this script was here, or was put back by the browser on the way back to the page.
    const mine = (x) => x.closest(LIVE) === root;
    const typed = [...root.querySelectorAll('input[data-on~=input]')].filter((x) => mine(x) && x.value !== x.defaultValue);
    const ticked = [...root.querySelectorAll('input[data-on~=change]')].filter((x) => mine(x) && x.checked !== x.defaultChecked);
    for (const [what, on, given] of waiting) did(what, on, given);
    for (const on of typed) if (on.value !== on.defaultValue) did('input', on);
    for (const on of ticked) if (on.checked !== on.defaultChecked) did('change', on);
    waiting = [];
    root.setAttribute('data-ready', '');
  };
  if (wasm) ready();
  else program.then(ready);
}

for (const root of document.querySelectorAll(LIVE)) if (!views.has(root)) live(root);
