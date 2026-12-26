# Design

BloodScript is an engine for small typed languages that become Blood, and a set of them for building apps. Three things hold
everywhere:

1. **It compiles.** A page, a rule, a model, a flow and a route become Blood, and Blood becomes a native program or WebAssembly. Nothing
   walks a tree at run time.
2. **It is Blood's neighbour.** Each calls Blood functions and takes Blood structs, and what it compiles to is plain Blood that
   Blood code calls.
3. **It is typed, and says where.** A mistake is found before anything runs, at its place in the file that was written.

## The layers

```
 shop.model.bs   carrier.rules.bs   site.page.bs   orders.route.bs        main.blood
       │                │                │               │                     │
       └────────────────┴───────┬────────┴───────────────┘                     │
        engine/                 │                                              │
              words → parser, placed errors, tree               lang.blood     │
              shared types, functions, expressions, imports     code.blood     │
                                │                                              │
                     a `bs.Dsl` for each language ◄── languages/: html, orm,   │
                                │                      rules, integration,     │
                                │                      resource,               │
                                │                      bloodwork              │
                                │                     and anyone's             │
              values and types as Blood                         value.blood    │
              each line kept on its line                        fold.blood     │
                                │                                              │
                            Blood source ◄─────────────────────────────────────┘
                                │              runtime/: text, time, page, data, route, http, web, kafka, sqs
                           blood build
```

**The engine names no language.** A language is a `bs.Dsl` (`engine/dsl.blood`): the word before `.bs`, its words, and one function that
types a source and gives its Blood. What a type is, what `a.b ?? c` means and how one file imports another is in the engine once, for all
of them. `compiler/languages.blood` is the list `bs` is built with, and the only place that has it. What used to be a case in the engine for
one language is something any may say of itself:

- **what its Blood stands on.** A `Runtime` is a file, the others it needs, its C, and what an app's `package.blood` has to have for it.
  An app gets those whose namespace is called in what was written.
- **what it gives a file that imports it**: types, functions, and pieces, which take values by name, as a component does. A function says
  whether it reaches outside, and whether it changes what is there. A route asks for a piece whose role is `component` and never for a page.
- **types it adds.** The engine hands a value of one on to what takes the same and does nothing else with it. A page's `action` is one
  that Blood never sees, so it stands by itself and is left out of what a server is given. A model's `secret` is one that stays in the
  app: a route asks whether what it sends has such a one in it, and never whether it is a password. Two languages that add the same type,
  as a model and a route do, hand its values to each other, and neither needs the other for it.
- **what else its files become.** `bs page FILE DIR` writes a page as React because the page language says it can, and the command line
  has that word from it.
- **what it takes for itself**: names no source may use, and functions it writes in every file, which is why a model and a route are not
  written by one language.

**A language is a package's worth.** One package can add nothing to another's types and see nothing that is `priv` in it, so what a language
needs of the engine the engine has to offer, and that is marked `pub`. (Blood 0.0.23 lets the rest through too; none of ours uses it.)
`rules` is a package over the engine alone, and has what a stranger's would. `html`, the page language, is one over the engine and what a
page draws into, and `orm`, the model language, `integration`, the flow language, and `resource`, for data wherever it is kept, are over the
engine alone. None of the five knows of another.
`bloodwork` is the framework, and the one that does: over `integration` in Blood, and over pages by what its words are written as.

**One language over another.** `integration` is two things: `flow`, and what any language of messages needs, which is reading where one comes
from, checking a step, writing it, and the worker that runs them. Routes are the first to use the second. They have the web's words
themselves, and ask `integration` for the rest, which never asks back: what a route has beyond a flow (the names in its path, the session,
the folders it serves) goes through it as texts it does not read. So a file of routes imports a file of flows and the two are one app, one worker and
one check of who takes from which queue. A flow that is handed a route says that it cannot run one. The engine itself may touch nothing: it reads no files and
has no capability.

**A framework is words over words.** Bloodwork is `route`: a page, a form, an API in a line each. Those lines are a template over pages and over `web`, an inner
language in Blood that knows what a request has, who is signed in, and what is held of an answer. There were two languages once, and both were
shown: one to write and one for what the first could not say. People who had never seen either took the second for the way to write an app, so
the short one has what it lacked and the name, and no file is in the other. It is still there to be read: `bs expand` prints a file as it is written out,
`bs language web` the words it is written in, and a `route.lang.bs` beside an app's files is used in place of ours.

