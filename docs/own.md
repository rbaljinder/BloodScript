# A language of your own, `.lang.bs`

When an app keeps saying the same kind of thing, give it words, and in what order they go. The hotel's in [`examples/words`](../examples/words)
read as Igor would say them, and are a list on its screen. This is all of the language, its words and what they stand for:

```
// door.lang.bs
language door
start top

top door = name:name title:expr body:{line}
line guest = who:text "is" age:int "and" "sleeps" "in" coffin:text
unique guest.coffin: "a coffin sleeps one"

write door as ui {
  component $Name { card $title { item_list divided { $body } } }
}
write guest as ui { item $who note="$age years old" meta=$coffin }
```

And this is a file written in it:

```
// tonight.door.bs
door tonight "Waiting to be invited in" {
  guest "Count Nigel" is 611 and sleeps in "No. 9"
  guest "Lady Morwenna" is 407 and sleeps in "No. 4"
  guest "Vlad from Accounts" is 34 and sleeps in "No. 21"
}
```

Write `are` where it says `is`, and you are told: ``expected `is` here, and there is `are`: it goes `guest "…" is age and sleeps in "…"` ``. Write `"very old"` for the
age, and it is ``expected int for `age`, and this is text``. A second guest in No. 9 is told `line 2 has this coffin already: a coffin sleeps one`, as
the language says so:

```
unique guest.coffin: "a coffin sleeps one"
```

[`examples/desk`](../examples/desk) has a language for forms, and this is `contact.form.bs` in it:

```
form contact "Write to us" {
  note "We reply within a day."
  field name: text "Your name"
  field order: int "Order number"
  field message: text "What happened?"
  field phone: text? "Phone, if you would rather talk"
}
```

That is a table, a query, a change, the page that asks and the page that shows, all typed. The app's routes import it as they
would a model: `contact_save(it.name, it.order, it.message, it.phone)` with a field misspelled does not compile.

## The file that says what the words mean

**`form.lang.bs`** stands beside it (shortened here). First the words, then what each is written as, in the languages there are:

```
language form
start top

// What is asked, under a title.
top form = name:name title:expr body:{part}

// One question.
part field = name:name ":" of:type label:expr

write form as model {
  table $Name { $each field in body { $name: $of } }
  query ${name}_all() -> [$Name] { from $Name  sort id desc  limit 200 }
}

write form as page {
  component ${Name}Form(action: text) {
    form method="post" action=action { h2 { = $title } $body button { "Send" } }
  }
}

write field as page {
  label {
    $label
    $if of == int { input type="number" name="$name" required }
    $else { input name="$name" required }
  }
}
```

There is nothing to register and nothing to build first. A file named `X.form.bs` is read with the nearest `form.lang.bs`: the one in its folder, or in a folder above it,
up to the app's own.

## The words

A line says one word: the group it is in, the word itself, and what follows it.

```
part field = name:name ":" of:type label:expr
```

So in the group `part` there is a word `field`, followed by a name, a colon, a type and a label. `start top` says which group a file begins with. A comment over a line is its
description, and is told to whoever asks for the words.

**What follows is made of these:**

| | in the file |
|---|---|
| `name:name` | a name, `email`. `path` is one with dots in it, `author.following` |
| `title:text`, `age:int`, `price:number`, `open:bool`, `on:date`, `at:time` | a value of that type: `"Soup"`, `611`, or `old(6) + 11` with a `fn old` of the file |
| `wood:"oak" \| "pine"` | one of these, **in its quotes**: `"oak"`. They are written out here, as a slot does not take the name of a type |
| `label:expr` | any value at all, of any type |
| `sheet:file` | a text that names a file. One that ends in `.bs` is imported by it |
| `of:type` | a type, `text?` or `[int]` |
| `body:{part}` | a block `{ … }` with words of the group `part` in it |
| `held:*{need}` | the same with no braces: words of `need`, for as long as there are any |
| `steps:->{step}` | a block, or the same along arrows, `-> one -> two` |
| `"is"`, `":"` | just that |
| `[note:text]` | this may be left out. At the end of a line, several such may stand in any order |
| `[loud:flag]` | a word that is there or not, `loud` |
| `given:params` | what a function takes, `(id: int, name: text)` |
| `more:attrs` | what an element has, `class="x" id=3` |
| `cells:cells` | the cells of a row, `\| < 100 \| "IN" \| 5` |
| `by:marks` | several names or `name = value`, with commas between |
| `look:written` | a block in some other language, `{ … }`, as it stands. Whoever reads the tree gets where it is, and reads it |

