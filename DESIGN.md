# Design

BloodScript is a set of small languages for building apps in Blood, and the kit they are made with. Three things hold
everywhere:

1. **It compiles.** A page, a rule, a model and a route become Blood, and Blood becomes a native program or WebAssembly. Nothing
   walks a tree at run time.
2. **It is Blood's neighbour.** Each calls Blood functions and takes Blood structs, and what it compiles to is plain Blood that
   Blood code calls.
3. **It is typed, and says where.** A mistake is found before anything runs, at its place in the file that was written.

## The layers

```
 shop.model.bs   carrier.rules.bs   site.page.bs   orders.route.bs        main.blood
       │                │                │               │                     │
       └────────────────┴───────┬────────┴───────────────┘                     │
              the kit: words → parser, placed errors, tree      lang.blood     │
                                │                                              │
              shared types, functions, expressions, imports     code.blood     │
                                │                                              │
              a checker and a writer for each language          page, rules,   │
                                │                               model, route   │
              each line kept on its line                        fold.blood     │
                                │                                              │
                            Blood source ◄─────────────────────────────────────┘
                                │                 runtime/: page, data, route, web, kafka, sqs
                           blood build
```

A language is a list of words (`const RULES` in `rules.blood` is ten lines), a checker over the tree and a writer. What a type is,
what `a.b ?? c` means and how one file imports another is in `code.blood` once, for all of them.

## A language of one's own

`form.lang.bs` is a language's words and, for each, a template of what it is written as in the languages here. A file in it is
parsed by the kit, written out as text, and that text goes to the page's or the model's own checker. So a new language has types,
errors and both writers without a line of compiler, and is as fast, as it is gone by the time Blood sees anything.

**Why a template and not a program.** The first sketch had a writer in Blood that was handed the tree. It would have to be compiled
and run in the middle of a compile, which `gen/` could do and a `blood` that reads `.bs` could not without running strange code
inside the compiler. A template is only read. It cannot loop for ever or touch a file, and gives the same answer every time.

**Where a mistake is.** Every run of text written out keeps where it came from: copied from the file, byte for byte, or put there by
a line of the language. The checkers work on the text and know nothing of this; the place is looked up when there is something to
say. A value with an operator is written in parentheses, so a template cannot take half of it.

**What is not promised.** Names in a template and in a file are in one scope, on purpose: `component $Name(it: $of)` is how a file's
expression gets to say `it`. So a language should say which names it gives.

## Two ways into the compiler

**`gen/`** works with the `blood` that is installed. `bs` writes `gen/shop.model.blood` when it has changed, runs `blood`, and
puts the names of the `.bs` files back into what it says.

**Direct** is a `blood` that takes `.bs` as source. Blood's compiler asks for a file's text in one place and lists a package's
files in another; `direct/blood.patch` turns `.bs` into Blood at the first and lets the second see it, and the front end goes in
as a package, `pkg/bs`, unchanged. Blood's own incremental build then covers `.bs` files: in a trial an edit to a rule rebuilt in
about a second. Both ways give Blood the same text, so there is one compiler to keep right.

Direct is better, and costs a fork: five minutes to build, and again for every Blood release. The way out is for Blood to have
such a door itself, a front end named for an extension. That is for its authors to want.

## The outbox is the only way to send

Camel moves messages between systems and leaves it to the author to make that safe. Here the safe way is the only one. One
table, `bs_message`, in the app's own database, holds what arrived, what waits, and what is to leave:

```
 a source ──► a row ──► a worker, in one transaction: ──► a row ──► a delivery
   (known by a key,       take the row, run the steps,     (out:…)    (at least once,
    so twice is once)     change data, add rows, done                  under the row's key)
```

- **Keys.** What arrives has one from its source: a file's name and content, a Kafka record's place, an SQS id. What a route sends has
  its parent's and a number, `id.3`. A route run twice makes the same keys, and the table keeps one of each. Rows are swept a
  week after they are done, so that is how long a repeat is known.
- **A worker has a message for a minute.** If it dies the message is due again. If it is only slow, another takes over, and the
  first cannot finish: marking done asks that the count of tries is still its own.
- **Three workers in a process**: taking in, handling, delivering. A broker that does not answer holds up neither of the others.
- **A form that is not right is answered by a function of its own.** `said` and `wrong` are types made from the type that is asked, so
  a misspelt field is an error, and each goes to a component whose type has the same names. Whatever cannot be read is told first,
  all at once, since a check needs values to look at.
- **Who may is the first thing a route says.** The usual hole is the route somebody forgot, so a file with a `session` has none that
  says nothing. `me` is a row of the app's own, by a query of its own, looked up for each request, so who was let go or lost a right
  loses it at once. Under `allow anyone` it is a value that may be missing, and the types hold a route to that.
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

## Rules

A set of rules is a pure function: facts in, a decision out, and `carrier_why` says which rule decided and why. It compiles to an `if`
for each. It is a decision table, not Drools: rules do not write facts that set off other rules, so what a set decides can be read
from top to bottom, and it always ends.

## Models

A `query` is SQL written at compile time, with every value a parameter. Conditions that need Blood are refused rather than run on
rows after the fact.

There are no migration files. The model says what is, and beside it what was: `mail: text was email`, `drop nick: text?`. The start
compares that with the tables it finds, so there is no list of what has run to fall out of step with them, and a database that
skipped a year of releases takes the same road as one that did not. The price is that a step which is not the shape of a row (moving
lines to a table of their own, say) is a program you write. A comparison alone cannot tell a rename from a drop and an add, which is why it
never guesses: without the word, nothing is lost.

## Pages

A page is written twice, as Blood that draws HTML into a buffer and as a React component that takes it over. React can only do so if
the HTML is what it would have drawn, so a test writes random pages and compares every byte.

## Still to do

1. Languages shared between apps, as a package.