**What changes something says `do`.** `if do pay(id) { … }`, `let id = do open(name)`. The compiler knew before which calls change what is there, and refused
one in a `get`; whoever read the line did not. One word for it, wherever the call stands, is held both ways: a change without it is refused,
and so is a `do` of something that only asks. A function in Blood that may reach outside is known only to its author, so either will do.

**What the rest needs is `require`d**, as in Kotlin and Scala. A `filter` for what does not hold and a lookup for what is not there were one thought, and the
same step does both: `require job = card(id)`, `require order.total > 0`. In a flow nothing more is done with the message; on the web it is not found; in a change nothing is changed.

**The word is the one people know.** Where a word of ours and a common one meant the same, the common one stands: `if … else`, `require`, `limit … per`, `redirect`, `reply`, `catch`, `sort … desc`, `count(list)`, `date`,
`component`. A `$` marks what is passed in where a name alone is a column, which is in what goes to the database, always and not only where the two would be confused, so what a line means does not hang on which columns a table has. An `add` once took them bare, having no row yet to mix them up with: nobody
guessed that it differed from an `update`, so it does not.
Of a list that is here each is `it`, as in Kotlin, and in an `each` it goes by its name there, though `it` is taken as well; one of several is `state in ["new", "paid"]`, as in SQL and Python; and an attribute has HTML's name for it.

**What may not be done is asked whether it was.** A change that answers `bool` says so for a reason, and a route that went on without looking told people that a seat was theirs when nothing was kept. As in Rust and Swift an answer
that matters is not dropped in silence: it is checked, required, or given a name. Our own samples had several places that did not look.

**What several have in common is taken from one of them.** An `api` in an `api` is what Ktor's nested `route` is, and a `base` others extend what tRPC and Tapir have. `...Card` in a type and `...Stamps` in a table are TypeScript's
spread, a query `from` another is what Drizzle and Rails build queries of, and a flow that takes something is a step of others. All of it is written out before anything is typed, by the languages'
own `unfold`, so there is one route, one table and one question to the database, a mistake is told where it was written, and nothing after that knows of it.

**What an app reaches by is Blood's to hand out.** Blood has services, and `provide`. A `use` says which of the app's own it needs, the
need goes with a file to whoever imports it, and all of them are on the app's `run`. So there is no container, no name to look up while it
runs and no app that starts with one missing: Blood refuses a `main` that does not provide it. A test provides another.

**What is not settled.** The names a value is written with (`p.value`, `p.give`, `Hold`) are what grew here,
and nobody else has tried them.

**A language may write its own source out.** `serve orders at "/orders"` is several routes, and which ones hangs on the types of what was imported, so no
template can say it. A `bs.Dsl` may have an `unfold`: a function that is given the file once its imports are known, and gives the same language back
with that line written out as routes. They are then checked and run as if someone had typed them, a mistake in one is told at the line it stands
for, and `bs expand` prints them. Nothing past that point knows that a resource was served, and `resource` does not know that it can be.

## A language of one's own

There are two, by what the language has to do.

**A template.** `form.lang.bs` is a language's words and, for each, what it is written as: in another language, or in Blood. A file in it is
parsed by the engine and written out as text, and that text goes to the page's or the model's own checker, or to Blood. So a new language
has types, errors and both writers without a line of compiler, and is as fast, as it is gone by the time Blood sees anything.

**A program.** A language that calculates, or holds one word to another, is a `bs.Dsl` with a function in Blood, compiled into `bs` (or
into a `blood` that reads `.bs`) before any source is read.

**Why both, when this said a template and not a program.** The first sketch had a writer in Blood that was handed the tree, and it was put
aside because it would have to be compiled and run in the middle of a compile: `gen/` could do that, and a `blood` that reads `.bs` could
not without running strange code inside the compiler. That holds, and is why an app's own language is still a template. It is only read; it
cannot loop for ever or touch a file, and gives the same answer every time. What was wrong was to stop there. Our own four languages were
programs, so ours could do what nobody else's could, and `as page` or `as model` was the furthest a language of one's own could reach.
Compiled in beforehand, by whoever builds the `bs`, a program is no stranger to the compiler than ours are; and a template that may write
Blood reaches whatever Blood does.

**What Blood types and what the engine does.** In a template for a page the names are the page's, and the engine checks every value. In one
for Blood they are Blood's: the engine knows the source's types and functions, and says what is wrong with those, and spells its values so
that they mean the same (`/` gives a number, `len` counts characters; `runtime/text` has a small trait for each). The rest is typed once, by
Blood, on lines that are the source's. Such a mistake has a line and no column.

