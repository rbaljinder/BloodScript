# Design

BloodScript is to Blood what Kotlin script is to Kotlin: the same language without the ceremony, and a place to build small
languages on. Three things hold everywhere:

1. **It compiles.** A script, a page, a rule and a route all become Blood, and Blood becomes a native binary or WebAssembly.
   Nothing walks a tree at run time.
2. **It is Blood's neighbour.** Anything here can call a Blood function and take a Blood struct, and what it compiles to is
   plain Blood that Blood code can call.
3. **It is typed, and says where.** A mistake is found before anything runs, at its place in the file that was written.

## The layers

```
  hello.bs            listing.page.bs        carrier.rules.bs   orders.route.bs     yours.NAME.bs
  a script            a page                 rules              a route             a DSL
     │                    │                       │                  │                    │
     │                    └───────────┬───────────┴──────────────────┴────────────────────┘
     │                       the language kit: words → parser, placed errors, typed tree
     │                                │
     │                       shared types and expressions
     │                                │
     └────────────► Blood source ◄────┘ a writer for each language
                        │
                  blood build ──► native binary (scripts, servers) · WebAssembly (hosts, browsers)
```

| Part | State |
|---|---|
| Scripts: `bs file.bs`, shebang, cache, prelude | works |
| The language kit: `.lang` to a parser, errors, JSON tree, TypeScript types | works |
| Pages: to Blood, and to React for the browser | works |
| Types and expressions shared by every language | in the page language only |
| A DSL of your own that compiles, `yours.NAME.bs` | planned |
| Rules | planned: the kit reads [`design/rules.lang`](design/rules.lang) |
| Routes | planned: the kit reads [`design/route.lang`](design/route.lang) |
| A server for pages | planned, as a route |

## Scripts

`bs file.bs` splits the file at its top level into declarations and statements (`compiler/script.blood`). Each goes to a Blood
file in which every line keeps its number, so Blood's own errors land on the right line of the script. The statements become
the body of a function; `main` and what the script may reach (files, processes, the network) are written around it.

The result is keyed by everything that went into it, built once with `blood build --dev`, and kept in
`~/.cache/bloodscript`. Later runs find the key and start the program.

## Pages: the SSR renderer

`NAME.page.bs` is checked, then written twice (`compiler/blood.blood`, `compiler/react.blood`):

- **as Blood**, which draws HTML into one buffer. On a server it is a WebAssembly module with no imports, a native binary, or
  a function another Blood program calls;
- **as a React component**, which takes that HTML over in the browser. It can only do so if the HTML is exactly what React
  would have drawn, so a test holds the two to each other byte for byte.

What is left for a whole renderer is what stands around a page: an address, the data for it, the document's head, and
streaming. The first two are a route.

## A DSL that compiles

Today a language of your own ends at its tree, and the page language is compiled by code inside `bs`. The step that opens this
up is a **writer**: a script beside the words.

```
form.lang          the words
form.writer.bs     a script: given the typed tree, says the Blood it means
lead.form.bs       a source, which `bs` runs and other scripts import
```

`bs lead.form.bs` finds `form.lang`, checks the source, hands its tree to the writer, and builds what the writer says. For that
the kit writes the tree as Blood structs, as it writes TypeScript today, and the types and expressions move out of the page
language so that every language checks `order.total > 500` the same way. Rules and routes are then two languages that ship with
`bs`, with no special place in it.

## Rules

```
rules carrier(order: Order) -> text first {
  when order.fragile && order.total > 50000 then "courier" because "fragile, and worth more than 500"
  when order.country == "IN" then "post"
  otherwise "freight" because "nothing nearer fits"
}
```

A set of rules is a pure function: facts in, a decision out, and why. `first` stops at the first rule that holds and must have an
`otherwise`; `all` answers with a list. It compiles to an `if` for each rule, so it runs at the speed of the code someone would
have written by hand, in a script, a route, a page or a browser.

This is a decision table, not Drools: rules do not write facts that set off other rules. That is on purpose. What a set decides
can be read from top to bottom, and it always ends. Chaining could be added as its own kind, `rules … until settled`, if a real
case asks for it.

## Routes

Apache Camel's idea, compiled: messages from somewhere, steps, and somewhere for them to go.

```
route orders {
  from folder "inbox" as order: Order
  retry 3 "10s"
  failed { to folder "dead" }

  filter order.total > 0
  let by = carrier(order)
  choose {
    when by == "courier" { to http "https://courier.example/pickups" with order }
    otherwise { to folder "outbox/{by}" }
  }
  split line in order.lines { to queue "stock" with line }
}
```

- **Messages are typed.** `as order: Order` decodes what arrives; one that is not an `Order` goes to `failed`, not into the steps.
- **A route is a program.** `bs orders.route.bs` runs until stopped, and `--once` handles what is waiting and ends.
- **Connectors are Blood.** `folder` or `http` names a type with three operations: take a message, settle it (done, or put
  back), and send one. Another connector is a Blood file, imported.
- **At least once.** A message is settled only after its last step, so a crash repeats it rather than loses it. Each carries an
  id that stays the same when it is repeated, for a receiver to drop the second. Exactly once is not promised, as no route over
  two systems can.
- **Rules plug in** as the functions they are.

A page server is a route that answers:

```
from http "/vehicles/{id}" as ask: Ask
answer page Listing with vehicle_for(ask.id)
```

`answer` is not in `design/route.lang` yet.

## Order of work

1. Move types and expressions out of the page language, and write the tree as Blood structs.
2. Writers: `yours.NAME.bs` compiles.
3. Rules, as the first language made that way. Small, pure, and useful in pages and scripts at once.
4. Routes, with `folder`, `http`, `timer` and `queue`, retries and dead letters.
5. `answer`, and with it the page server; then streaming.

## Still open

- Which connectors come first. A queue means choosing one: a SQLite table needs no server, Kafka or SQS is what Camel's users have.
- Whether a route keeps its own record of what is in flight, or leaves that to where the message came from.
- Blood is pre-alpha. Each version is pinned, and what `bs` writes for it is kept to a small, tested part of the language.
