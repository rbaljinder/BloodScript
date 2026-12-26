/** What a file is called, and what that makes it to the others and to Blood. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { compiler } from '../bs.mjs';
import { ROOT, work } from './fixtures.mjs';

const bs = compiler();
const put = (dir, files) => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
};
const said = (dir, ...words) => {
  const { status, stdout, stderr } = spawnSync(bs, words, { cwd: dir, encoding: 'utf8' });
  return { status, all: stdout + stderr };
};

test('files of several kinds share a name, and a value has it too', () => {
  const dir = work('one-name');
  for (const f of ['package.blood', 'package.lock']) cpSync(join(ROOT, 'starter', f), join(dir, f));
  put(dir, {
    'books.model.bs': `table Book { title: text, price: int }
query books() -> [Book] { from Book  sort title }
query book(id: int) -> Book? { from Book  where id == $id }
change add_book(title: text, price: int) -> int { add Book { title = $title, price = $price } }
`,
    'books.rules.bs': `import "books.model.bs"
rules shelf(book: Book) -> text {
  when book.price > 1000 -> "glass"
  else -> "open"
}
`,
    'books.html.bs': `import "books.model.bs"
import "books.rules.bs"
component Shelf(books: [Book]) { ul { each book in books by book.id { li { "{book.title}: {shelf(book)}" } } } }
`,
    'books.flow.bs': `import "books.model.bs"
flow dusted from queue "dust" as id: int -> require books = book(id) -> log books.title
`,
    // Blood of the app's own under the same first name, and locals that have it as well.
    'books.blood': 'namespace books\n\npub fn loud(books: str) -> str { "$books!" }\n',
    'more.rules.bs': 'use loud(books: text) -> text from "books.loud"\nfn heard(books: text) -> text = loud(loud(books))\n',
    'main.blood': `namespace app

pub fn main() -> u8 {
    provide { std.sys.Host } {
        try {
            provide { sql.sqlite.Open("books.db", sql.sqlite.OpenOptions { trusted: true }) } { shown()? }
            0
        } catch { _ => 1 }
    }
}

fn shown() needs { sql.Db, std.sys.Stdio } fails { sql.Error, bs.data.Unfit } {
    books.model.prepare()?
    let id = books.model.add_book("Emma", 1200)?
    books.model.add_book("Ada", 900)?
    let all = books.model.books()?
    std.sys.Stdio.eprintln(books.html.ShelfProps { books: all.clone() }.html().to_str() ?? "")
    if books.model.book(id)? is .Some(b) { std.sys.Stdio.eprintln("\${books.rules.shelf(b)} \${more.rules.heard(b.title)}") }
}
`,
  });
  const ran = said(dir, 'run');
  assert.equal(ran.status, 0, ran.all);
  assert.match(ran.all, /<li>Ada: open<\/li><li>Emma: glass<\/li>/);
  assert.match(ran.all, /^glass Emma!!$/m);
  for (const kind of ['model', 'rules', 'html', 'flow'])
    assert.match(readFileSync(join(dir, `gen/books.${kind}.blood`), 'utf8'), new RegExp(`^namespace books\\.${kind};?`, 'm'));
  // What goes wrong in one of them is said of that one.
  writeFileSync(join(dir, 'books.rules.bs'), 'import "books.model.bs"\nrules shelf(book: Book) -> text { else -> book.titel }\n');
  assert.match(said(dir, 'check').all, /^books\.rules\.bs:2:\d+: Book has no `titel`; did you mean title\?/m);
});

test('a table or a type may be called what Blood calls one of its own', () => {
  const dir = work('blood-names');
  for (const f of ['package.blood', 'package.lock']) cpSync(join(ROOT, 'starter', f), join(dir, f));
  put(dir, {
    'lib.model.bs': `table Show { name: text  copies: [Copy] }
table Copy { show: Show  box: Box?  cost: int? }
table Box { name: text unique  copies: [Copy] }
type Out { id: int  show: Show.name  cost: int? }
type Map { name: text  outs: [Out]  first: Out?  mean: number? }
query outs() -> [Out] { from Copy  let show = show.name  sort id }
query copies() -> [Copy] { from Copy  sort id }
query box(id: int) -> Box? { where id == $id }
change add_show(name: text) -> int { add Show { name } }
change add_copy(show: int, cost: int?) -> int { add Copy { show  cost } }
`,
    'say.rules.bs': `import "lib.model.bs"
type Tape { n: int  of: [Out] }
fn map(name: text, outs: [Out]) -> Map = Map { name, outs, first = first(outs), mean = avg(outs.cost) }
fn tape(m: Map) -> Tape = Tape { n = count(m.outs), of = m.outs }
rules dear(o: Out) -> bool { when o.cost && o.cost > 10 -> true  else -> false }
`,
    'lib.html.bs': `import "lib.model.bs"
import "say.rules.bs"
type Set { on: Out  n: int }
component One(on: Set) { li { "{on.on.show} {on.n} {dear(on.on) ? "dear" : "cheap"}" } }
component All(m: Map) { ul { each o in m.outs by o.id { One on=(Set { on = o, n = tape(m).n }) } }  p { "{fixed(m.mean ?? 0, 2)}" } }
`,
    'lib.flow.bs': `import "lib.model.bs"
flow boxed from queue "boxes" as id: int -> require b = box(id) -> each c in copies() { log "{b.name} {c.id}" }
`,
    'main.blood': `namespace app

pub fn main() -> u8 {
    provide { std.sys.Host } {
        try {
            provide { sql.sqlite.Open("lib.db", sql.sqlite.OpenOptions { trusted: true }) } { shown()? }
            0
        } catch { _ => 1 }
    }
}

fn shown() needs { sql.Db, std.sys.Stdio } fails { sql.Error, bs.data.Unfit } {
    lib.model.prepare()?
    let id = lib.model.add_show("Hamlet")?
    for cost in [Option<i64>.Some(12), .Some(3), .None] { lib.model.add_copy(id, cost)? }
    let m = say.rules.map("Mine", lib.model.outs()?)
    std.sys.Stdio.eprintln(lib.html.AllProps { m }.html().to_str() ?? "")
}
`,
  });
  const ran = said(dir, 'run');
  assert.equal(ran.status, 0, ran.all);
  assert.match(ran.all, /<ul><li>Hamlet 3 dear<\/li><li>Hamlet 3 cheap<\/li><li>Hamlet 3 cheap<\/li><\/ul><p>7\.50<\/p>/);
});

test('two files that would be one namespace are refused by both names', () => {
  const dir = work('two-of-one');
  for (const f of ['package.blood', 'package.lock']) cpSync(join(ROOT, 'starter', f), join(dir, f));
  put(dir, {
    'shop.rules.bs': 'fn a() -> int = 1\n',
    'old/shop.rules.bs': 'fn b() -> int = 1\n',
    'main.blood': 'namespace app\n\npub fn main() { }\n',
  });
  const { status, all } = said(dir, 'check');
  assert.notEqual(status, 0);
  assert.match(all, /shop\.rules\.bs: this and (old\/)?shop\.rules\.bs would both be `shop\.rules`: give one of them another name/);
});

test('a file is one however it is reached', () => {
  const dir = work('one-of-two');
  put(dir, { 'a.rules.bs': 'import "b.rules.bs"\nfn a() -> int = b()\n', 'b.rules.bs': 'fn b() -> int = 1\n' });
  for (const files of [['./b.rules.bs', './a.rules.bs'], ['a.rules.bs', './b.rules.bs', 'b.rules.bs'], ['./a.rules.bs']]) {
    const { status, all } = said(dir, 'check', ...files);
    assert.equal(all, '');
    assert.equal(status, 0);
  }
});

test('a file may be called what is known of what arrived', () => {
  const dir = work('message-name');
  put(dir, {
    'message.rules.bs': 'fn a() -> int = 1\n',
    'late.flow.bs': 'import "message.rules.bs"\nflow b every 1h -> log "{a()} {message.correlation}"\n',
  });
  assert.match(said(dir, 'blood', 'late.flow.bs').all, /message\.rules\.a\(\)/);
});

test('a few texts with a name are the same few in every file that has it', () => {
  const dir = work('few-names');
  put(dir, {
    'base.model.bs':
      'type Role = "owner" | "vet"\ntable Person { name: text  role: Role = "vet" }\nquery staff(role: Role) -> [Person] { from Person  where role == $role }\n',
    'pay.rules.bs': 'import "base.model.bs"\nrules rate(role: Role) -> int {\n  when role == "owner" -> 3\n  when role == "vet" -> 1\n}\n',
    'staff.html.bs':
      'import "base.model.bs"\nimport "pay.rules.bs"\ncomponent Staff(all: [Person], only: Role?) { p { = rate("owner") } }\n',
    'auth.route.bs': 'import "base.model.bs"\napi "/v1" public { get "/staff" (role: Role) -> staff(role) }\n',
  });
  const files = ['base.model.bs', 'pay.rules.bs', 'staff.html.bs', 'auth.route.bs'];
  assert.deepEqual(said(dir, 'check', ...files), { status: 0, all: '' });
  put(dir, {
    'pay.rules.bs': 'import "base.model.bs"\nfn bad(role: Role) -> bool = role == "nurse"\n',
    'own.rules.bs': 'import "base.model.bs"\ntype Role = "a" | "b"\n',
  });
  assert.match(said(dir, 'check', 'pay.rules.bs').all, /"nurse" is none of "owner" \| "vet"/);
  assert.match(said(dir, 'check', 'own.rules.bs').all, /there is already a type `Role`, which is of base\.model/);
});

test('a column may have a name that is a word in another language, and is given by it alone', () => {
  const dir = work('one-name');
  const names = ['order', 'having', 'join', 'select', 'insert', 'remove', 'filter', 'list', 'set', 'section', 'label', 'input'];
  const kept = names.filter((n) => {
    put(dir, { 'a.model.bs': `table A { ${n}: int }\n` });
    return said(dir, 'check', 'a.model.bs').status === 0;
  });
  assert.ok(kept.includes('order') && kept.length > 6, kept.join());
  for (const n of kept) {
    put(dir, {
      'a.model.bs': `table A { ${n}: int }\nchange put(${n}: int) { add A { ${n} } }\nchange move(id: int, ${n}: int) { update A { ${n} } where id == $id }\n`,
    });
    const { status, all } = said(dir, 'check', 'a.model.bs');
    assert.equal(status, 0, `${n}\n${all}`);
  }
});

test('a name in a query is a column, and with a `$` what was passed in', () => {
  const dir = work('passed');
  for (const f of ['package.blood', 'package.lock']) cpSync(join(ROOT, 'starter', f), join(dir, f));
  put(dir, {
    'bills.model.bs': `type Kind = "saw" | "lathe"
table Bill { year: int  who: Person  paid: date?  cents: int  kind: Kind = "saw" }
table Person { name: text  left: int = 10  came: bool = false  bills: [Bill] }
type Owing { id: int  year: int  mine: int }
type Year { year: int  n: int  cents: int }
query late(year: int, kind: Kind?) -> [Owing] {
  from Bill
  let mine = count(who.bills where year == $year)
  where year <= $year && paid == none
  where kind == $kind if $kind
  sort year desc
}
query before(year: int) -> int { from Bill  where year < $year  sum(cents) }
query small(year: int, cents: int) -> int { from Bill  where year < $year && cents > 6 && cents < $cents  count() }
query years(year: int, cents: int) -> [Year] { from Bill  where year > $year  group year  let n = count(where cents > $cents)  let cents = sum(cents)  sort year }
query person(name: text) -> Person? { from Person  where name == $name }
change join(name: text) -> int { add Person { name = "{$name}!" } }
change bill(who: int, year: int, cents: int, kind: Kind) -> int { add Bill { year  who = $who  cents = $cents + 0  kind } }
change came(id: int, left: int?) -> bool { if $left { update Person { left = left - $left  came = $left > 2 } where id == $id && left >= $left else rollback } }
`,
    // Of a row that has only which one it is, that is read as it is of the whole. What is always there needs no `??`, and may have one.
    'which.rules.bs': 'type Line { order_id: int  note: text }\nfn which(l: Line) -> text = "{l.order.id} {l.note ?? "-"}"\n',
    'main.blood': `namespace app

pub fn main() -> u8 {
    provide { std.sys.Host } {
        try {
            provide { sql.sqlite.Open("bills.db", sql.sqlite.OpenOptions { trusted: true }) } { shown()? }
            0
        } catch { _ => 1 }
    }
}

fn shown() needs { sql.Db, std.sys.Stdio } fails { sql.Error, bs.data.Unfit } {
    bills.model.prepare()?
    let ann = bills.model.join("Ann")?
    for (year, cents, kind) in [(2020i64, 5i64, "saw"), (2024, 7, "lathe"), (2024, 1, "saw"), (2026, 9, "saw")] { let _ = bills.model.bill(ann, year, cents, kind)? }
    std.sys.Stdio.eprintln(std.json.encode(bills.model.late(2024, .None)?))
    std.sys.Stdio.eprintln(std.json.encode(bills.model.late(2024, .Some("lathe"))?))
    std.sys.Stdio.eprintln("\${bills.model.before(2024)?}")
    std.sys.Stdio.eprintln(which.rules.which(which.rules.Line { order_id: 41, note: "x" }))
    std.sys.Stdio.eprintln("small \${bills.model.small(2024, 100)?}")
    std.sys.Stdio.eprintln(std.json.encode(bills.model.years(2020, 6)?))
    std.sys.Stdio.eprintln("\${bills.model.came(ann, .Some(3))?} \${bills.model.came(ann, .Some(8))?}")
    if bills.model.person("Ann!")? is .Some(p) { std.sys.Stdio.eprintln("\${p.left} \${p.came}") }
}
`,
  });
  const ran = said(dir, 'run');
  assert.equal(ran.status, 0, ran.all);
  for (const x of [
    '[{"id":2,"year":2024,"mine":2},{"id":3,"year":2024,"mine":2},{"id":1,"year":2020,"mine":2}]',
    '[{"id":2,"year":2024,"mine":2}]',
    '\n5\n',
    // Marked once, a bare name is the column, though something is passed in by it: none is of more than 6.
    'small 0',
    '\n41 x\n',
    '[{"year":2024,"n":1,"cents":8},{"year":2026,"n":1,"cents":9}]',
    '\ntrue false\n7 true',
  ])
    assert.ok(ran.all.includes(x), `${x}\n${ran.all}`);
});