**What a slot is held to.** A template's mistakes used to be found in what was written, by a page or a model that knows nothing of `guest`: an age that
was a text went wherever a text may go, and was no mistake at all. `age:int` is held in the file itself, before anything is written of it
(`held.blood`), and so are `wood:"oak" | "pine"` and `unique`. Each value stands by itself, with the file's own functions and those it imports, so
one mistake never follows from another and all of them are said at once. What only a template's surroundings can type, as `it.sum`, is an `expr`.

**Where a mistake is.** Every run of text written out keeps where it came from: copied from the file, byte for byte, or put there by
a line of the language. The checkers work on the text and know nothing of this; the place is looked up when there is something to
say. A value with an operator is written in parentheses, so a template cannot take half of it.

**More than one mistake.** The checkers stop at the first, and stay simple for it. So the engine blanks the smallest statement that was wrong,
its length and lines kept, and has the source read again, for as long as something else is. That is the same for every language, a stranger's too, and
costs nothing where nothing is wrong. The price is that a piece which is gone may be missed: a column by a query, an `if` by what it made sure of.
A false mistake sends somebody after nothing, and one that is said later costs a second look. So whatever may only follow is left out:
what names something the piece made, what stands round it, what is on its line. A test makes one mistake at a time in every
example and holds that one is all that is said. (`engine/mistakes.blood`)

**A language from a package.** Blood already says which packages an app has and which copy of each, so a language comes with one, at its root, and there is no
list of languages and no other thing to pin. Only packages the app names itself count: a language that came by way of another package would be one that nobody
chose. The app's own goes first, so that one can be changed without asking its author, and two of a name are an error and not a matter of
order. As it is a template, a language from a stranger is still only read. (`compiler/packages.blood`)

**What is not promised.** Names in a template and in a file are in one scope, on purpose: `component $Name(it: $of)` is how a file's
expression gets to say `it`. So a language should say which names it gives.

## Two ways into the compiler

**`gen/`** works with the `blood` that is installed. `bs` writes `gen/shop.model.blood` when it has changed, runs `blood`, and
puts the names of the `.bs` files back into what it says. Where several statements share a line, `fold.blood` parts them as Blood would
have read their line ends: with a comma among fields, arms and values, and a `;` between statements.

**Direct** is a `blood` that takes `.bs` as source. Blood's compiler asks for a file's text in one place and lists a package's
files in another; `direct/blood.patch` turns `.bs` into Blood at the first and lets the second see it, and the front end goes in
as a package, `pkg/bs`, unchanged, engine and languages together. Blood's own incremental build then covers `.bs` files: in a trial
an edit to a rule rebuilt in about a second. Both ways give Blood the same text, so there is one compiler to keep right.

Direct is better, and costs a fork: five minutes to build, and again for every Blood release, though the patch moved by one line from
0.0.19 to 0.0.23. The way out is for Blood to have such a door itself, a package named for an ending. That is for its authors to want, and we ask.

## The outbox is the only way to send

Camel moves messages between systems and leaves it to the author to make that safe. Here the safe way is the only one. One
table, `bs_message`, in the app's own database, holds what arrived, what waits, and what is to leave:

```
 a source ──► a row ──► a worker, in one transaction: ──► a row ──► a delivery
   (known by a key,       take the row, run the steps,     (out:…)    (at least once,
    so twice is once)     change data, add rows, done                  under the row's key)
```

- **Keys.** What arrives has one from its source: a file's name and content, a Kafka record's place, an SQS id. What a flow sends has
  its parent's and a number, `id.3`. A route run twice makes the same keys, and the table keeps one of each. Rows are swept a
  week after they are done, so that is how long a repeat is known.
- **A worker has a message for a minute.** If it dies the message is due again. If it is only slow, another takes over, and the
  first cannot finish: marking done asks that the count of tries is still its own.
- **Three workers in a process**: taking in, handling, delivering. A broker that does not answer holds up neither of the others.
- **A form that is not right is answered by a function of its own.** `values` and `errors` are types made from the type that is asked, so
  a misspelt field is an error, and each goes to a component whose type has the same names. Whatever cannot be read is told first,
  all at once, since a check needs values to look at.
- **A password is worked out with nothing held.** Argon2id takes tens of milliseconds by design, and SQLite lets one change at a time, so a sign-in
  that did it inside its transaction stopped every other change meanwhile. The handler stops where it needs one, what it did is undone, and it runs
  again with what that came to, as it does when somebody else has to be asked. The answer is of that password and that secret, so should the
  secret change between the two runs it is worked out anew; and the try is counted in the run that answers, before the answer is told.
