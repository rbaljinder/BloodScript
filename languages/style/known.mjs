/**
 * Writes `known.blood`, what CSS has: its properties with what each takes, its functions, units and the like.
 *
 *   node languages/style/known.mjs DIR     DIR has `node_modules` with `css-tree` and `mdn-data` in it
 *
 * It is run when CSS has more than it had, and never by an app or a build.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const from = createRequire(join(resolve(process.argv[2] ?? '.'), 'x.js'));
const { lexer } = from('css-tree');
const mdn = (what) => JSON.parse(readFileSync(from.resolve(`mdn-data/css/${what}.json`), 'utf8'));

/** What a type of value is, by a letter: a length, a percentage, a number, a colour, an angle, how long, a text, a name of one's own, a picture. */
const KIND = {
  length: 'l',
  percentage: 'p',
  number: 'n',
  integer: 'n',
  zero: 'n',
  color: 'c',
  'color-base': 'c',
  angle: 'a',
  time: 't',
  string: 's',
  'custom-ident': 'i',
  'dashed-ident': 'i',
  'custom-property-name': 'i',
  ident: 'i',
  flex: 'f',
  resolution: 'r',
  url: 'u',
  'declaration-value': '*',
  'any-value': '*',
};
const OLD =
  /^(-|activeborder|activecaption|appworkspace|background$|buttonhighlight|buttonshadow|captiontext|inactive|infobackground|infotext|menu|scrollbar|threed|window)/i;

/** The words and the kinds of value in a syntax. What stands in a function's brackets is its own. */
function taken(node, words, kinds, seen, inside) {
  if (!node) return;
  if (Array.isArray(node)) {
    let deep = 0;
    for (const x of node) {
      if (x.type === 'Function') deep += 1;
      else if (x.type === 'Token' && x.value === ')') deep -= 1;
      else if (deep === 0 || inside) taken(x, words, kinds, seen, inside);
    }
    return;
  }
  if (node.type === 'Keyword') words.add(node.name.toLowerCase());
  else if (node.type === 'Group') taken(node.terms, words, kinds, seen, inside);
  else if (node.type === 'Multiplier') taken(node.term, words, kinds, seen, inside);
  else if (node.type === 'Property') into(lexer.properties[node.name], `p ${node.name}`, words, kinds, seen, inside);
  else if (node.type === 'Type') {
    const name = node.name.replace(/\(\)$/, '');
    if (KIND[name]) kinds.add(KIND[name]);
    else into(lexer.types[node.name] ?? lexer.types[name], `t ${node.name}`, words, kinds, seen, inside);
  }
}
function into(found, id, words, kinds, seen, inside) {
  if (!found || seen.has(id)) return;
  seen.add(id);
  taken(found.syntax, words, kinds, seen, inside);
}
const of = (found, inside = false) => {
  const words = new Set();
  const kinds = new Set();
  into(found, 'x', words, kinds, new Set(), inside);
  return [[...words].filter((w) => /^-?[a-z][a-z0-9-]*$/.test(w) && !/^-(ms|khtml|moz|o)-/.test(w)).sort(), [...kinds].sort().join('')];
};

const ours = (name) =>
  !/^-(ms|khtml|moz|o|epub|apple|xv|wap|ah)-/.test(name) && !name.startsWith('*') && !name.startsWith('_') && name !== '--*';
const line = (name, [words, kinds]) => `${name} ${kinds || '-'} ${words.join(' ')}`.trim();
// Those of an `svg` have a length as a bare number.
const SVG = ['stroke-width', 'stroke-dasharray', 'stroke-dashoffset', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'baseline-shift'];
const properties = Object.keys(lexer.properties)
  .filter(ours)
  .sort()
  .map((name) => {
    const [words, kinds] = of(lexer.properties[name]);
    return line(name, [words, SVG.includes(name) && !kinds.includes('n') ? `${kinds}n` : kinds]);
  });
