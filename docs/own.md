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
  view $Name { card $title { item_list divided { $body } } }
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

What the words mean is in one file beside it, **`form.lang.bs`**. First the words, then what each is written as in the languages
above (shortened here):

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
  view ${Name}Form(action: text) {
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

There is nothing to register and nothing to build first: a file named `X.form.bs` is read with the nearest `form.lang.bs`, in its
folder or one above, up to the app's own.

## The words

A line is `GROUP WORD = what follows`, and the comment over it is its description. A slot is `name:KIND`, where a kind
is `name`, `path` for one with dots in it, `author.following`, `text` for one in quotes, `int`, `number`, `bool`, `date` or `time`, one of a few texts, `wood:"oak" | "pine"`, `expr` for any value at all, `type`, `params`, `attrs`, `cells`, a word that is there or not, `[loud:flag]`, or a block `{group}`, which `name:->{group}` lets be written along arrows too, `-> one -> two`; `[…]` is optional, and those a line ends in stand in any order; anything else is written as it stands. The word
`_` is any word, and a line with no word is a statement that is only a value. A mark in quotes stands where a word does, so
`row "|" = cells:cells answer:expr` is a row, `| < 100 | "IN", "NP" | 5`, each of its cells a test of a name that is empty. `import`, `type`, `use` and `fn` are in every
language already. Between the fields of a `type` or a `table`, and the `key = value` pairs of a row, a comma may stand or not.

## What a slot is held to

A value in a slot with a type is held to it in the file where it is written, before anything is made of it, so whoever uses
your language is told in its own words. It stands by itself: `age:int` takes `611`, or `old(6) + 11` with a `fn old` in the file or imported. A name that
only your templates give, as the `it` of a page, is for an `expr`. `unique guest.coffin: "a coffin sleeps one"` says that no two of a word in a file have
the same there, and why.

What somebody would write from habit can be answered with what is written here, in a line of its own:

```
instead input, textbox: "a field is its name and its type: `email: text \"Your email\"`"
```

`and`, `null`, `string`, `for` and the like are answered so in every language. A word that stands once in a file says what to do when a second
seems wanted: `once auth: "one table of people signs everybody in"`. Among the `attrs` of a line, `bare: "checked required"` are those that
stand by themselves, with no `=true`.

## What they are written as

`write WORD as page`, `model`, `rules`, `flow`, `resource`, `config` or `ui`, in the order they need each other, or
`write WORD as blood`, which is for what none of them says. Inside:

| | |
|---|---|
| `$name`, `${name}_all` | what the slot holds; `$Name` for a name with a capital |
| `get${at}` | a text as part of a name: `/jobs/{id}` gives `get_jobs_by_id` |
| `"Dear $name"` | the same in a text, where a value becomes a hole |
| `$body` | every statement of a block, each as its own word is written |
| `$each field in body with ", " { … }` | the statements of one word, with what goes between |
| `$form.name` | a slot of the word outside, inside a `$each` |
| `$if label { … } $else { … }` | whether an optional slot is there |
| `$if of == int { … } $else $if … ` | what a slot holds |
| `$word` | the word itself, where the word is `_` |

What is written is then checked like any page or model. A mistake in what the file says is placed in the file. One in what the
language says is placed in the language when it can be seen there, and otherwise in the file with the line of the language that
wrote it: `contact.form.bs:1:1: there is no element h22; did you mean h2? (page written by form.lang.bs:33)`.

## Written as Blood

The template is Blood, laid out as you like:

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
