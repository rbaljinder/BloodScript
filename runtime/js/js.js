// Has the components go on that are written in JavaScript: `export function Chart(element, props, does)`. Each has its element for itself, and
// answers with `update(props)`, for when it is given something else, and `remove()`, for when it is gone. Either may be missing.
const FROM = {};
const USED = '[data-use]';

/** What each is, by its element. */
const all = new WeakMap();

const KINDS = {
  text: (x) => typeof x === 'string',
  int: Number.isSafeInteger,
  number: Number.isFinite,
  bool: (x) => typeof x === 'boolean',
};

/** What a component calls to have an action done, `does.pick(month)`, each with what comes with it. */
function doing(element) {
  const name = element.dataset.use.split('.').pop();
  const does = {};
  for (const one of element.dataset.does?.split(' ') ?? []) {
    const [action, rest] = one.split(':');
    const takes = rest?.split(',').map((x) => x.split('=')) ?? [];
    does[action] = (...given) => {
      const said = {};
      takes.forEach(([what, kind], i) => {
        if (kind && !KINDS[kind](given[i]))
          throw new TypeError(`${name}: does.${action} is given ${JSON.stringify(given[i])}, and \`${what}\` is ${kind}`);
        said[what] = given[i] ?? null;
      });
      const inside = element.parentElement?.closest('[data-live]');
      inside?.dispatchEvent(new CustomEvent('bs-does', { detail: [action, element, JSON.stringify(said)] }));
    };
  }
  return does;
}

/** Has one begin. What stands in it until then stays where that goes wrong. */
async function begin(element) {
  const one = { given: undefined, is: undefined };
  all.set(element, one);
  const name = element.dataset.use;
  try {
    const made = (await import(new URL(FROM[name], import.meta.url)))[name.split('.').pop()];
    if (all.get(element) !== one) return;
    const before = [...element.childNodes];
    element.replaceChildren();
    try {
      one.given = element.dataset.with;
      one.is = (await made(element, JSON.parse(one.given), doing(element))) ?? {};
    } catch (error) {
      element.replaceChildren(...before);
      throw error;
    }
    if (all.get(element) !== one) return void one.is.remove?.();
    element.setAttribute('data-ready', '');
    again(element);
  } catch (error) {
    console.error(error);
  }
}

/** Tells one what it is given now. One that has no way to be told begins anew. */
function again(element) {
  const one = all.get(element);
  if (!one?.is || one.given === element.dataset.with) return;
  if (!one.is.update) {
    end(element);
    begin(element);
    return;
  }
  one.given = element.dataset.with;
  one.is.update(JSON.parse(one.given));
}

function end(element) {
  const one = all.get(element);
  all.delete(element);
  one?.is?.remove?.();
}

const within = (node) => (node.nodeType !== 1 ? [] : node.matches(USED) ? [node] : node.querySelectorAll(USED));

new MutationObserver((changes) => {
  for (const x of changes) {
    if (x.type === 'attributes') again(x.target);
    // One that was only moved is still there.
    for (const node of x.removedNodes) for (const y of within(node)) if (!y.isConnected && all.has(y)) end(y);
    for (const node of x.addedNodes) for (const y of within(node)) if (y.isConnected && !all.has(y)) begin(y);
  }
}).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-with'] });

for (const x of document.querySelectorAll(USED)) begin(x);
