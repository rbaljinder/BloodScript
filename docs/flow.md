# Flows, `.flow.bs`

What happens by itself: when a message comes, a file, or eight in the morning. A flow starts where something arrives, and takes a step for each arrow.

```
// night.flow.bs
import "hotel.model.bs"

flow welcome from topic "let_in" as id: int
  -> require it = guest(id)
  -> to files "letters/{it.email}" with "Welcome, {it.name}. Breakfast is at nine."
  catch why -> log "{id}: {why}"

flow evening every day at 18:30
  -> each it in arriving(today()) { to queue "rooms" with it.id }

flow rooms from queue "rooms" as id: int retry 3 after 5m
  -> require it = guest(id)
  -> to files "rooms" with "Make up a room for {it.name}."
```

```
// hotel.model.bs
table Guest { name: text  email: text  arrives: date }
query guest(id: int) -> Guest? { from Guest  where id == $id }
query arriving(on: date) -> [Guest] { from Guest  where arrives == $on }
```

Flows run in the app itself, beside its pages. There is no other program to keep, and what they wait for is in the app's own database, so nothing is lost with a restart.

## Where from, and where to

| | starts | goes to |
|---|---|---|
| this app | `from queue "stock"`, `from topic "paid"`, `every 1h`, `every day at 7:30`, `every monday at 8:00` or `every month at 6:00`, on its first day | `to queue "stock" with line after 10m`, `to topic "paid"` |
| files | `from files "inbox"` | `to files "outbox/{by}"` |
| Kafka | `from kafka "orders-in"` | `to kafka "orders-out" with order key=order.code` |
| Amazon SQS | `from sqs "jobs"` | `to sqs "jobs"`, and `.fifo` queues by `key` |
| another program | | `to http "https://…"` |

Between them: `let`, `require` for what the rest cannot do without, `if`, `each`, `do` for a change or a Blood function that
reaches outside, and `log`. A flow sends as often as it likes, and goes on after. What it sends is what arrived, unless it says
`with` something else. After that there may be headers, each a name and a value: `to kafka "orders-out" with order key=order.code`. `each`, `if`, `else` and `when` have their steps in braces, or an arrow and one line of them. `bs language flow` prints all of it.

## Files

```
// files.flow.bs
type Order { cafe: text  count: int }

flow orders from files "orders-in" as it: Order
  -> log "{it.cafe} wants {it.count}, by {header("file") ?? "nobody"}"
  catch why -> to files "orders-odd" with "{header("file") ?? ""}: {why}"

flow notes from files "notes-in" as text: text
  -> to files "notes-kept" with text
```

- **What comes in is JSON of the type after `as`.** With `as text: text` it is any file, as it is.
- **Each file is read once**, and then moved into `.done` beside it. One that is put there again with the same name and the same in it is not read again. The folder is looked at every
  second, and a file is left alone for its first second, as somebody may still be writing it.
- **One that cannot be read goes to `catch` at once**, with why. The message itself cannot be used there, `it.cafe`, but `header("file")` is the name it had, and a `catch -> to files "orders-odd"` with
  nothing after it puts the file there as it came.
- **What goes out is a file of its own for each message.** A text is written as it is, as `.txt`, and anything else as JSON. Its name is made from the message, `3f9a….txt`, so one that is sent
  twice is one file. To give people something to go by, name the folder: `to files "letters/{order.id}"`.

## A longer one

This is some of [`flows.flow.bs`](../examples/workshop/flows.flow.bs) in the workshop:

```
import "shop.model.bs"

flow ready from topic "finished" as id: int retry 5 after 1m
  -> require job = card(id)
  -> to files "texts/{job.bike.customer.phone}" with "Your {job.bike.what} is ready."
  catch -> to files "look-at-these" with id

flow report from topic "finished" as id: int
  -> batch 20 or 1d as ids
  -> to files "reports" with ids

flow paid from files "payments" as it: Payment
  -> once by it.reference for 90d
  -> require !do pay(it.job)
  -> to files "look-at-these" with it
```

## Steps that several flows take

