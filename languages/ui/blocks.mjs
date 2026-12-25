/**
 * Writes blocks.blood: what RaktUI has to draw with, as words of `.ui.bs`, read out of RaktUI's own source.
 *
 *   node languages/ui/blocks.mjs ../RaktUI            writes it
 *   node languages/ui/blocks.mjs ../RaktUI --check    says whether it is as that has it
 *
 * A component of RaktUI's is `name(view, theme, key, …, Spec { … }, message)`. Here its name is the word, what it cannot do
 * without stands after that, and what its spec takes is given by name: `badge "Paid" good icon=check`. Which there are, and what
 * each needs beside that, is the list below; types, defaults and choices are RaktUI's, and are not written down twice.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The words: `name: what it is called in RaktUI, where that differs, and what the signature does not say`.
 *
 * `at` are the parts that stand after the word, in order. `or` is what the rest of the signature is where it is not said.
 * Where one is `free` it keeps by itself which is open, unless it is given something in the `state` for that.
 * `more` are blocks after its own, each what one of its messages does.
 */
const LONG = { w: 'width', h: 'height' };
const WORDS = {
  // What says something.
  text: { fn: 'bs.ui.text' },
  heading: { at: ['words'], or: { size: '.Lg' } },
  eyebrow: {},
  code: {},
  kbd: {},
  value: { at: ['said'], or: { kind: '.Text' } },
  code_block: {},
  highlight_match: {},
  badge: {},
  hero_badge: {},
  ai_badge: { or: { kind: '.Pill' } },
  status_dot: { or: { tone: '.Neutral' } },
  tone_mark: { at: ['spec.said'], or: { tone: '.Neutral' } },
  counted_label: { at: ['label', 'count'] },
  avatar: {},
  avatar_group: { at: ['names'], or: { size: '.Md', max: '4' } },
  person: {},
  person_card: { or: { role: '""', email: '""', presence: '.None' } },
  person_link: {},
  callout: { at: ['spec.title'], more: ['dismiss'] },
  empty_state: { fn: 'raktui.empty_state_with', without: 'raktui.empty_state', at: ['spec.title'] },
  figure: { at: ['value'], or: { was: '""', note: '""', size: '.Md' } },
  media_card: { or: { width: '240.0' } },
  artwork: { or: { variant: '0', w: '240.0', h: '160.0' } },
  diff_count: { at: ['added', 'gone'] },
  meter: { at: ['value'] },
  progress_bar: { at: ['value', 'max'], or: { label: '""' } },
  radial_gauge: { at: ['value'] },
  strength_meter: { at: ['score'] },
  stat_card: { at: ['label', 'value'] },
  separator: {},
  separator_tall: {},
  separator_label: {},
  skeleton: { fn: 'bs.ui.skeleton' },
  skeleton_text: {},
  skeleton_card: {},
  waiting: {},
  shortcut_key: {},
  // What is pressed.
  button: {},
  icon_button: { at: ['label', 'glyph'] },
  chip: {},
  ghost_trigger: {},
  stat_action: { at: ['label', 'value'] },
  media_link: { or: { width: '240.0' } },
  // What is about something in the `state`.
  switch: { fn: 'raktui.switch_', at: ['name', 'on'] },
  switch_row: { at: ['label', 'on'] },
  toggle: { at: ['label', 'on'] },
  icon_toggle: { at: ['label', 'on'] },
  checkbox: { at: ['name', 'check'] },
  check_field: { at: ['label', 'check'] },
  consent: { at: ['statement', 'check'] },
  input: { at: ['label', 'value'], enter: true },
  text_field: { at: ['frame.label', 'value'], enter: true },
  money_field: { at: ['frame.label', 'raw'], enter: true, or: { symbol: '"£"' } },
  number_input: { at: ['label', 'value'] },
  otp_input: { at: ['label', 'value'] },
  password_input: { fn: 'bs.ui.password_input', at: ['label', 'value'], enter: true },
  text_area: { at: ['frame.label', 'value'] },
  color_picker: { fn: 'bs.ui.color_picker', at: ['label', 'value'] },
  slider: { at: ['label', 'value'] },
  rating: { at: ['name', 'score'] },
  date_picker: { at: ['label', 'value'], or: { today: 's.today_' } },
  date_field: { at: ['label', 'value'], or: { today: 's.today_' } },
  time_input: { at: ['label', 'value'] },
  yes_no: { at: ['question', 'answer'], or: { yes: '"Yes"', no: '"No"' } },
  pagination: { at: ['name', 'page'] },
  collapsible: { at: ['title', 'open'], free: true },
  // One of several, or some of them.
  segmented_control: { at: ['name', 'chosen'] },
  tab_list: { at: ['name', 'chosen'] },
  select: { at: ['label', 'chosen'] },
  listbox: { at: ['label', 'chosen'] },
  combobox: { at: ['label', 'chosen'] },
  entity_picker: { at: ['label', 'chosen'] },
  radio_group: { at: ['spec.label', 'chosen'] },
  choice_cards: { at: ['spec.label', 'on'] },
  multi_select: { at: ['label', 'chosen'] },
  combobox_multi: { at: ['label', 'chosen'] },
  listbox_multi: { at: ['label', 'chosen'] },
  checkbox_group: { at: ['spec.label', 'on'] },
  check_cards: { fn: 'bs.ui.check_cards', at: ['on'] },
  toggle_group: { at: ['name', 'on'] },
  // What is made of `item`s.
  kpi_strip: { at: [], or: { most: '4' } },
  facts: { fn: 'bs.ui.facts', at: [] },
  stepper: { at: ['name', 'now'] },
  breakdown_list: {},
  breadcrumbs: { at: [], or: { separator: '""' } },
  activity_feed: { fn: 'bs.ui.activity_feed', at: ['name'] },
  item_list: { fn: 'bs.ui.item_list', at: [] },
  icon_rows: { at: [] },
  dropdown_menu: { at: ['label'] },
  mini_bars: { at: ['name'] },
  sparkline: { at: ['name', 'values'] },
  funnel_chart: { at: ['name'] },
  donut_chart: { fn: 'bs.ui.donut_chart', at: ['name'] },
  scatter_chart: { at: ['name'] },
  checklist: { fn: 'bs.ui.checklist', at: ['title'] },
  // What is made of `part`s, each a block of its own.
  tabs: { at: ['name', 'chosen'], free: true },
  accordion: { at: [], or: { kind: '.Separated' } },
  carousel: { at: ['name', 'at'], free: true },
  // What holds others.
  plate: {},
  container: { fn: 'bs.ui.container' },
  toolbar: {},
  toolbar_group: {},
  field: { at: ['frame.label'] },
  form_section: { fn: 'bs.ui.form_section', at: ['spec.title'], optional: true },
  form_actions: {},
  why_not: {},
  bulk_action_bar: { more: ['clear'] },
  navigation_group: {},
  // What holds others side by side, as many as stand in its block.
  grid: {},
  flow: {},
  form_columns: {},
};

