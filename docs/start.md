# Start here

From nothing to an app with a database, forms and people who sign in.

## Getting `bs`

You need Blood 0.0.23, Clang 19 or newer with its `wasm-ld`, and Node to build it with. On Ubuntu or Debian:

```sh
apt-get install clang-20 lld-20
curl -fsSLO https://github.com/anomalyco/blood/raw/v0.0.23/tools/install/install.sh
sh install.sh --version 0.0.23

git clone https://github.com/rbaljinder/BloodScript
cd BloodScript
node bs.mjs language > /dev/null              # builds .build/bs
ln -s "$PWD/.build/bs" ~/.local/bin/bs        # or any folder on PATH
```

Keep that folder: `bs` finds there what it puts into an app.

## An app that runs

```sh
bs new notes
cd notes
bs run
```

Open `http://localhost:8080`: there is a page of notes, a form to add one, and the same as JSON at `/api/notes`. What `bs new` wrote is small enough to read
through:

| file | what it is |
|---|---|
| `notes.model.bs` | [the model](model.md): the tables, what is asked of them, and what changes them |
| `site.html.bs` | [the pages](html.md): HTML |
| `front.route.bs` | [the routes](route.md): which address does what |
| `background.flow.bs` | [a flow](flow.md): what happens once a request is answered |
| `app.config.bs` | [the config](config.md): the port, and where the database is |
| `main.blood` | starts it all. It is Blood, and you will seldom open it |
| `package.blood`, `package.lock` | the app's name, and the packages of Blood it uses |
| `site.style.bs` | [the style](style.md): CSS, with names of your own |

**A file is known by its name.** `notes.model.bs` is `notes`, in the language `model`. Another file has what is in it by `import "notes.model.bs"`, and Blood calls it `notes.model`.

## The commands

| | |
|---|---|
| `bs check` | says what is wrong, in every file and between them. Seconds |
| `bs run` | builds the app and starts it |
| `bs build -o notes` | builds the program: one file, to be copied to where it runs |
| `bs test` | runs the app's [tests](#a-test) |
| `bs language route` | prints every word a language has, here those of routes |

`bs check` is the one to keep running. The database is brought up to the model each time the app starts, so a new column needs nothing but its line in the table.

**When you rename a model or the first route file**, `main.blood` has their names twice: `notes.model.prepare()?` makes the tables, and `front.route.run(…)?` serves
the app. An app with two models prepares each.

## People who sign in

This is the same app, where each person has notes of their own. It has what most apps need: signing in, a form for something new, a form to change something, and a search.
All of it is here, and it runs.

**The model** gets a table of people. What is kept of a password is a `secret`:

```
// notes.model.bs
table Person {
  email: text unique
  name: text
  secret: secret
}
table Note {
  by: Person
  body: text
  done: bool = false
}

query person(id: int) -> Person? { from Person  where id == $id }
query by_email(email: text) -> Person? { from Person  where email == lower($email) }
query people() -> int { from Person  count() }
change add_person(email: text, name: text, secret: secret) -> int { add Person { email = lower($email)  name  secret } }

// In a query a name is a column, and `$who` is what was passed in.
query notes(who: int, like: text?) -> [Note] {
  from Note
  where by.id == $who
  where contains(lower(body), lower($like)) if $like
  sort done
  sort id desc
}
query note(id: int, who: int) -> Note? { from Note  where id == $id && by.id == $who }
change write(who: int, body: text) -> int { add Note { by = $who  body } }
change rewrite(id: int, body: text) { update Note { body } where id == $id }
change finish(id: int, who: int) -> bool { update Note { done = true } where id == $id && by.id == $who }
```

**The pages.** `values` is what somebody typed and `errors` what is wrong with it. `values.body ?? note?.body` is how one form changes something: what was typed, or
else what is kept.

```
// site.html.bs
import "notes.model.bs"

// What is wrong with a field, under it.
component Wrong(say: text?) { if say { p class="wrong" { = say } } }

component SignIn(values: fields, errors: fields) {
  form method="post" action="/sign-in" {
    label { "E-mail" input name="email" type="email" value=values.email }
    label { "Password" input name="password" type="password" }
    Wrong say=errors.password
    button { "Sign in" }
  }
}

component Notes(me: Person, notes: [Note], like: text?) {
  p { "{me.name}'s notes" }
  form { input name="like" value=like aria-label="Look for" button { "Look" } }
  ul {
    each note in notes by note.id {
      li class=(note.done ? "done" : "open") {
        a href="/notes/{note.id}" { = note.body }
        if !note.done { form method="post" action="/notes/{note.id}/done" { button { "Done" } } }
      }
    }
  }
  a href="/new" { "Write one" }
  form method="post" action="/sign-out" { button { "Sign out" } }
}

// For a new note and for one that is there. What was typed goes before what is kept.
component Write(to: text, note: Note?, values: fields, errors: fields) {
  form method="post" action=to {
    label { "What is it?" textarea name="body" { = (values.body ?? note?.body ?? "") } }
    Wrong say=errors.body
    button { "Keep it" }
  }
}
```

