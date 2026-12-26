// Has the views that remember something go on in the browser. Blood works out what is remembered and draws the view; this tells
// it what was done, and changes in the page what differs from what it drew.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const DONE = ['click', 'dblclick', 'input', 'change', 'submit', 'keydown', 'keyup', 'focus', 'blur', 'pointerdown', 'pointerup'];

const key = (node) => (node.nodeType === 1 ? node.getAttribute('data-key') : null);

/**
 * Makes `from` what `to` is, leaving alone whatever is so already: that keeps the cursor, the focus and what is selected.
 * `touched` is what somebody has just done something in, which may be other than its HTML says.
 */
function become(from, to, touched) {
  if (from.nodeType !== 1) {
    if (from.data !== to.data) from.data = to.data;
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

function within(from, to, touched) {
  let a = from.firstChild;
  let b = to.firstChild;
  // Whatever has a key is found by it, once there is something that is not where it was.
  let there;
  let wanted;
  while (b) {
    const after = b.nextSibling;
    const k = key(b);
    if (a && a.nodeName === b.nodeName && key(a) === k) {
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
      if (same && same.nodeName === b.nodeName) {
        become(same, b, touched);
        from.insertBefore(same, a);
      } else from.insertBefore(b, a);
    }
    b = after;
  }
  while (a) {
    const gone = a;
    a = a.nextSibling;
    gone.remove();
  }
}

function live(root) {
  const [file, which] = root.dataset.live.split('/');
  const props = root.nextElementSibling.textContent;
  let state = 'null';
  let wasm;
  let waiting = [];

  const answer = (ask, said, touched) => {
    const text = encoder.encode(`{"props":${props},"state":${state},"ask":${ask},"said":${JSON.stringify(said)}}`);
    const given = wasm.blood_alloc(text.length, 16) >>> 0;
    new Uint8Array(wasm.memory.buffer, given, text.length).set(text);
    let room = text.length * 2 + 65536;
    let made = wasm.blood_alloc(room, 16) >>> 0;
    let length = Number(wasm.bs_live(+which, given, text.length, made, room));
    if (length > room) {
      wasm.blood_free(made, room);
      room = length;
      made = wasm.blood_alloc(room, 16) >>> 0;
      length = Number(wasm.bs_live(+which, given, text.length, made, room));
    }
    const out = decoder.decode(new Uint8Array(wasm.memory.buffer, made, length));
    wasm.blood_free(given, text.length);
    wasm.blood_free(made, room);
    const line = out.indexOf('\n');
    state = out.slice(0, line);
    const drawn = document.createElement('template');
    drawn.innerHTML = out.slice(line + 1);
    within(root, drawn.content, touched);
  };

  const did = (what, on) => {
    let ask = 0;
    for (const x of root.querySelectorAll('[data-on]')) {
      const all = x.dataset.on.split(' ');
      if (x === on) {
        // It may be gone, or no longer for this, by the time what was done before it has been.
        if (all.includes(what)) answer(ask + all.indexOf(what), on.type === 'checkbox' ? String(on.checked) : (on.value ?? ''), on);
        return;
      }
      ask += all.length;
    }
  };

  for (const what of DONE) {
    root.addEventListener(
      what,
      (event) => {
        const on = event.target.closest?.(`[data-on~=${what}]`);
        if (!on) return;
        if (what === 'submit') event.preventDefault();
        // What is done before the program is here is done once it is.
        if (wasm) did(what, on);
        else waiting.push([what, on]);
      },
      true,
    );
  }

  WebAssembly.instantiateStreaming(fetch(new URL(`${file}.wasm`, import.meta.url)), {}).then(({ instance }) => {
    wasm = instance.exports;
    // What was typed before this script was here, or was put back by the browser on the way back to the page.
    const typed = [...root.querySelectorAll('input[data-on~=input]')].filter((x) => x.value !== x.defaultValue);
    const ticked = [...root.querySelectorAll('input[data-on~=change]')].filter((x) => x.checked !== x.defaultChecked);
    for (const [what, on] of waiting) did(what, on);
    for (const on of typed) if (on.value !== on.defaultValue) did('input', on);
    for (const on of ticked) if (on.checked !== on.defaultChecked) did('change', on);
    waiting = [];
    root.dataset.ready = '';
  });
}

for (const root of document.querySelectorAll('[data-live]')) live(root);