They are a flow that starts nowhere and takes something by name. It is called as anything else that changes something is, from a flow or a route
of any file that imports it, and is part of the same transaction:

```
flow tell(who: int, say: text)
  -> require it = person(who)
  -> to files "letters/{it.email}" with say

flow receipt from topic "paid" as id: int
  -> require order = order(id)
  -> do tell(order.who, "Order {id} is paid.")
```

## What it promises

Everything goes through a table in the app's own database. A message is handled in one transaction with
the changes it makes *and the messages it sends*: the outbox pattern, with no way to send around it. So:

- a crash or an error half way leaves nothing behind, and the message is tried again, waiting twice as long each time, until
  `retry` gives it up to `catch`, which knows what the flow began with, and why: `catch why -> log "{id}: {why}"`. What cannot be read as its type goes there at once;
- what leaves the app is sent **at least once**, under an id that stays the same (`Idempotency-Key` over HTTP,
  `bs-message-id` in Kafka and SQS). A BloodScript app that reads it from Kafka or SQS drops the second by itself;
  over HTTP, and for any other receiver, that is the receiver's to do;
- `every day at 7:30` is by the clock in UTC, and once for all the app's workers. When none was up at the time it is done as soon as one is; an
  app that is put up for the first time waits for the next.
- `message.correlation` follows everything that came of one thing arriving, across queues, Kafka, SQS and HTTP, and
  `header("name")` reads what came with it. A caller may start it with `X-Correlation-Id`.

## For those who know Camel or Spring Integration

What they have names for, as steps of a flow:

| | |
|---|---|
| message filter, content-based router, splitter | `require`, `if`, `each` |
| content enricher | `let` and `require`, from a query, a rule or a function of your own |
| aggregator | `batch 20 or 10m by order.city as orders`: what follows has them all, as a list |
| idempotent consumer | `once by payment.reference for 90d`: for what may come twice, as from Kafka and SQS. It is known by a text or an `int` |
| publish and subscribe, wire tap | `topic`, which each flow that reads it has for itself, and sending anywhere on the way |
| transactional outbox | everything sent: it goes if what the flow did is kept, and only then |
| dead letter channel, redelivery | `catch -> …` and `retry 5 after 1m`, each time after twice as long |
| correlation identifier | `message.correlation`, shared by all that came of one thing arriving |
| delayer, polling consumer | `to queue … after 10m`, `every 1h` |

A message of a batch is in the database until the rest have come, and a key is known for as long as you say, so neither is lost with a
worker. There is no circuit breaker, throttle or resequencer yet.

## Kafka

