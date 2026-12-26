/** Random pages and random props for them, from a seed: what the parity test compares over. */
export function random(seed) {
  let s = seed >>> 0;
  const next = () => ((s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0), (s ^ (s >>> 13)) >>> 0);
  const upTo = (n) => next() % n;
  return { upTo, pick: (list) => list[upTo(list.length)], chance: (n) => upTo(n) === 0 };
}

const WORDS = ['', 'a', '<b>', '"q"', "it's", '&amp;', 'naïve ☂', '\n', ' x ', '0', '$name', '{y}', '\\', '🚗'];
const NUMBERS = [0, -0, 1, -1, 0.1, 2.5, 1e21, 1e-7, 123456789.125, -0.001, 1.005, 1234567, 0.5, 1.5, 1e300, 5e-324, 99.995];
const URLS = ['', '/a', '/b?x=1&y=2', 'javascript:alert(1)', ' java\nscript:x', 'https://x.test/"', 'data:image/png;base64,AA'];

const DAYS = ['2024-02-29', '0001-01-01', '9999-12-31', '1969-12-31', '2026-12-23', '1900-03-01'];
const TIMES = [
  '2026-12-23T16:48:05.123Z',
  '1970-01-01T00:00:00.000Z',
  '1969-12-31T23:59:59.999Z',
  '9999-12-31T23:59:59.999Z',
  '2024-02-29T09:05:00.000Z',
];

export const props = (r) => ({
  t: r.pick(WORDS),
  u: r.pick(URLS),
  n: r.upTo(5) - 1,
  f: r.pick(NUMBERS),
  b: r.chance(2),
  mt: r.pick([undefined, null, ...WORDS]),
  mn: r.pick([undefined, null, 0, 7]),
  mb: r.pick([undefined, null, true, false]),
  list: Array.from({ length: r.upTo(4) }, () => ({
    name: r.pick(WORDS),
    size: r.upTo(3),
    note: r.pick([undefined, null, 'n', '']),
    kin: Array.from({ length: r.upTo(3) }, () => ({ age: r.upTo(5) - 2, on: r.chance(2), old: r.pick([undefined, null, 1, 5]) })),
  })),
  words: Array.from({ length: r.upTo(4) }, () => r.pick(WORDS)),
  d: r.pick(DAYS),
  ts: r.pick(TIMES),
  md: r.pick([undefined, null, ...DAYS]),
  mat: r.pick([undefined, null, ...TIMES]),
  mi: r.pick([undefined, null, { name: r.pick(WORDS), size: r.upTo(3), note: r.pick([undefined, null, 'n', '']), kin: [] }]),
  few: r.pick(['s', 'l']),
  typed: r.pick([{}, { a: r.pick(WORDS) }, { a: 'x', c: r.pick([null, ...WORDS]) }]),
});

const quote = (s) => `"${s.replace(/[\\"{]/g, '\\$&').replace(/\n/g, '\\n')}"`;