// ── Reading Blood ───────────────────────────────────────────────────────────

/** `s` in pieces at each of `at` that stands in no bracket and no text. */
const split = (s, at) => {
  const out = [];
  let [deep, quoted, bars, now] = [0, false, false, ''];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    now += c;
    if (quoted) {
      if (c === '\\') now += s[++i];
      else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    if ('([{<'.includes(c)) deep++;
    if (')]}'.includes(c) || (c === '>' && s[i - 1] !== '-')) deep--;
    // What a closure takes stands between two bars.
    if (c === '|') bars = !bars;
    if (deep === 0 && !bars && at.includes(c)) {
      out.push(now.slice(0, -1));
      now = '';
    }
  }
  return [...out, now].map((x) => x.trim()).filter(Boolean);
};

/** What stands between the bracket at `i` and its other half. */
const inside = (s, i) => {
  for (let j = i, deep = 0, quoted = false; j < s.length; j++) {
    if (quoted) {
      if (s[j] === '\\') j++;
      else if (s[j] === '"') quoted = false;
    } else if (s[j] === '"') quoted = true;
    else if ('([{'.includes(s[j])) deep++;
    else if (')]}'.includes(s[j]) && --deep === 0) return s.slice(i + 1, j);
  }
  throw new Error('a bracket is not closed');
};

const typed = (x) => {
  const [, how, name, rest] = /^(pub |mut |move )?(\w+): ([^]*)$/.exec(x) ?? [];
  if (!name) return null;
  const [ty, start] = split(rest.replace(' = ', '\u0001'), '\u0001');
  return { name, ty: ty.replace(/\s+/g, ' '), start, open: how === 'pub ' };
};