- **What goes from file to file is looked at last.** Types hold what is imported. An address, a form's field and a queue's name are texts, and one
  that is misspelled is found by whoever clicks. So a language may say what is wrong with an app's files together (`Dsl.whole`), asked once each is right by
  itself. It says only what it can be sure of: an address with a hole in it matches any that has something there, and where a name is worked out nothing is said.
- **Who may is part of the line.** The usual hole is the route somebody forgot, so a file with an `auth` has none that
  says nothing. `me` is a row of the app's own, by a query of its own, looked up for each request, so who was let go or lost a right
  loses it at once. Under `public` it is a value that may be missing, and the types hold a route to that. A name by itself after `allow` is a role, looked for among the people and nowhere else: were it
  looked for among what was asked, `staff=true` in an address would open what is for the staff. `public`, `auth` and `allow` are the words
  other frameworks have. An `allow` is one of what a line needs, beside its `require`s, so it may be about what was just found, and an `api` in
  another adds to what is asked there: what is said further in never takes a guard away but by saying `public`.
- **A secret is a type, and not a rule to remember.** What is kept of a password can be kept and held to a password. No other word takes one,
  so there is no list of places to look through when one is added: what sends asks whether there is a secret anywhere inside.
- **Guesses are counted in the database,** before the password is looked at and in one statement, so asking many times at once, or each time
  another process, is no way round. An address nobody has is counted like any other, so a limit does not say who is known.
- **Kafka without a consumer group.** Where a route has read to is a row, moved in the transaction that keeps what was read. That is
  more exact than a group's offsets. The price is that every process reads every partition, and the table
  drops what a neighbour had first.
- **librdkafka and not a client of our own.** The first was ours, in Blood, and an app was one file with nothing to install. But it had
  no TLS, passwords or compression, and had already lost a record after a transaction rolled back. `runtime/kafka/kafka.c` keeps
  every pointer on its side: Blood hands over numbers and bytes and gets the same back. A reader reads ahead by itself, and is
  sent back whenever the row says it stands somewhere else, as after a transaction of ours that failed.
- **Topics** are written once for each route that reads them, at the time of sending, so each reader fails and retries alone.

This costs a few writes for each message. It is for the messages of a business, not a firehose.


## Data that is somewhere

A resource is functions with types, as a model's queries are, and that is all it gives whoever imports it. That is why it needs no part of the
engine, why `from person(id)` may be any function there is, and why it knows nothing of models: the engine has functions, and a query is one. Beside
them it gives one piece that says which function reads, adds, changes or drops. A flow has no use for it; what serves a resource reads nothing else.

**One is asked for before anything is done with it.** Served, the call that finds one is also what says whose it is, and every route about one goes
through it. The hole in that would be a call that looks as if it were about one and is not, `payment(order: int)` beside `order(id: int, who: int)`:
served as it stands it would tell anybody of any payment. So what is given on the line has to reach every call, by itself or through the one, or
the build stops.

**Another database is not a model.** A table here is brought to what its model says, and one that belongs to somebody else must never be. So it is
asked in its own SQL, in a transaction that only reads, and what comes is held to a type by the names of its columns.

## Asking somebody else

An API answers, so the outbox is no help: the next step wants what they said. To ask in the middle of a transaction has everybody wait who
wants to write, seconds at a time on SQLite, and ends in a charge that nothing here remembers if a later step fails. So asking is taken out of
the transaction, and what is done with a message is done over from its start:

```
 begin ── steps ── what did the bank say? ── nothing yet ── undo all
                                                              │
                                  ask the bank ◄──────────────┘
                                       │
                          keep it in `bs_far` ── begin ── steps ── what did the bank say? ── this ── steps ── commit
```

A generated function looks for the answer under a key: the message's own, how many were asked before it, and what is asked. When there is
none it fails with a `bs.route.Failed` that says what is `far`; whoever opened the transaction asks, keeps the answer and runs it again. The steps
of a message always were run more than once when one failed, so nothing new is asked of them. A web request that changes something goes the same way.
One that only reads has no transaction, and asks there and then.

The engine's part is small and knows nothing of HTTP: a function may be `keyed`, and is then given first whatever the calling language `hands` it.
A language that has no such thing hands it an empty text. That is how a flow, which came before resources did, calls one without knowing.

## Days and times

`date` is a count of days and `time` one of milliseconds, both from 1970 and in UTC. Milliseconds are what a browser, JSON and a database column
here all keep, so a time is the same after any of them; the finer ones Blood has would be lost on the first way round.