**Kafka** is [librdkafka](https://github.com/confluentinc/librdkafka), so it connects however that does. `main` says how, and an app
that uses no Kafka links none of it:

```blood
provide { bs.kafka.Lib, bs.kafka.With([
    ("bootstrap.servers", "a.example:9093"),
    ("security.protocol", "sasl_ssl"),
    ("sasl.mechanism", "SCRAM-SHA-512"),
    ("sasl.username", name),
    ("sasl.password", secret),
]) } { orders.route.run()? }
```

It needs `librdkafka` with its headers (`apt-get install librdkafka-dev`) and a few lines in `package.blood`, which `bs` gives you
when they are missing. Where a flow has read to is kept in the app's database with what it read, not in a consumer group.

## Running them

An app may be flows and nothing else: `background.flow.run()` goes on, and `background.flow.once()` handles what is waiting and returns. Or a `route` file
imports them, and they run beside its pages.

Several processes may share the work, on Postgres or on
one machine's SQLite file.

## When something is wrong

`bs check` says what is wrong, where, and often what you meant.

```
// wrong.flow.bs
flow tidy every day at 25:00
  -> log "Good morning"

flow greet from topic "came" as name: text
  -> require len(name)
  -> to files "letters" with nam
```

```
2:24: a time of day goes from 0:00 to 23:59
6:14: a condition is a bool or a value that may be missing, and this is int, which is never missing here
```

## Every word

This is what `bs language flow` prints, and what the language is read by: `[…]` may be left out, `|` is one or the other, and `{…}` is a block.

```
language flow
start top

// What another file beside this one has: its types, and its functions.
top import = path:expr

// A shape of data. `from` names a struct Blood already has, and the shape says what of it is read. Or a name for a few
// texts, `type Role = "owner" | "vet"`. `...Card` in one is all that the type `Card` has.
top type = name:name [from path:expr] [fields:{field}] ["=" few:type]
field _ = ":" of:type
field "..." = of:name

// A function written in Blood, by its full name. One that reaches outside says by which of the app's own services:
// `needs "post.Mailer"`, which whoever runs the app provides, and a test provides another way. One that `fails` is
// called where that is seen to, by a flow or a route: it has their database, and fails with `bs.route.Failed`.
top use = name:name params:params ["->" result:type] from path:expr [needs service:expr] [fails:flag]

// A function of one expression.
top fn = name:name params:params "->" result:type "=" value:expr

// What happens by itself: where it starts, then a step for each arrow. It starts `from` something that arrives, a
// `queue`, a `topic`, `files` where they are put, a `kafka` topic or an `sqs` queue; or `every` so often. One that
// fails is tried again, five times where nothing is said, and when that does not help it goes where `catch` says, `catch why -> …` with the reason as a text.
// One that takes something, `flow receipt(order: Order) -> …`, starts nowhere by itself: it is a step of others, here or
// in a file that imports this one, `-> do receipt(it)`, and all of it is kept with what they do, or none.
top flow = name:name [takes:params] [from by:name at:expr as it:name ":" of:type] [every span:expr] [at hour:expr ":" minute:expr] [retry times:expr after wait:expr] steps:->{step} [catch [why:name] lost:->{step}]

// Of those that say the same, only the first goes on, for as long as is said: Kafka and SQS may bring one twice.
step once = by key:expr for long:expr

// Waits for so many, or for so long after the first, those `by` one key together, and goes on with them all as a list:
// `batch 100 or 1d by order.customer_id as orders`.
step batch = most:expr or long:expr [by key:expr] as all:name

step let = name:name "=" value:expr
// What the rest needs, `require job = card(id)` or `require job.open`: when it is not there, or does not hold, it goes no further.
step require = [name:name "="] value:expr

step if = test:expr [body:{step}] [else other:{step}]

// For each of a list, all that stands after it: `-> each v in due -> to queue "remind" with v`, or what is in its `{ }`.
step each = item:name in list:expr [where test:expr] body:->{step}

// Whatever changes something is called with `do`, here and wherever its answer is wanted: `let id = do open(name)`.
step do = what:expr
step log = what:expr

// Where it goes, once what the flow does is kept, `with` something else than what arrived, `after` a while, and
// with headers: a `queue` or a `topic` of this app, `files` in a folder, another program by `http`, or a broker, by
// `kafka` or `sqs`.
step to = by:name at:expr [with value:expr] [after wait:expr] headers:attrs

// What is written here for words that other ways to pass messages on have.
instead given, filter, where, check, only: "write `require total > 0`: nothing more is done when it does not hold"
instead split, foreach: "write `each line in order.lines { … }`"
instead aggregate, gather, collect, window: "write `batch 100 or 1d as all`, as the first step"
instead dedupe, idempotent, unique: "write `once by payment.reference for 90d`"
instead delay, wait, sleep: "what is sent may wait: `to queue \"later\" after 10m`"
instead cron, schedule, daily, weekly, monthly: "write `every day at 7:00`, `every monday at 8:30`, `every month at 6:00` or `every 1h`, before the first `->`"
instead queue, topic, files, http, kafka, sqs, send, publish, emit: "what goes somewhere goes `to` it: `to queue \"stock\"`"
instead call, run, task, set: "what changes something is called with `do`: `do paid(id)`"
instead failed, try, error: "write `catch -> …`, last in the flow"
instead print, echo, console: "write `log \"order {id}\"`"
instead choose: "write `when it.state { "paid" -> …  else -> … }`, or `if a { … } else { … }`"
```