const read = (dir, from, all) => {
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith('.blood') || /_tests|package/.test(file)) continue;
    const text = readFileSync(join(dir, file), 'utf8')
      .replace(/'\\?.'/g, "'x'")
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/^([^"\n]*?)\/\/.*$/gm, '$1');
    for (const m of text.matchAll(/^pub (enum|struct) (\w+)(?:<[^>]*>)?\s*\{/gm)) {
      const parts = split(inside(text, m.index + m[0].length - 1), ',\n');
      if (m[1] === 'enum') all.enums[m[2]] = parts;
      else all.structs[m[2]] = parts.map(typed);
    }
    for (const m of text.matchAll(/^pub fn (\w+)(?:<[^(]*>)?\(/gm)) {
      const given = split(inside(text, m.index + m[0].length - 1), ',').map(typed);
      if (given[0]?.ty === 'ui.View<Msg>' && given[1]?.ty === 'raktui.Theme') all.fns[`${from}.${m[1]}`] = given.slice(2);
    }
    if (file === 'icon_names.blood') for (const m of text.matchAll(/^pub const (\w+): str/gm)) all.icons.push(m[1].toLowerCase());
    if (file === 'theme.blood' && from === 'raktui')
      for (const m of text.matchAll(/^pub const (LOOKS|PALETTES): \[str; \d+\] = \[([^\]]*)\]/gm))
        all.enums[m[1]] = m[2].replaceAll('"', '').split(', ');
  }
  return all;
};

const source = process.argv[2];
if (!source) {
  console.error('which checkout of RaktUI: node languages/ui/blocks.mjs ../RaktUI [--check]');
  process.exit(2);
}
const all = { enums: {}, structs: {}, fns: {}, icons: [] };
for (const x of ['', 'core', 'behaviors']) read(join(source, 'raktui', x), 'raktui', all);
// The colors that only one look has, and BloodScript's own look with its one.
for (const at of [join(source, 'looks'), join(HERE, '../../looks')])
  for (const x of readdirSync(at).filter((x) => x.endsWith('.blood') && !x.endsWith('_tests.blood')))
    for (const [, name] of readFileSync(join(at, x), 'utf8').matchAll(/name: "([a-z]+)", like: "[a-z]+"/g))
      if (!all.enums.PALETTES.includes(name)) all.enums.PALETTES.push(name);
all.enums.LOOKS.push('bloodscript');
read(join(HERE, '../../runtime/ui'), 'bs.ui', all);
Object.assign(all.enums, {
  Align: ['Start', 'Center', 'End', 'Baseline'],
  Justify: ['Start', 'Center', 'End', 'SpaceBetween', 'SpaceAround', 'SpaceEvenly'],
});
all.enums.Keys = split(
  inside(
    readFileSync(join(source, 'pkg/ui/touch.blood'), 'utf8').replace(/\/\/.*$/gm, ''),
    readFileSync(join(source, 'pkg/ui/touch.blood'), 'utf8')
      .replace(/\/\/.*$/gm, '')
      .indexOf(
        '{',
        readFileSync(join(source, 'pkg/ui/touch.blood'), 'utf8')
          .replace(/\/\/.*$/gm, '')
          .indexOf('pub enum Keys'),
      ),
  ),
  ',\n',
);

// ── Writing ─────────────────────────────────────────────────────────────────

const bare = (ty) => ty.replace(/^(raktui|bs\.ui|ui)\./, '');
const GLYPHS = new Set(['icon', 'glyph', 'leading', 'trailing']);
/** What a value of that type is given as, or nothing when it is not given by hand. */
const kind = (x) => {
  const ty = bare(x.ty);
  if (GLYPHS.has(x.name) && ty === 'str') return 'icon';
  if (/^Option<(.*)>$/.test(ty)) {
    const of = kind({ name: x.name, ty: /^Option<(.*)>$/.exec(ty)[1] });
    return of && !/\?|@/.test(of) ? `${of}?` : null;
  }
  if (['str', 'bool', 'f32', 'f64', 'u64', 'i64'].includes(ty)) return ty;
  if (ty === 'Vec<str>' || ty === '[str]') return 'strs';
  if (ty === 'Vec<f64>') return 'f64s';
  if (ty === 'Color') return 'color';
  if (ty === 'Sizing') return 'sizing';
  if (ty === 'fn(f64) -> str') return 'fn';
  if (ty === 'Ink') return null;
  if (all.enums[ty] && !all.enums[ty].some((v) => /[({]/.test(v))) return `:${ty}`;
  if (all.structs[ty] && ['ChoiceFrame', 'Span', 'FieldFrame', 'StatSpec'].includes(ty)) return `@${ty}`;
  return null;
};
/** Buttons that say they copy, which an app has no way to do yet: Blood's window reaches the clipboard, and what answers a message doesn't. */
const NOT_YET = new Set(['copyable', 'copied', 'copy_label']);
/** What RaktUI takes as a text and has a few of. */
const NAMES = { look: 'LOOKS', palette: 'PALETTES' };
const [structs, enums] = [new Map(), new Map()];
const need = (k) => {
  const name = k?.replace(/\?$/, '');
  if (/^[:%]/.test(name ?? '')) enums.set(name.slice(1), all.enums[name.slice(1)]);
  if (name?.startsWith('@')) spec(name.slice(1));
  return k;
};
const spec = (name) => {
  if (structs.has(name)) return;
  structs.set(name, []);
  structs.set(
    name,
    all.structs[name]
      .filter((x) => !NOT_YET.has(x.name))
      .map((x) => ({ ...x, kind: need(name === 'ThemeSpec' && NAMES[x.name] ? `%${NAMES[x.name]}` : kind(x)) }))
      .filter((x) => x.kind),
  );
};

const blocks = [];
const rules = [];
for (const [word, how] of Object.entries(WORDS)) {
  const fn = how.fn ?? `raktui.${word}`;
  const given = all.fns[fn];
  if (!given) throw new Error(`RaktUI has no ${fn}`);
  const at = how.at ?? [given.find((x) => x.name !== 'key' && x.ty === 'str')?.name].filter(Boolean);
  const more = [...(how.more ?? [])];
  let body = '';
  const out = [];
  for (const x of given) {
    const ty = bare(x.ty);
    const place = at.indexOf(x.name) + 1;
    const say = (k) => out.push(`${x.name}${place || ''}=${k}`);
    if (x.name === 'key') say('key');
    // A place among many is counted from one, as people do.
    else if (place && ty === 'u64' && ['page', 'now', 'at'].includes(x.name)) say(x.name === 'page' ? 'count' : 'nth');
    else if (word === 'carousel' && x.name === 'labels') {
      spec('Fold');
      say('labels:Fold');
    } else if (ty === 'Msg') {
      say('press');
      body = 'step';
    } else if (ty === 'Option<Msg>') say(`press?${more.shift() ?? ''}`);
    else if (/^\[?(Vec<)?(raktui\.)?\w+[\]>]$/.test(ty) && all.structs[bare(ty.replace(/^(\[|Vec<)|[\]>]$/g, ''))]) {
      const of = bare(ty.replace(/^(\[|Vec<)|[\]>]$/g, ''));
      spec(of);
      say(`list:${of}`);
      body ||= 'node';
    } else if (/^\|(mut )?ui\.View<Msg>\| -> \(\)$/.test(ty)) {
      say(how.without ? `body=${how.without}` : 'body');
      body = 'node';
    } else if (/^\|(mut )?ui\.View<Msg>, u64\| -> \(\)$/.test(ty)) {
      say('parts');
      body = 'node';
    } else if (ty === '|u64| -> Msg') say('pick');
    else if (ty === '|u64| -> bool') say('among');
    else if (/^\|.*\| -> Msg$/.test(ty)) say(`send:${/^\|(?:move )?(.*)\| -> Msg$/.exec(ty)[1].replaceAll(' ', '')}`);
    else if (all.structs[ty] && /State$/.test(ty)) say(`state:${x.ty}`);
    else if (all.structs[ty] && /(Spec|Frame)$/.test(ty)) {
      spec(ty);
      say(`${at.some((a) => a.startsWith(`${x.name}.`)) ? 'spec!' : 'spec'}:${x.ty}`);
    } else if (['Option<u64>', 'Vec<u64>', 'Check', 'Draft', 'Folds'].includes(ty) && !(kind(x) === 'u64?' && !place)) say(`is:${ty}`);
    else {
      const k = need(kind(x));
      if (!k) throw new Error(`${word}: ${x.name}: ${x.ty}`);
      const or = how.or?.[x.name] ?? x.start;
      if (or?.includes(' ')) throw new Error(`${word}: ${x.name} = ${or}`);
      // `width` and `height` are called that wherever they are given.
      if (!place && k === 'f32' && LONG[x.name]) out.push(`${LONG[x.name]}=${k}${or === undefined ? '' : `=${or}`}`);
      else say(`${k}${or === undefined ? '' : `=${or}`}`);
    }
  }
  for (const a of at) if (a.includes('.')) out.push(`${a.split('.')[1]}${at.indexOf(a) + 1}=in:${a.split('.')[0]}`);
  blocks.push(`${word} ${fn} ${out.join(' ')}`);
  const slots = at.map((_, i) => (how.optional ? '[says:expr]' : how.free && i ? '[of:expr]' : `${['says', 'of'][i]}:expr`));
  if (how.enter) body = 'step';
  // What is done once it has changed. Where it is given what there is to choose, that is either.
  const about = at.length === 2 && !how.free;
  if (about && !body && out.some((x) => /=(send:raktui\.(Date|Time|Color)Pick|send:(str|f64|bool)|pick)$/.test(x))) body = 'step';
  if (about && body === 'node' && out.some((x) => /=(is:(Option|Vec)<u64>|among)$/.test(x))) body = 'choice';
  const own = body
    ? [
        out.some((x) => /=press$/.test(x)) && !at.includes('on') && !at.includes('check')
          ? `body:{${body}}`
          : body === 'node' && !how.without && !/list:/.test(out.join())
            ? `body:{${body}}`
            : `[body:{${body}}]`,
      ]
    : [];
  rules.push(`    node ${word} = ${[...slots, 'attrs:marks', ...own, ...(how.more ?? []).map((m) => `[${m} ${m}:{step}]`)].join(' ')}`);
}
for (const x of [
  'TableColumn',
  'TableSpec',
  'BoardSpec',
  'BoardCard',
  'BoardLane',
  'ChartSpec',
  'DrawerSpec',
  'ModalSpec',
  'ConfirmSpec',
  'AlertSpec',
  'Toast',
  'SideItem',
  'SidebarSpec',
  'PageHeadSpec',
  'ThemeSpec',
  'BoxSpec',
  'ChartReference',
  'BadgeSpec',
  'CardSpec',
  'BesideSpec',
  'SplitSpec',
  'FormActionsSpec',
  'EmptyStateSpec',
  'SplitItem',
  'SplitViewSpec',
  'CalendarEvent',
  'CalendarViewSpec',
  'Command',
  'CommandSpec',
  'FormSectionSpec',
  'RadarSpec',
  'ShellSpec',
  'TableBulk',
  'BoardTag',
  'Toast',
  'SideItem',
  'ChartReference',
  'ChartSeries',
  'PageHeadSpec',
  'SidebarSpec',
])
  spec(x);

const lines = [
  ...blocks.map((x) => `block ${x}`),
  ...[...structs].map(
    ([name, of]) => `struct ${name} ${of.map((x) => `${x.name}${x.start === undefined ? '!' : ''}=${x.kind}`).join(' ')}`,
  ),
  ...[...enums].map(([name, of]) => `enum ${name} ${of.join(' ')}`),
  `icons ${all.icons.join(' ')}`,
];
const commit = execFileSync('git', ['-C', source, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
const wrapped = (s) => s;
const text = `/// What RaktUI has, as words of \`.ui.bs\` and as what each becomes. Written by blocks.mjs from RaktUI ${commit}: not by hand.
namespace bs.raktui

const BLOCK_WORDS: str = """
${rules.map(wrapped).join('\n')}
    """

const BLOCKS: str = """
${lines.map((x) => `    ${x}`).join('\n')}
    """
`;
const file = join(HERE, 'blocks.blood');
if (process.argv.includes('--check')) {
  if (readFileSync(file, 'utf8') !== text) {
    console.error('blocks.blood is not as RaktUI has it: node languages/ui/blocks.mjs writes it');
    process.exit(1);
  }
} else writeFileSync(file, text);
console.log(`${blocks.length} blocks, ${structs.size} specs, ${enums.size} choices, ${all.icons.length} icons`);
