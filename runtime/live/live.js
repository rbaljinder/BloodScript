// Has the components that remember something go on in the browser. Blood works out what is remembered and draws the component; this tells
// it what was done, and changes in the page what differs from what it drew.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const DONE = ['click', 'dblclick', 'input', 'change', 'submit', 'keydown', 'keyup', 'focus', 'blur', 'pointerdown', 'pointerup'];
const LIVE = '[data-live]';

/** The program, once it is here: one for all the components of an app. */
let wasm;
const program = WebAssembly.instantiateStreaming(fetch(import.meta.url.replace(/js$/, 'wasm')), {}).then(({ instance }) => {
  wasm = instance.exports;
});

/** What a component answers when that was done in it: what it remembers then, the action it did, and its HTML. */
function ask(view, props, state, place, said) {
  const text = encoder.encode(`{"props":${props},"state":${state},"ask":${place},"said":${JSON.stringify(said)}}`);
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
      const first = out.indexOf('\n');
      const second = out.indexOf('\n', first + 1);
      return [out.slice(0, first), out.slice(first + 1, second), out.slice(second + 1)];
    }
    room = length;
  }
}

const key = (node) => (node.nodeType === 1 ? node.getAttribute('data-key') : null);

/** The components in the page that go on by themselves, by their element. */
const views = new WeakMap();

/** What a component was given comes in it, last. */
function given(root) {
  const last = root.lastElementChild;
  const props = last.textContent;
  last.remove();
  root.querySelector(':scope > script[type=module]')?.remove();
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
const alike = (a, b) => a.nodeName === b.nodeName && (a.nodeType !== 1 || a.dataset.live === b.dataset.live);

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

/** The page at its own address with these in it: `?search=stone`. What is empty, or not so, is left out. */
function address(by, state) {
  const to = new URL(location.href);
  for (const name of by) {
    const value = state[name];
    if (value === '' || value === null || value === false) to.searchParams.delete(name);
    else to.searchParams.set(name, value);
  }
  return to;
}

function live(root) {
  const view = root.dataset.live;
  const by = root.dataset.by?.split(' ') ?? [];
  let props = given(root);
  let state = 'null';
  let waiting = [];
  let asked;
  let later;
  let asking;

  const draw = (html, touched) => {
    const drawn = document.createElement('template');
    drawn.innerHTML = html;
    const to = drawn.content.querySelector(LIVE);
    // What is said of it here, and by whoever draws it, it knows nothing of.
    for (const name of ['data-key', 'data-ready', 'aria-busy']) if (root.hasAttribute(name)) to.setAttribute(name, root.getAttribute(name));
    views.delete(root);
    become(root, to, touched);
    views.set(root, again);
  };

  const answer = (place, said, touched) => {
    const [now, did, html] = ask(view, props, state, place, said);
    state = now;
    draw(html, touched);
    if (by.length) load();
    if (did) did_(did);
  };

  const again = (now) => {
    if (now === props) return;
    props = now;
    if (wasm) answer(-1, '');
  };

  /** Asks the page for what the component is given, once nobody has typed for a moment, where what that goes by is another. */
  const load = () => {
    const to = address(by, JSON.parse(state));
    asked ??= location.href;
    if (to.href === asked) return;
    asked = to.href;
    clearTimeout(later);
    asking?.abort();
    root.setAttribute('aria-busy', 'true');
    later = setTimeout(async () => {
      asking = new AbortController();
      const { signal } = asking;
      try {
        const page = await fetch(to, { signal, headers: { accept: 'text/html' } });
        const there = new DOMParser().parseFromString(await page.text(), 'text/html');
        const mine = [...document.querySelectorAll(LIVE)].filter((x) => x.dataset.live === view).indexOf(root);
        const same = [...there.querySelectorAll(LIVE)].filter((x) => x.dataset.live === view)[mine];
        // Whoever is no longer signed in is sent elsewhere, and so is this.
        if (page.redirected || (page.ok && !same)) return void location.assign(to);
        if (!page.ok) throw new Error(`${to.pathname} answered with ${page.status}`);
        history.replaceState(history.state, '', to);
        root.removeAttribute('aria-busy');
        again(given(same));
      } catch (error) {
        if (signal.aborted) return;
        // What is there stays, and the next try is a new one.
        asked = location.href;
        root.removeAttribute('aria-busy');
        console.error(error);
      }
    }, 120);
  };

  /** What can be done in this component, in the order it was drawn in, but for what the components in it do themselves. */
  const did = (what, on) => {
    let place = 0;
    for (const x of [root, ...root.querySelectorAll(`[data-on], ${LIVE}`)]) {
      const inner = x !== root && x.matches(LIVE);
      if (!inner && x.closest(LIVE) !== root) continue;
      if (inner && x.parentElement.closest(LIVE) !== root) continue;
      const all = ((inner ? x.dataset.does : x.dataset.on) ?? '').split(' ').filter(Boolean);
      if (x === on) {
        // It may be gone, or no longer for this, by the time what was done before it has been.
        if (all.includes(what)) answer(place + all.indexOf(what), inner ? '' : on.type === 'checkbox' ? String(on.checked) : (on.value ?? ''), on);
        return;
      }
      place += all.length;
    }
  };

  /** An action of this component is seen to by the one it is in. */
  const did_ = (action) => root.parentElement?.closest(LIVE)?.dispatchEvent(new CustomEvent('bs-does', { detail: [action.split('.')[1], root] }));
  root.addEventListener('bs-does', (event) => did(...event.detail));

  for (const what of DONE) {
    root.addEventListener(
      what,
      (event) => {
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
  for (const x of root.querySelectorAll(LIVE)) if (!views.has(x) && x.parentElement.closest(LIVE) === root) live(x);

  const ready = () => {
    // What was typed before this script was here, or was put back by the browser on the way back to the page.
    const mine = (x) => x.closest(LIVE) === root;
    const typed = [...root.querySelectorAll('input[data-on~=input]')].filter((x) => mine(x) && x.value !== x.defaultValue);
    const ticked = [...root.querySelectorAll('input[data-on~=change]')].filter((x) => mine(x) && x.checked !== x.defaultChecked);
    for (const [what, on] of waiting) did(what, on);
    for (const on of typed) if (on.value !== on.defaultValue) did('input', on);
    for (const on of ticked) if (on.checked !== on.defaultChecked) did('change', on);
    waiting = [];
    root.setAttribute('data-ready', '');
  };
  if (wasm) ready();
  else program.then(ready);
}

for (const root of document.querySelectorAll(LIVE)) if (!views.has(root)) live(root);