**In place of the word itself** there may be:

- **`_`, for any word**: `day _ = [note:text]` makes a line of `Monday` and one of `Tuesday "closed"`. The words a group does have go first.
- **a mark in quotes**: `row "|" = cells:cells answer:expr` is a line that begins with a `|`.
- **nothing**: `line = says:text` is a line that is only a value.

`import`, `type`, `use` and `fn` are in every language already. A comma between the fields of a `type` or the values of a row may stand or not.

## What a file is held to

**Each value is held to its type** in the file where it stands, before anything is made of it. So whoever uses your language is told in its own words. More can be said beside the words:

```
unique guest.coffin: "a coffin sleeps one"
instead input, textbox: "a field is its name and its type: `email: text \"Your email\"`"
```

- **`unique WORD.SLOT: "why"`** refuses the second of two that are the same.
- **`instead WORD, WORD: "say"`** answers what people would write from habit. `and`, `null`, `string`, `for` and the like are answered so in every language.
- **`once WORD: "say"`** says what to do when a word that may stand once in a file is there twice, `once auth: "one table of people signs everybody in"`.
- **`bare: "checked required"`** names the `attrs` that need no `=true`.

**Nothing else can be held to a rule yet.** That a price is more than 0, or that a list has something in it, cannot be said here. A language [with Blood of its own](#one-that-works-things-out) can.

An `expr` is typed only where your templates put it. So it may have a name in it that only they give, as the `b` of an `each b in bikes`.

## What they are written as

`write WORD as LANGUAGE { … }` is a template. `LANGUAGE` is `page`, `model`, `rules`, `flow`, `resource`, `config` or `ui`, or [`blood`](#written-as-blood) for what none of them says. One word
may be written as several, and they go in the order they need each other: a page that uses the table comes after the model. In a template:

| | |
|---|---|
| `$name`, `${name}_all` | what the slot holds, and that as part of a longer name |
| `$Name` | the same with a capital |
| `"Dear $name"` | the same in a text. A value becomes a hole, `{…}` |
| `$body` | every line of a block, each written as its own word is |
| `$each field in body { … }` | something for each line of one word. `$each _ in body` is for each line |
| `$each field in body with ", " { … }` | the same, with that between them |
| `$form.name` | inside a `$each`, a slot of the word outside |
| `$if label { … } $else { … }` | whether what may be left out is there |
| `$if of == int { … } $else $if … ` | what a slot holds |
| `$word` | the word itself, where that may be any, `_` |
| `get${at}` | a text as part of a name: `/jobs/{id}` gives `get_jobs_by_id` |

A slot that no template writes is a mistake, so that nobody is asked for what goes nowhere. What is written is checked like any page or model. A mistake is placed in the file where it can be, and otherwise there with the line of the language that wrote it:
`contact.form.bs:1:1: there is no element h22; did you mean h2? (page written by form.lang.bs:33)`.

## Several files in one language

**A template does not `import`.** What it needs of another file, the file written in your language imports, `import "looks.page.bs"` on its first line.

**A type that several of them share** goes in a file of its own as well. If the template wrote it, each file would have one of its own, and a page that imports two of them would be told that they are not
the same.

This language writes values and no pages. So one page can draw whichever menu it is given:

```
// menu.lang.bs
language menu
start top

top menu = name:name title:text "on" days:{day} dishes:{dish}
day _ =
dish dish = what:text "costs" cents:int [vegan:flag]
unique dish.what: "a dish is on a menu once"

write menu as page {
  fn $name() -> Menu = Menu {
    title = $title
    days = [$each _ in days with ", " { "$word" }]
    dishes = [$each dish in dishes with ", " { Dish { what = $what  cents = $cents  vegan = $vegan } }]
  }
}
```

```
// menus.page.bs
type Menu { title: text  days: [text]  dishes: [Dish] }
type Dish { what: text  cents: int  vegan: bool }

