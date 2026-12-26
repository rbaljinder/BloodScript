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

/** Gives every component what the server has for it now, as something was sent that may have changed any of it. */
async function refresh() {
  const at = location.href;
  try {
    const there = await fresh(at);
    // What was asked for since is what counts.
    if (!there || out || location.href !== at) return;
    for (const root of document.querySelectorAll(LIVE)) {
      const same = !root.parentElement.closest(LIVE) && twin(root, there);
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
  const by = root.dataset.by?.split(' ') ?? [];
  let props = given(root);
  // What is drawn: the same, but for what was changed here and the server has not answered for yet.
  let shown = props;
  let state = 'null';
  let sending = 0;
  let loading = false;
  let failed = false;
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

  const answer = (what, touched) => {
    const [now, did, other, more, html] = ask(view, shown, state, { ...what, loading, sending: sending > 0, failed });
    state = now;
    if (other) shown = other;
    draw(html, touched);
    if (by.length) load();
    if (did) did_(did);
    if (!more) return;
    const { load: anew, sends } = JSON.parse(more);
    if (anew) load(true);
    for (const x of sends) send(x);
  };

  /** Draws it again where it says something of what it waits for. */
  const tell = () => {
    if (wasm && 'waits' in root.dataset) answer({});
  };

  const again = (now) => {
    if (now === props && now === shown) return false;
    props = now;
    shown = now;
    if (wasm) answer({});
    return true;
  };

  const send = async ({ to, with: what, then, kept }) => {
    sending += 1;
    out += 1;
    failed = false;
    tell();
    let why = '';
    try {
      const headers = { accept: 'application/json', 'content-type': 'application/json' };
      // Where a form would be sent on to is nothing to somebody who stays here.
      const got = await fetch(to, { method: 'POST', redirect: 'manual', headers, body: what });
      if (!got.ok && got.type !== 'opaqueredirect') why = words(await got.text(), got.status);
    } catch {
      why = 'The server cannot be reached.';
    }
    sending -= 1;
    out -= 1;
    if (why) {
      failed = true;
      shown = props;
    }
    if (then) answer({ then, kept, ok: !why, said: why });
    else answer({});
    if (!out) refresh();
  };

  /** Asks the page for what the component is given, once nobody has typed for a moment, where what that goes by is another. */
  const load = (anew) => {
    const to = address(by, JSON.parse(state));
    asked ??= location.href;
    if (to.href === asked && !anew) return;
    asked = to.href;
    clearTimeout(later);
    asking?.abort();
    root.setAttribute('aria-busy', 'true');
    loading = true;
    failed = false;
    tell();
    later = setTimeout(
      async () => {
        asking = new AbortController();
        const { signal } = asking;
        const done = (how) => {
          loading = false;
          failed = how;
          root.removeAttribute('aria-busy');
        };
        try {
          const there = await fresh(to, signal);
          if (!there) return;
          const same = twin(root, there);
          if (!same) return void location.assign(to);
          history.replaceState(history.state, '', to);
          done(false);
          if (!again(given(same))) tell();
        } catch (error) {
          if (signal.aborted) return;
          // What is there stays, and the next try is another search, or a `load`.
          done(true);
          console.error(error);
          tell();
        }
      },
      anew ? 0 : 120,
    );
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
        if (all.includes(what)) {
          const said = inner ? '' : on.type === 'checkbox' ? String(on.checked) : (on.value ?? '');
          answer({ ask: place + all.indexOf(what), said }, on);
        }
        return;
      }
      place += all.length;
    }
  };

  /** An action of this component is seen to by the one it is in. */
  const did_ = (action) =>
    root.parentElement?.closest(LIVE)?.dispatchEvent(new CustomEvent('bs-does', { detail: [action.split('.')[1], root] }));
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