const face = lexer.atrules['font-face'].descriptors;
const descriptors = Object.keys(face)
  .filter(ours)
  .sort()
  .map((name) => line(name, of(face[name])));

const colours = of(lexer.types['named-color'])[0].concat(['transparent', 'currentcolor']);
const system = of(lexer.types['system-color'])[0].filter((x) => !OLD.test(x));
const all = new Set();
for (const x of [...Object.values(lexer.properties), ...Object.values(lexer.types)]) for (const w of of(x, true)[0]) all.add(w);
for (const w of [...colours, ...system]) all.delete(w);
const functions = new Set(Object.keys(mdn('functions')).map((x) => x.replace(/\(\)$/, '')));
for (const name of Object.keys(lexer.types)) if (/^[a-z][\w-]*\(\)$/i.test(name)) functions.add(name.slice(0, -2));
const called = (node) => {
  if (Array.isArray(node)) node.forEach(called);
  else if (node?.type === 'Function') functions.add(node.name);
  else if (node?.terms ?? node?.term) called(node.terms ?? node.term);
};
for (const x of [...Object.values(lexer.properties), ...Object.values(lexer.types)]) called(x.syntax);
for (const x of ['url', 'local', 'format', 'tech', 'rgb', 'rgba', 'hsl', 'hsla']) functions.add(x);
const selectors = Object.keys(mdn('selectors')).filter((x) => x.startsWith(':'));
const plain = (x) => x.replace(/\(\)$/, '').replace(/^:+/, '');
const pseudo = [...new Set(selectors.filter((x) => !x.startsWith('::')).map(plain))];
const parts = [
  ...new Set(
    selectors
      .filter((x) => x.startsWith('::') && !x.startsWith('::-ms'))
      .map(plain)
      .concat([
        '-webkit-search-cancel-button',
        '-webkit-inner-spin-button',
        '-webkit-outer-spin-button',
        '-webkit-calendar-picker-indicator',
        '-webkit-details-marker',
        '-webkit-scrollbar',
        '-webkit-scrollbar-thumb',
        '-webkit-scrollbar-track',
        '-webkit-file-upload-button',
      ]),
  ),
];

const text = (name, why, body) => `/// ${why}\nconst ${name}: str = """\n${body.map((x) => `    ${x}`).join('\n')}\n    """\n`;
const wrapped = (words) => {
  const out = [];
  for (const w of [...new Set(words)].sort())
    if (out.length && out.at(-1).length + w.length < 150) out[out.length - 1] += ` ${w}`;
    else out.push(w);
  return out;
};
writeFileSync(
  join(HERE, 'known.blood'),
  `/// What CSS has. Written by \`known.mjs\`, from what \`css-tree\` and \`mdn-data\` know of it: run that, and edit nothing here.
namespace bs.style

${text('PROPERTIES', "Each property, what it takes and the words it has for some of that. A length is `l`, a percentage `p`, a number `n`, a colour `c`, an angle\n/// `a`, how long `t`, a text `s`, a name of one's own `i`, a share of what is left `f`, how fine a picture is `r`, a file `u`, and `*` whatever there is.", properties)}
${text('FACE', 'The same of what a `@font-face` says.', descriptors)}
${text('WORDS', 'Every word that means something in some value, but for the colours.', wrapped(all))}
${text('COLOURS', 'The colours that have a name.', wrapped(colours))}
${text('SYSTEM', 'Those that are whatever they are in the system a page is seen on, `Canvas` and `Field`. A theme may have one by the name of any.', wrapped(system))}
${text('FUNCTIONS', 'What is written with brackets in a value.', wrapped([...functions].map((x) => x.toLowerCase()).filter((x) => !x.startsWith('-'))))}
${text('PSEUDO', 'What an element may be, after a `:`.', wrapped(pseudo))}
${text('PARTS', 'What an element has that is no element, after `::`.', wrapped(parts))}`,
);
