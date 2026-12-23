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
- **Kafka without a consumer group.** Where a route has read to is a row, moved in the transaction that keeps what was read. That is
  more exact than a group's offsets, and much less protocol. The price is that every process reads every partition, and the table
  drops what a neighbour had first.
- **Topics** are written once for each route that reads them, at the time of sending, so each reader fails and retries alone.

This costs a few writes for each message. It is for the messages of a business, not a firehose.

## Rules

A set of rules is a pure function: facts in, a decision out, and `carrier_why` says which rule decided and why. It compiles to an `if`
for each. It is a decision table, not Drools: rules do not write facts that set off other rules, so what a set decides can be read
from top to bottom, and it always ends.

## Models

A `query` is SQL written at compile time, with every value a parameter. Conditions that need Blood are refused rather than run on
rows after the fact. The start compares the tables with the model and only ever adds.

## Pages

A page is written twice, as Blood that draws HTML into a buffer and as a React component that takes it over. React can only do so if
the HTML is what it would have drawn, so a test writes random pages and compares every byte.

## Still to do

1. **A language of your own that compiles.** `form.lang` for the words and `form.writer.bs` for what they mean: the tree handed to the
   writer as typed Blood, its answer built with the app. The four here would then have no special place.
2. Forms: fields, their checks and their messages from one description, shown again when they do not hold.
3. Sign-in, sessions and who may do what.
4. Kafka with TLS, SASL and compression.
5. Migrations beyond adding.