**The style** has CSS's own words, and names of yours. It says a word more, on what is wrong:

```
// site.style.bs
theme { ink = #1c1c1c  faint = #767676  link = #8a1c1c }

body { font: 16px/1.5 system-ui, sans-serif  color: ink  max-width: 44rem  margin: 2rem auto  padding: 0 1rem }
a { color: link }
li {
  &.open { list-style: circle }
  &.done { color: faint  text-decoration: line-through }
  form { display: inline  margin-left: 0.6rem }
}
.wrong { color: link  margin: 0 }
```

**The routes.** Once there is an `auth`, every line says who it is for: `auth`, for whoever is signed in, or `public`. In all of them `me` is the person:

```
// front.route.bs
import "notes.model.bs"
import "site.html.bs"
import "background.flow.bs"

style "site.style.bs"

auth me = person { login "/sign-in"  logout "/sign-out"  home "/" }

form "/sign-in" "Sign in" (email: text, password: text) public redirect "/" if me != none -> SignIn {
  limit 10 per 15m by lower(email) on password
  let found = by_email(email)
  check password: matches(password, found?.secret) else "That is not the address and password of anybody here."
  require found
  login found.id
  redirect "/"
}

page "/" "Notes" (like: text?) auth -> Notes me=me notes=notes(me.id, like) like=like

form "/new" "A new note" (body: text) auth -> Write to="/new" {
  check body: len(trim(body)) > 0 else "A note says something."
  to topic "written" with do write(me.id, body)
  redirect "/"
}

form "/notes/{id: int}" "A note" (body: text) auth
  require note = note(id, me.id)
  -> Write to="/notes/{id}" note=note {
  check body: len(trim(body)) > 0 else "A note says something."
  do rewrite(id, body)
  redirect "/"
}

post "/notes/{id: int}/done" auth {
  require do finish(id, me.id)
  redirect "/"
}
```

**The flow** is as it was:

```
// background.flow.bs
flow on_written from topic "written" as id: int
  -> log "note {id} was written"
```

## The first person

Somebody has to be able to sign in before anybody can be added. The config says who:

```
// app.config.bs
config {
  port: int = 8080
  database: text = "app.db"

  // Who can sign in at first. The password is told where the app runs: FIRST_PASSWORD=… bs run
  first_email: text = "ada@example.com"
  first_password: secret?
}
```

And `main.blood` adds them, if there is nobody yet. Put this function in it, and call it once the tables are there:

```blood
/// Whoever can sign in at first, where nobody can yet.
fn first(config: app.config.Config) needs { sql.Db, std.sys.Random } fails { sql.Error, bs.route.Failed } {
    if notes.model.people()? > 0 { return }
    let .Some(password) = config.first_password else { return }
    let _ = notes.model.add_person(config.first_email, "Ada", bs.web.hash(password)?)?
}
```

```blood
notes.model.prepare()?
first(config)?                                   // this line is new
front.route.run(config.port.to_u16(), cores)?
```

```sh
FIRST_PASSWORD='something long' bs run
```

Delete the `app.db` of before first, or say what is to become of the notes in it: they are nobody's, and the start stops and tells you so. How a table changes
once there is something in it is [in the model's page](model.md#when-a-model-changes).

**Where anybody may join** no such person is needed. A form makes them, and signs them in:

```
form "/join" "Join" (name: text, email: text, password: text) public -> Join {
  check name: len(trim(name)) > 0 else "What are you called?"
  check email: !by_email(email) else "Somebody here has that address."
  check password: len(password) > 7 else "At least eight characters."
  let id = do add_person(email, trim(name), hash(password))
  login id
  redirect "/"
}
```

## A test

Tests are Blood, in a file whose name ends in `_tests.blood`. A set of [rules](rules.md) needs nothing around it, so it is a line:

```
// price.rules.bs
rules delivery(km: int, sunday: bool) -> int {
  when sunday -> 900 because "Sundays are nine euros."
  when km > 10 -> 600
  else -> 400
}
```

```blood
// price_tests.blood
namespace app

test "a Sunday costs the same wherever it goes" {
    assert price.rules.delivery(2, true) == 900
    assert price.rules.delivery_explain(20, true).reason == "Sundays are nine euros."
}
```

`bs test` runs them all. One that asks the database opens an empty one for itself:
[`examples/store/background_tests.blood`](../examples/store/background_tests.blood) has several.

## Where to go on

- [Routes](route.md) is the page you will look into most, then [pages](html.md) and [models](model.md).
- [Values](values.md) has all the functions, and what days and times do.
- [Rules](rules.md) once a decision has more than two cases, [flows](flow.md) once something has to happen later, and [resources](resource.md) once it asks somebody else.
- [The cheat sheet](../CHEATSHEET.md) has it all on a page.