/** A page of `count` components, each drawing something else from the same props; `without` says which are left out. */
export function page(seed, count, without = new Set()) {
  const r = random(seed);
  const text = (d, item) =>
    r.pick([
      () => quote(r.pick(WORDS)),
      () => 't',
      () => (item ? 'it.name' : 't'),
      () => '"{t}"',
      () => '"{t}{n}"',
      () => `"${r.pick(['', 'x ', '&'])}{f}${r.pick(['', '<'])}"`,
      () => '(mt ?? t)',
      () => `(mi?.${r.pick(['name', 'note'])} ?? t)`,
      () => `(mt ?? ${quote(r.pick(WORDS))})`,
      () => '(mt ?? mi?.note ?? values.c ?? t)',
      () => '"{year(ts)} {month(ts)} {weekday(ts)} {days(ts, d)} {years(d, ts)} {add_months(ts, n)} {month_start(ts)} {month_end(ts)}"',
      () => '(t ?? "never")',
      () => 'group(n * 1234567)',
      () => `fixed(f, ${r.upTo(4)})`,
      () => 'join(words, ", ")',
      () => 'join(list.name, ", ")',
      () => 'join(list.name where it.size > 1, "/")',
      () => '(first(words) ?? "none")',
      () => '(first(list)?.name ?? t)',
      () => '(first(list.note where it.size > 0) ?? "-")',
      () => '(first(list where it.size > 1)?.name ?? "-")',
      () => 'twice(t)',
      () => r.pick(['said(t)', 'said(t, n=n)', 'said(of=t, m=mt)', 'said(t, m=t, n=mn)']),
      () => 'trim(t)',
      () => 'lower(t)',
      () => 'upper(t)',
      () => '(mi && mi.note ? mi.note : t)',
      () =>
        r.pick([
          '"{d}"',
          '"{ts}{t}"',
          '"{(md ?? d)}"',
          '"{(d + 90m)}"',
          '"{add_months(d, n)}"',
          '"{month_end(add_months(d, n))}"',
          '"{month_start(date(ts))} {month_end(d)}"',
          'join([t, "-", "{n}"], "/")',
          '"{add_months(d, n * 11)}"',
        ]),
      () => r.pick(['few', '(few == "s" ? t : few)', '(values.a ?? few)', '(values.b ?? t)', '"{(values.c ?? "no")}"']),
      () =>
        `format(${r.pick(['d', 'ts', 'date(ts) - 400d'])}, ${r.pick(['"dddd D MMMM YYYY"', '"ddd DD.MM, MMM"', '"YYYY-MM-DDT"', '"M/D, MM"'])})`,
      () => 'format(ts + 90s, "HH:mm:ss, D")',
      () => (d > 0 ? `(${bool(d - 1, item)} ? ${text(d - 1, item)} : ${text(d - 1, item)})` : 't'),
    ])();
  const int = (item) =>
    r.pick([
      'n',
      '3',
      'n + 1',
      '(-n)',
      'count(list)',
      'len(t)',
      'n % 2',
      item ? 'it.size' : 'n',
      'days(d, date(ts))',
      'minutes(ts, ts + 90m)',
      'hours(ts + 5h, ts)',
      'seconds(ts - 1500s, ts)',
      'round(n * 2.5)',
      'round(f)',
      'floor(f)',
      'ceil(-f)',
      'round(-n / 2)',
      'min(n, 2)',
      'max(len(t), n)',
      '(mn && mn > 3 ? 1 : 2)',
      'sum(list.size)',
      '(max(list.size) ?? n)',
      '(min(list.size where it.note) ?? 0)',
      '(max([n, 2, len(t)]) ?? 1)',
      'count(list where it.size > 1)',
      'sum((list where it.size > n).size)',
      'count((list where it.name != t) where it.size > 1)',
      'count(n..n + 5 where it % 2 == 0)',
      'sum(1..=4 where it > n || it == 2)',
      'count(d..d + 9d where weekday(it) == 7)',
      'count(words where len(it) > 1 && it != t)',
      'count(list where it.size > count(words where it == t))',
      'sum(list.size where it.note && it.size < 2)',
      'sum(list.kin.age)',
      'count(list.kin where it.on)',
      'sum(list.kin.age where it.age > 0 || it.on)',
      'count(list.kin)',
      'count(list)',
      'floor(f / 1000)',
      'ceil(n * 0.3)',
      'hour(ts)',
      'minute(ts)',
      'year(d)',
      'month(date(ts))',
      'weekday(d)',
      'weekday(add_months(d, n))',
      'sum(list.kin.old)',
      'sum(list.kin.old where it.on)',
      '(mb ? 1 : 2)',
      'years(d, date(ts))',
      'months(d, date(ts))',
      'more(n)',
      'more(n, by=3)',
      'add(n)',
      'add(n, all=false)',
      'count([n, 3])',
      'sum([n, 2, len(t)])',
      'count([t])',
    ]);
  const number = () =>
    r.pick([
      'f',
      '2.5',
      'n / 2',
      'f + n',
      '-f',
      '(mn ?? 1)',
      'max(f, n)',
      'min(2.5, f)',
      '(avg(list.size) ?? 0)',
      '(avg(list.size where it.size > 1) ?? f)',
      '(avg([mn ?? 2, n, f]) ?? 0)',
    ]);
  const bool = (d, item) =>
    r.pick([
      () => 'b',
      () => 'true',
      () =>
        r.pick([
          'd < date(ts)',
          'd + 7d >= (md ?? d)',
          'ts - 30m == ts',
          'date("2024-02-29") == d',
          '!md',
          'ts + n * 90m > ts',
          'd - n * 7d < d',
          'max(d, date(ts)) == d',
          'd + 7h < ts',
          'add_months(d, 1) > date(ts)',
          'month_start(d) in [d, date(ts)]',
          '"s" in [few, "l"]',
          'few == "s"',
          'few != "l"',
        ]),
      () => r.pick(['mt == t', 't != mt', 'mt == mi?.note', 'mn == n', 'mn != 7', 'md == d', 'mat != ts', 'mi?.size == 1']),
      () =>
        r.pick([
          '(mt && len(mt) > 1 || false)',
          '(mi && mi.note && mi.note == t || false)',
          '(!mt || mt == t)',
          '(!md || !mn || mn > 1 && md > d)',
          't in words',
          '(mt ?? "a") !in [t, "a"]',
          'n % 3 in [n, 2, 0]',
          'n !in [f, n]',
          'n in 1..=5',
          'n + 1 !in f..n * 2',
          'd in d..=d + 3d',
        ]),
      () => `${int(item)} > ${int(item)}`,
      () => `${number()} <= ${int(item)}`,
      () => `t ${r.pick(['==', '!='])} ${text(0, item)}`,
      () => (d > 0 ? `(!b && ${bool(d - 1, item)})` : '!mt'),
      () => (d > 0 ? `(mb && !(mb && b) || ${bool(d - 1, item)})` : '!mb'),
      () => r.pick(['mb == none', 'mb != none', '(mb == none || mb == b)', 'count(list where mb != none && it.size > 1) > n']),
      () => (d > 0 ? `(mn || ${bool(d - 1, item)})` : 'b'),
    ])();
  // What is there or not stands by itself.
  const BARE = ['hidden', 'checked', 'required', 'readonly', 'disabled', 'novalidate', 'selected', 'autoplay', 'muted', 'playsinline'];
  const given = (name, value) => (value === 'true' && BARE.includes(name) ? ` ${name}` : ` ${name}=${value}`);
  const attributes = (tag, item) => {
    const all = {
      class: () => text(1, item),
      id: () => r.pick([text(1, item), int(item), number()]),
      title: () => r.pick(['mt', 'd', 'mat', 'mi?.note', text(1, item)]),
      hidden: () => bool(1, item),
      tabindex: () => int(item),
      'aria-hidden': () => bool(1, item),
      'style.color': () => r.pick(['mt', text(1, item)]),
      'style.background-color': () => r.pick(['u', '"\u00a0red\ufeff "', 'mt']),
      'style.width': () => '"{n}px"',
      'data-x': () => r.pick([text(1, item), number(), 'mn', bool(0, item), 'ts', 'md', 'd + 1d']),
      draggable: () => bool(0, item),
      ...(tag === 'a' && {
        href: () => r.pick(['u', '"/x/{n}"', 'mt', '"/on/{d}?at={ts}"', '(b ? "/on/{month_start(d)}" : u)']),
        download: () => r.pick(['b', 'mt', 't']),
      }),
      ...(tag === 'img' && {
        src: () => r.pick(['u', '"/i{n}.png"', '"/i.png"', 'mt']),
        alt: () => text(0, item),
        loading: () => r.pick(['"lazy"', '"eager"', 'b ? "lazy" : "eager"']),
        srcset: () => r.pick(['u', 'mt']),
        sizes: () => r.pick(['mt', '"50vw"']),
        fetchpriority: () => r.pick(['"high"', '"low"', '"auto"']),
        crossorigin: () => r.pick(['"anonymous"', '"use-credentials"', '""']),
        referrerpolicy: () => '"origin"',
      }),
      ...(tag === 'input' && {
        name: () => text(0, item),
        type: () => r.pick(['"text"', '"checkbox"']),
        checked: () => bool(0, item),
        value: () => r.pick(['t', 'n', 'mt', 'mi?.name', 'd', 'ts', 'md', 'mat']),
        size: () => int(item),
        required: () => bool(0, item),
        readonly: () => 'true',
      }),
      ...(tag === 'textarea' && {
        value: () => r.pick(['t', 'n', 'mt', 'd', 'mat', '"\\n{t}"']),
        rows: () => int(item),
        required: () => 'b',
      }),
      ...(tag === 'select' && { value: () => r.pick(['t', 'n', 'mt', 'mn', 'f', 'd', 'md']), name: () => 't' }),
      ...(tag === 'button' && {
        name: () => 't',
        value: () => 't',
        disabled: () => bool(0, item),
        formaction: () => 'u',
        formmethod: () => '"post"',
      }),
      ...(tag === 'form' && { action: () => 'u', method: () => '"post"', novalidate: () => bool(0, item), enctype: () => 't' }),
      ...(tag === 'svg' && { viewBox: () => '"0 0 1 1"', 'stroke-width': () => number(), width: () => int(item) }),
      ...(tag === 'td' && { colspan: () => int(item), rowspan: () => int(item) }),
      ...(tag === 'label' && { for: () => text(0, item) }),
      ...(tag === 'video' && { autoplay: () => 'b', muted: () => 'b', playsinline: () => 'b', src: () => 'u' }),
    };
    return Object.keys(all)
      .map((k) => [r.upTo(1000), k])
      .sort((a, b) => a[0] - b[0])
      .slice(0, r.upTo(5))
      .map(([, k]) => given(k, all[k]()))
      .join('');
  };
  let lets = 0;
  // The elements round what is drawn. A page that has one where a browser would move it is refused, so none is made.
  let round = [];
  const within = (tag, make) => {
    const was = round;
    round = [...round, tag];
    const out = make();
    round = was;
    return out;
  };
  const stands = (tag) =>
    !(['a', 'button', 'form'].includes(tag) && round.includes(tag)) && !(['div', 'p', 'form', 'hr'].includes(tag) && round.includes('p'));
  const nodes = (d, item) => Array.from({ length: r.upTo(d > 0 ? 5 : 3) }, () => node(d, item)).join('\n');
  const node = (d, item) => {
    const drawn = () =>
      `= ${r.pick([() => text(1, item), () => text(1, item), () => int(item), number, () => 'mt', () => 'mn', () => r.pick(['d', 'ts', 'md', 'mat', 'date(ts)', 'd - 31d', 'ts + 1h']), () => r.pick(['mi?.name', 'mi?.size', 'mi?.note']), () => (item ? 'it.note' : 't')])()}`;
    if (d === 0) return drawn();
    return r.pick([
      drawn,
      drawn,
      () => {
        const drawnAs = r.pick(['div', 'span', 'p', 'a', 'button', 'form', 'svg', 'label', 'video', 'picture', 'strong']);
        const tag = stands(drawnAs) ? drawnAs : 'span';
        return `${tag}${attributes(tag, item)}${r.chance(6) ? '' : ` {\n${within(tag, () => nodes(d - 1, item))}\n}`}`;
      },
      () => {
        const drawnAs = r.pick(['img', 'img', 'input', 'br', 'hr']);
        const tag = stands(drawnAs) ? drawnAs : 'br';
        return `${tag}${attributes(tag, item)}`;
      },
      () =>
        `if ${bool(1, item)} {\n${nodes(d - 1, item)}\n}${r.chance(2) ? '' : ` else ${r.chance(3) ? `if ${bool(0, item)} { ${node(d - 1, item)} }` : `{\n${nodes(d - 1, item)}\n}`}`}`,
      () => `if mt { = mt\n"{mt}{t}"\nb title=mt { = mt } } else { ${nodes(d - 1, item)} }`,
      () => `textarea${attributes('textarea', item)}`,
      () => `textarea rows=2 { = ${r.pick(['t', 'n', 'mt', 'd', 'mat', '"\\n{t}"'])} }`,
      () =>
        `select${attributes('select', item)} {\n${Array.from({ length: r.upTo(4) }, () => `option value=${r.pick(['t', 'n', 'f', 'd', '""'])}${r.chance(3) ? given('selected', bool(0, item)) : ''}${attributes('option', item)} { ${drawn()} }`).join('\n')}\n${r.pick(['each one, at in list', 'each one, at in list where IT.size > n', 'each one, at in list where IT.note && one.size != n', 'each one, at in (list where it.size > 0) where IT.name != t']).replace('IT', item ? 'one' : 'it')} { option value=one.name { = one.name = at } }\n}`,
      () => `if mi?.${r.pick(['name', 'note', 'size'])} { ${node(d - 1, item)} } else { ${node(0, item)} }`,
      () => `if mi?.note { = mi.note\n= mi.name\n${node(d - 1, item)} } else { ${node(0, item)} }`,
      () => `if mi?.size && ${r.pick(['mi.size > 1', 'b', 'mi?.note'])} { = mi.name }`,
      () => `= ${r.pick(['mi?.note ? mi.note : t', 'mi?.note && mi.size > 1 ? "{mi.note}{mi.name}" : t', '!mi?.note ? t : "x"'])}`,
      () => `if mn { = mn + 1 }`,
      () =>
        round.includes('p')
          ? drawn()
          : `table${attributes('table', item)} { tbody { tr { td${attributes('td', item)} { ${within('td', () => node(d - 1, item))} } } } }`,
      () => `select { optgroup${attributes('optgroup', item)} { option value=t { ${drawn()} } } }`,
      () =>
        round.includes('p')
          ? drawn()
          : `pre${attributes('pre', item)} { ${r.pick([
              () => `= ${r.pick(['t', 'n', 'mt', 'd', '"\\n{t}"', 'b ? t : "\\nx"', '"\\n x"'])}`,
              () => `code { ${drawn()} }`,
              () => within('pre', () => `${node(0, item)}\nb { ${drawn()} }`),
            ])()} }`,
      () =>
        `select multiple${r.chance(3) ? '' : ` value=${r.pick(['words', 'list.name', 'list.size', '[t, "a"]', '[n, 2]'])}`} { option { = ${r.pick(['t', 'n', '"{t}{n}"', '"2"', 'f'])} }\n${r.pick(['each one in words { option { = one } }', 'each one in list { option value=one.size selected=b { = one.name } }', 'option value="a" { "A" }'])} }`,
      () =>
        `math${r.chance(2) ? ' display="block"' : ''} { mrow { mi mathvariant="normal" { = t } mo stretchy=${bool(0, item)} fence=mb { "(" } mfrac linethickness="{n}px" { mn { = ${int(item)} } mn { = f } } } }`,
      () =>
        `svg viewBox="0 0 {n} 1" { title { = ${r.pick(['t', '"{t}{n}"', 'mt'])} } use href=u filter { feGaussianBlur stdDeviation=${number()} } animate attributeName="x" dur="{n}s" }`,
      () => `input type="color" alpha=${r.pick(['b', 'mb ?? false', 'n > 1'])} colorspace="display-p3"`,
      () => {
        const [a, b] = [`v${(lets += 1)}`, `w${lets}`];
        const [made, counts] = r.pick([
          ['"{t}{n}"', 'len'],
          ['mt ?? t', 'len'],
          ['list', 'count'],
        ]);
        return `if ${bool(0, item)} { = t\nlet ${a} = ${r.pick([() => text(1, item), () => int(item), () => 'mt', () => 'd', () => 'mi?.name', () => 'words'])()}\n${node(d - 1, item)}\nlet ${b} = ${made}\n${r.pick([`b { ${node(0, item)} }`, `span title="{${counts}(${b})}" { ${node(0, item)} }`])} } else { let ${a} = ${text(0, item)}\ni title=${a} { = ${a} } = ${a} }`;
      },
      () => `if mt && len(mt) > 1 && mn { = mt = mn }`,
      () => `each it, at in list by ${r.pick(['"{at}"', 'it.note', 'mt'])} {\n${nodes(d - 1, true)}\n}`,
      () =>
        `if ${bool(0, item)} { let note = mt\nlet size = n\neach it in list where ${r.pick(['it.note == note || it.size > size', 'note && it.note', 'it.size == n || it.size == size && it.size < 9', 'it.size == n', 'it.name == t && it.size == n', 'it.size == size', 'it.size == size && it.note == note', '!it.note || n == 1', 'contains(it.name, t) && it.note == mt'])} by it.name { = it.name = note }\n= count(list where it.size == n)\n= sum(list.size where it.size > size) }`,
      () => `if mt { if mt && b { = mt } else { i { = mt } } }`,
      () => `each word in words { = word }`,
      () =>
        `each i in ${r.pick(['1..5', '0..count(words) + 1', '1..=count(words)', 'n..=n + 2', '3..count(words) + 6', 'n..n + 3'])} where i < 60 && i > -60 { = i }`,
      () =>
        `each i in ${r.pick(['d..d + 3d', 'd..=d + 3d', 'ts..=ts + 26h', 'd - 2d..d', 'ts..ts + 4d', 'd..d + 49h'])} where i < d + 40d { = i }`,
      () =>
        `each it, at in list where ${r.pick(['it.size > 0', 'it.note', 'it.name == t', 'it.name == t && it.size < n', '!b || it.note == mt', 'it.size == n || !it.note', 'it.size < 2 && it.note == mt'])} by ${r.pick(['"{at}"', 'it.note'])} {\n${nodes(d - 1, true)}\n}${r.chance(2) ? '' : ` else {\n${nodes(d - 1, item)}\n}`}`,
      () => `each word, at in words { b { = at } } else { ${nodes(d - 1, item)} }`,
      () => `each one in ${r.pick(['list.name', 'list.size', 'list.note', 'list.kin.age', '(b ? list.name : words)'])} { = one }`,
      () => `Show { ${drawn()} }`,
      () => `each one in ${r.pick(['[t, "z"]', '[mt, t]', '[n, 2.5]', '[d]'])} { = one }`,
      () =>
        `Frame label=${text(0, item)}${r.chance(2) ? ` tone=${r.pick(['mt', 't'])}` : ''}${r.chance(4) ? '' : ` {\n${nodes(d - 1, item)}\n}`}`,
      () => `Map n=${r.pick(['n', 'f', '2'])}`,
    ])();
  };
  const TAKES =
    't: text, u: text, n: int, f: number, b: bool, mt: text?, mn: int?, mb: bool?, list: [Item], words: [text], mi: Item?, d: date, ts: time, md: date?, mat: time?, few: "s" | "l", values: fields';
  return `type Kin { age: int  on: bool  old: int? }
type Item { name: text  size: int  note: text?  kin: [Kin] }
fn said(of: text, n: int?, m: text?) -> text = "{of}{(n ?? 7)}{(m ?? "none")}"
fn more(n: int, by: int = 2) -> int = n * by
fn add(n: int, all: bool = true, by: text = "$x i64", much: number = 2, less: int = -1) -> int = all ? n + len(by) + less : n
fn twice(of: text) -> text = "{of}{of}"
component Frame(label: text, tone: text?) { = label
  slot
  = tone
  i { slot } }
component Show { i { slot } }
component Picture(u: text, mt: text?, t: text) { img src=u srcset=mt sizes="50vw" fetchpriority="high" crossorigin="anonymous" referrerpolicy="origin" alt=t }
component Map(n: number) { "n is " = n }
${Array.from({ length: count }, (_, i) => {
  const drawn = nodes(3, false);
  return `component C${i}(${TAKES}) {\n${without.has(i) ? '= t' : drawn}\n}`;
}).join('\n')}
`;
}
