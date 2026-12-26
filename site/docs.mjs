// Reads what `docs/` uses of Markdown, as what `docs.page.bs` draws.
const GITHUB = 'https://github.com/rbaljinder/BloodScript/blob/main/';
const slug = (x) =>
  x
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}\s_-]/gu, '')
    .replaceAll(' ', '-');

/** Where a link of `docs/` leads on the site: another of these pages, the cheat sheet, or the repository. */
const leads = (to) => {
  if (/^(https?:|#)/.test(to)) return to;
  if (!to.startsWith('../')) return to.replace(/^README\.md/, './').replace('.md', '.html');
  return to === '../CHEATSHEET.md' ? '../sheet.html' : GITHUB + to.slice(3);
};

const run = (how, to, text) => ({ text, code: how.includes('c'), strong: how.includes('s'), em: how.includes('e'), to });

/** A sentence, as runs that are code, strong or leant over, or lead somewhere. */
const runs = (text) => {
  const out = [];
  const go = (s, how, to) => {
    let plain = '';
    const flush = () => {
      if (plain) out.push(run(how, to, plain));
      plain = '';
    };
    for (let i = 0; i < s.length;) {
      const rest = s.slice(i);
      const code = /^(`+)([\s\S]*?[^`])\1(?!`)/.exec(rest);
      const link = /^\[((?:`[^`]*`|[^\]`])*)\]\(([^)\s]+)\)/.exec(rest);
      const strong = /^\*\*((?:`[^`]*`|[^`])+?)\*\*/.exec(rest);
      const em = /^\*([^*\s](?:[^*]*[^*\s])?)\*/.exec(rest);
      const hit = code ?? link ?? strong ?? em;
      if (!hit) {
        plain += s[i++];
        continue;
      }
      flush();
      if (code) out.push(run(`${how}c`, to, code[2].replace(/^ (.*) $/, '$1')));
      else if (link) go(link[1], how, leads(link[2]));
      else if (strong) go(strong[1], `${how}s`, to);
      else go(em[1], `${how}e`, to);
      i += hit[0].length;
    }
    flush();
  };
  go(text.replaceAll('\n', ' '), '', null);
  return out;
};

/** The cells of a row of a table. A `|` in one is written `\|`. */
const cells = (row) =>
  row
    .replace(/^\| ?/, '')
    .replace(/ ?\|$/, '')
    .split(/ ?(?<!\\)\| ?/)
    .map((c) => runs(c.trim().replaceAll('\\|', '|')));

/** Code, all on one line for now: the program gives it its lines and colours. */
const code = (text) => [{ n: 1, bits: [{ kind: 'plain', text }] }];

function blocks(lines) {
  const out = [];
  const say = (kind, more) => out.push({ kind, id: '', said: [], lines: [], head: [], rows: [], items: [], ...more });
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    const heading = /^(##+) (.*)$/.exec(line);
    if (line === '') i += 1;
    else if (heading) {
      say(`h${heading[1].length}`, { id: slug(heading[2]), said: runs(heading[2]) });
      i += 1;
    } else if (line.startsWith('```')) {
      const end = lines.indexOf('```', i + 1);
      if (end < 0) throw new Error(`no end of the code at ${line}`);
      say('code', { lines: code(lines.slice(i + 1, end).join('\n')) });
      i = end + 1;
    } else if (line.startsWith('|')) {
      // The first row names the columns, and the second only stands between.
      const rows = [];
      for (i += 2; lines[i]?.startsWith('|'); i += 1) rows.push({ cells: cells(lines[i]) });
      say('table', { head: cells(line), rows });
    } else if (line.startsWith('- ')) {
      const items = [];
      while (lines[i]?.startsWith('- ')) {
        const item = [lines[i].slice(2)];
        for (i += 1; lines[i]?.startsWith('  ') || (lines[i] === '' && lines[i + 1]?.startsWith('  ')); i += 1)
          item.push(lines[i].slice(2));
        items.push({ parts: blocks(item).map(({ said, lines: some }) => ({ said, lines: some })) });
      }
      say('list', { items });
    } else {
      const said = [];
      for (; lines[i] && !/^(```|\||- |#)/.test(lines[i]); i += 1) said.push(lines[i].replace(/^> /, ''));
      say(line.startsWith('> ') ? 'note' : 'said', { said: runs(said.join('\n')) });
    }
  }
  return out;
}

const plain = (some) => some.map((r) => r.text).join('');

/** The docs, each as `docs.page.bs` has a `Page`, by the name of its file here. `files` are their names and texts, in the order they are listed. */
export function pages(files) {
  const all = files.map(([file, text]) => {
    const [first, ...lines] = text.trimEnd().split('\n');
    const title = first.replace(/^# /, '');
    const some = blocks(lines);
    return {
      file,
      at: file === 'README.md' ? '' : file.replace('.md', ''),
      name: runs(title),
      title: plain(runs(title)),
      about: plain(some[0].said),
      spots: some.filter((b) => b.kind === 'h2').map((b) => ({ id: b.id, name: plain(b.said) })),
      blocks: some,
    };
  });
  const named = (p) => (p.at === '' ? 'The languages' : p.title.replace(/,? \.(\w+\.)?bs$/, '').replace(/, the same.*/, ''));
  return all.map((p) => ({
    ...p,
    docs: all.map((d) => ({ file: d.at === '' ? './' : `${d.at}.html`, name: named(d), open: d === p })),
  }));
}