component Card(menu: Menu) {
  h1 { = menu.title }
  ul { each d in menu.dishes { li { "{d.what}, {fixed(d.cents / 100, 2)}" if d.vegan { " (vegan)" } } } }
}
```

```
// week.menu.bs
import "menus.page.bs"

menu week "The week" on { Monday Tuesday } {
  dish "Onion soup" costs 650 vegan
  dish "Sea bass" costs 2400
}
```

```
// today.page.bs
import "menus.page.bs"
import "week.menu.bs"

component Today { Card menu=week() }
```

## Written as Blood

`write WORD as blood` is for what none of the languages says. The template is then Blood, laid out as you like:

```
top price = name:name of:type "=" is:expr body:{step}
step over = limit:expr adds:expr

write price as blood {
  pub fn $name(it: $of) -> i64 {
    let sum: i64 = $is
    $body
    sum
  }
}
write over as blood { if sum > $limit { sum += $adds } }
```

`price total Basket = it.sum + tax(it.sum) { over 100 twice(len(it.name)) }` in `shop.price.bs` is then `shop.price.total` for any Blood in the app. A type is
written as Blood's, and a value as Blood that means what it does elsewhere: `len` counts characters, `/` gives a number. A function or
a type that is not there is said with its column. The rest Blood types itself, once the app is built or checked, and what it says is
said of the line in your file. Blood's own holes have two `$`: `"$$sum of $name"`. A `.bs` file that imports this one has its types
and `fn`s; it reaches what the template wrote by `use total(it: Basket) -> int from "shop.price.total"`.

## Looking at it

```sh
bs expand contact.form.bs                    # what it is written as, to read
bs check form.lang.bs                        # what is wrong with the language itself
bs tree form.lang.bs contact.form.bs         # the tree, as JSON, for tools
```

## One for several apps

A package that has a `.lang.bs` beside its `package.blood` gives that language to every app that depends on it. With `notice.lang.bs` in a
package `notices`, an app says what it would for any other package, and has files called `X.notice.bs`:

```
Package {
    name: "app"
    entry: "app.main"
    deps: [Dep { name: "notices", source: .Git { url: "https://github.com/you/notices", tag: "v0.1.0" }, caps: [] }]
}
```

`blood pkg lock` then writes down which copy that is, and `blood pkg fetch` gets the same one on another machine. A package in the app's own
workspace is named as Blood has it too: `Dep { name: "notices" }`, or `source: .Path { path: "../notices" }`. What a word is written as in
Blood may call the package's own, so a language can bring what it needs:

```
write notice as blood {
  pub fn $name($params) -> str { notices.cut($says, $long) }
}
```

A `notice.lang.bs` of the app's own goes first, then those of its packages, then the languages that come with `bs`. When two packages each have one,
`bs` names both, and a copy beside `package.blood` settles it. A mistake in one is placed in the package, `notices/notice.lang.bs:9:57`, and
`bs language notice` prints it. [`test/apps/shared`](../test/apps/shared) is an app and such a package.

## One that works things out

A template repeats and chooses. A language that has to calculate, or hold one word to another, has Blood of its own: a package that
gives the engine a `bs.Dsl`, which is its name, its words and a function from a typed source to Blood. It may add types, and say what
else a file of its becomes, as a page becomes React by `bs page`. That is how `rules`, `page`, `model` and `flow` are made, in
[`languages/rules`](../languages/rules/rules.blood), under a hundred and fifty lines, [`languages/html`](../languages/html/page.blood),
[`languages/orm`](../languages/orm/model.blood) and [`languages/integration`](../languages/integration/flow.blood), over nothing but what is `pub` in [`engine`](../engine/dsl.blood). Such a
language is compiled into `bs` beforehand, so it takes a `main` that names it:

```
pub fn main() -> u8 {
    let all = bs.languages()
    all.push(scale.language())
    provide { std.sys.Host } { bs.command(all) }
}
```

That `bs` then has `.scale.bs` files wherever it has `.page.bs`: checked, built, imported by the others, and written by a `.lang.bs`.
[`test/dsl.test.mjs`](../test/dsl.test.mjs) does all of this from outside. The engine is as young as the rest and its names will change.