**The clock is a fact, and is handed in.** `now()` is an error in a `fn`, a rule and a page. A rule that asks the clock cannot be tested for next
week, and a page that does is drawn differently by React a moment later. Whoever starts something may ask: a route, a flow, a query, a change. An
engine flag says which languages those are, and Blood says the rest: a function that asks `needs { std.sys.Clock }`.

**One answer in both databases.** Postgres has types for these and SQLite has texts, so a few things (`due + 7d`, the day of a time, days between)
are SQL of two kinds. Both are written at compile time and the open database picks. How a day is spelled is put together from its parts, since neither says the
names of days and months for sure in English.

**A type in the engine, where it might have been one a language adds.** A model, a route, a flow and a page have to mean the same by it, and so
does the language somebody writes tomorrow.

## Rules

A set of rules is a pure function: facts in, a decision out, and `explain(carrier(…))` says which rule decided and why. It compiles to an `if`
for each. It is a decision table, not Drools: rules do not write facts that set off other rules, so what a set decides can be read
from top to bottom, and it always ends. One decision goes on from another by calling it, in a `let` whose name the rules after it use:
the order is the one it is written in, and `explain(approve(…))` tells the way that was taken.

Rows are the same with the tests in columns, and become the same `if`s. They stand under the word `rules` too: `table` was a word for them
once, and everybody who read it beside a model took it for the other kind. What it gains is that a cell can say little: how a value stands
to one that is written out. So the compiler can go through every case there is, not only for a row that is never reached but for a case
that has no row, and tells it with that case. Where a cell holds one value to another it cannot know, and says that it does not, by asking
for a last row that holds for anything; it never tells of a gap that is not there.

## Models

A `query` is SQL written at compile time, with every value a parameter. Conditions that need Blood are refused rather than run on
rows after the fact.

There are no migration files. The model says what is, and beside it what was: `mail: text was email`, `drop nick: text?`. The start
compares that with the tables it finds, so there is no list of what has run to fall out of step with them, and a database that
skipped a year of releases takes the same road as one that did not. The price is that a step which is not the shape of a row (moving
lines to a table of their own, say) is a program you write. A comparison alone cannot tell a rename from a drop and an add, which is why it
never guesses: without the word, nothing is lost.

A column that is one of a few texts is a text in Blood and in the database, and a few only to the compiler: every place that a text gets
into one is written in a `.bs` file, where it can be looked at, or comes in by a request, which is held to them. So a list may grow without
moving a table. What another program writes there is not looked at.

Blood's SQLite joins nothing in a question that is asked for each row, so the rows of a list's lists are asked for one inside another, in
both databases. A sum over them takes the same indexes as the join would.

Rows are grouped by where a key stands in what is asked, `GROUP BY 1`, and not by the key written out again: what is given to a statement twice
is two things to Postgres, which would then not know the second for the first. For the same reason a key that is given something is not worked
with further in the question. A `where` that comes after is `HAVING` when it asks something of the group, and says no such word.

A column with nothing in it is neither less nor more than anything. SQL has a third answer for that, and so `!(due < today)` would leave out what
has no `due`; the third is made a no before it is turned, so what a query answers is what the same words answer in Blood.

## Pages

`values` and `errors` are `fields`: a type that has what is asked of it. What a form's page draws is then its whole declaration. It is looked up
when a route hands them over, so a name that no form has is still found, and nothing that a form asks for is written a second time to be typed.

A page is written twice, as Blood that draws HTML into a buffer and as a React component that takes it over. React can only do so if
the HTML is what it would have drawn, so a test writes random pages and compares every byte.

## Proofs

`proofs/` holds what is checked in every case and not in some.

**A message is handled once** (`proofs/protocol`, `proofs/delivery`). The first is a model of it: two workers, a bank that is down, refuses, or takes the
money and is not heard, a price that changes meanwhile, and a machine that may stop between any two steps. Blood's `pkg/verify` goes through every state
that can come of that. In none is anything charged twice, settled twice, or both settled and given up, and every run ends in one of the two. Four ways of
getting it wrong are put in on purpose, and each has to be found. Two of them were ours. What was asked of a bank was known by its amount, so a second
try that came to another amount charged twice. And a message was given up in one transaction and what comes of that done in the next, so a stop between
them lost it.

The second is the Blood that is written and the runtime under it, not a model: one payment, run with a stop before and after each step it takes, with
another worker taking it over at each, and with a bank that fails at each question.

Taken at their word: Blood's compiler, the database, which keeps a transaction whole or not at all, and a bank that does the same for a key it has
seen. A price that changed after the bank may have been asked is not charged: it is given up, for a person to look at.
