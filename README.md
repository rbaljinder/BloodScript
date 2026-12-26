<h1><picture><source media="(prefers-color-scheme: dark)" srcset="site/public/bloodscript-white.svg"><img src="site/public/bloodscript.svg" alt="BloodScript" width="400"></picture></h1>

Small typed languages for building apps in [Blood](https://github.com/anomalyco/blood). Pages, rules, models, flows, resources and what is asked over
the web are `.bs` files beside your `.blood` files. They compile to Blood, with it, into one native program.
**It works with Blood as it is released, now 0.0.23, and nothing in it is patched.**

```sh
bs new jotter && cd jotter && bs run        # a small app, on http://127.0.0.1:8080
```

<a href="https://bloodscript.dev/#film"><img src="site/readme.webp" width="960" alt="A table, a screen and a flow in BloodScript, each three or four lines long, beside the app they are from, a hotel for vampires. Below it a line in a language that the hotel made up: guest Count Nigel is 611 and sleeps in No. 9"></a>

[Watch it work](https://bloodscript.dev/#film), under a minute and no sound.

## Define a language of your own. Transfuse it into Blood.

Begin with words you know. A table, in `guests.model.bs`:

```
table Guest {
  name: text
  coffin: text unique
}
```

A screen, in `hotel.ui.bs`, where a press on a guest opens them:

```
each g in guests {
  item g.name meta=g.coffin { opened = g }
}
```

A flow, in `night.flow.bs`, for what happens once somebody is let in:

```
flow welcome from topic "let_in" as id: int
  -> require it = guest(id)
  -> log "{it.name} is in"
```

And then a word that nobody had before you, in `tonight.door.bs`:

```
guest "Count Nigel" is 611 and sleeps in "No. 9"
```

Two lines in `door.lang.bs` made it one: how it goes, and what it stands for.

```
line guest = who:text "is" age:int "and" "sleeps" "in" coffin:text
write guest as ui { item $who note="$age years old" meta=$coffin }
```

All of it is checked together and becomes [one native program](#how-it-becomes-blood). These are cut short to fit; the whole hotel is here to run:
the table and the flow in [`examples/hotel`](examples/hotel), the screens in [`examples/ui/hotel.ui.bs`](examples/ui/hotel.ui.bs), which
[wants touching](https://bloodscript.dev/#hotel), and its own language in [`examples/words`](examples/words). [How to make yours](docs/own.md)
is below.

[**The whole of it on a page**](CHEATSHEET.md): a small app in eleven files, the functions, and what is easily got wrong.
The chess club in [`test/apps/club`](test/apps/club) was written by an agent that had never seen the languages and had that page
and five samples. The checker found nothing wrong with its first draft, which left a function that sends letters to be written in
Blood; it then sent them by a `resource` instead. [People use it](test/club.test.mjs) in a test.

New, and moving. It is built against Blood **0.0.23**, on Linux.

**Two ways into Blood.** The same code turns a `.bs` file into Blood in both, and Blood is given the same text:

| | How it goes | What you need |
|---|---|---|
| **`bs build`**, the way to start | `bs` writes `gen/tonight.door.blood`, and runs `blood` on that and your own files together | Blood as it is released |
| **`blood build`**, [the direct path](#the-direct-path) | `blood` reads `tonight.door.bs` itself, with no `gen/` | a `blood` you build with our patch, until Blood has a way in |

What we would like of Blood is that way in: [a package that says which files it turns into Blood](https://github.com/anomalyco/blood/issues/6788). The other half has been asked for already, that written code
can say [which line and column it is from](https://github.com/anomalyco/blood/issues/292). We keep every line where it was, so an error that Blood finds
has the right line. The column is lost.

> **Rakt is not open yet.** The apps in one file, `.app.bs`, are served by Rakt (rakt.dev), and until it is open they are here to read and not to
> run. All the other languages run today without it, and so do Bloodwork and the screens of [RaktUI](https://raktui.dev), which is open:
> [its repository](https://github.com/rbaljinder/RaktUI).

## An app

Five files of [`examples/orders`](examples/orders), a shop's orders over one SQLite file.

**`shop.model.bs`**: what is kept, and what is asked of it. The tables are made and grown to match when the app starts.

```
table Order {
  customer: Customer
  country: text
  total: int = 0
  carrier: text?
  paid: bool = false
  lines: [Line]
}

type Card { id: int  country: text  total: int  paid: bool  carrier: text?  customer: Buyer  lines: [Item] }

query order(id: int) -> Card? { from Order  where id == $id }

change pay(id: int) -> bool { update Order { paid = true } where id == $id && !paid }
```

**`carrier.rules.bs`**: a decision, read from top to bottom.

```
rules carrier(parcel: Parcel) -> text {
  when parcel.total > 100000 -> "courier" because "worth more than 1,000"
  when parcel.country == "IN" -> "post"
  else -> "freight" because "nothing nearer fits"
}
```

**`site.html.bs`**: what is drawn.

```
component OrderView(order: Card) {
  Frame title="Order {order.id}" {
    p { "For {order.customer.name}, to {order.country}, by {order.carrier ?? "nobody yet"}." }
    ul { each line in order.lines by line.sku { li { "{line.count} × {line.sku}" } } }
  }
}
```

A page is plain HTML. Give a component a `state` and it goes on in the browser, where `value=search` goes both ways, and another search
asks the server for its bikes, with no API written for it. [`examples/basket`](examples/basket) is a whole app with such a page:

```
component Shop(bikes: [Bike]) {
  state { search: text = ""  picked: int = 0 }
  load bikes by search

  input type="search" value=search
  ul {
    each b in bikes by b.id {
      li class=(b.id == picked ? "picked" : "") { = b.name } on click { picked = b.id }
    }
  }

  style {
    ul { display: grid  gap: 0.5rem  list-style: none }
    .picked { font-weight: 600 }
  }
}
```

Its `style` is CSS that is checked, and about what this component draws and nothing else. Where there is a library in JavaScript for something,
`use component Chart(bikes: [Bar], pick: action(name: text)) from "chart.js"` has it stand among the others: [`examples/chart`](examples/chart) does so with a chart from npm.

To begin with buttons, cards, dialogs and a look, [`bs add design`](docs/design.md) puts them in your app as two files of its own.

**`orders.route.bs`**: what is asked over the web, and what is answered.

```
import "shop.model.bs"
import "site.html.bs"
import "background.flow.bs"

page "/" "Orders" -> Orders orders=orders()
page "/orders/{id: int}" "Order {id}" require found = order(id) -> OrderView order=found

post "/orders/{id: int}/pay" {
  if do pay(id) { to topic "paid" with id }
  redirect "/orders/{id}"
}
```

**`background.flow.bs`**: what nobody waits for.

```
flow incoming from queue "incoming" as order: Incoming retry 3 after 1s
  -> require order.total > 0
  -> let by = carrier(Parcel { country = order.country  total = order.total })
  -> let known = customer(order.email)
  -> let who = known ? known.id : do register(order.name, order.email)
  -> let id = do place(who, order.country, order.total, by, order.lines)
  -> each line in order.lines { to queue "stock" with line }
  -> to files "outbox/{by}" with id
  catch -> to files "dead"

flow receipt from topic "paid" as id: int
  -> to files "receipts" with "Order {id} is paid"
```

Whatever changes something is called with `do`, so a line without one changes nothing.

One set of types and expressions runs through all five, so a column that is renamed is an error at its place in the page
that shows it.

**A call** takes its values in order, or by name after those: `do hire(email, name, hash(password), lead=false)`. What may be missing may be
left out, `board()` for `board(only: text?)`, as it may of a record or a component.

**From Blood** each file is a namespace, called what the file is without its `.bs`: `shop.model.order(7)?`, `carrier.rules.carrier(parcel)`,
`site.html.OneProps { order }.html()`, `orders.route.run()?`. So `books.model.bs`, `books.rules.bs` and `books.html.bs` may stand side by side.
In a `.bs` file that imports another its names go by themselves, `order(7)`. A name of your own may be one that every file has a function
of, as `join` or `max`: it is then yours in the files that import it.

**And the other way.** A type or a function written in Blood is named where it is used, with as much of it as is read:

```
type Size from "stock.Size" { width: int  name: text }
type Crate from "stock.Crate" { sku: text  size: Size  tags: [text] }
use widest(all: [Crate]) -> Crate? from "stock.widest"

component Widest(big: Crate?) { if big { b { "{big.sku} {big.size.width}" } } }
```

The struct needs nothing added for it. What is said of it is held to what it is: a field it does not have, or has as something
else, is an error at your line. A function that reaches a database or a file, and so may fail, says `fails` at the end.

### One in every language

[`examples/spoke`](examples/spoke) is a bike workshop, small enough to read in one go: what it keeps, its prices with their reasons, pages, an API, flows, the letters of somebody else, a
language of its own in twelve lines, and a window for the bench. `test/spoke.test.mjs` takes a bike through all of it, from booked to collected.

### Two larger ones

[`examples/forecourt`](examples/forecourt) sells used cars: pages with a search, a loan worked out and an answer to an offer at once, a hold that ends by itself after two days, photographs the desk sends, letters when one gets cheaper,
and a desk with a board, the lot and the figures. `node fill.mjs` puts sixty cars on it, and `test/dealership.test.mjs` sells one of them.

[`examples/conduit`](examples/conduit) is Conduit, the app that [RealWorld](https://github.com/realworld-apps/realworld) has people build to compare frameworks: articles, tags,
comments, likes and people to follow. Its API passes the tests RealWorld publishes, 157 requests in 13 files, as they are, on SQLite and on Postgres. It goes on from there: drafts and
articles that come out by themselves, every earlier version kept, what is trending, answers to comments, news of what others did, a letter on Mondays, and a desk for what people
report. Its screens are [RaktUI](docs/ui.md), over that API.

## How it becomes Blood

One line of [a language somebody made up](examples/words), at each step, as `bs` has it there:

| | |
|---|---|
| 1. You write a line | `guest "Count Nigel" is 611 and sleeps in "No. 9"` |
| 2. Your grammar reads it | `line guest = who:text "is" age:int "and" "sleeps" "in" coffin:text` |
| 3. It is said in a language that is known, here `ui` | `write guest as ui { item $who note="$age years old" meta=$coffin }` gives `item "Count Nigel" note="{611} years old" meta="No. 9"` |
| 4. Every name and type is checked, over all the files | for `is "very old"`: ``tonight.door.bs:2:26: expected int for `age`, and this is text`` |
| 5. It is written as Blood, on the line it came from | `raktui.Item { title: "Count Nigel", note: …, meta: "No. 9" }` |
| 6. Blood compiles it, with the rest of your app | one native program, or WebAssembly for a page |

A table, a route, a flow or a page is a known language already and skips the third step; a table's queries become SQL in the fifth.
Nothing reads a `.bs` file while the program runs. `bs tree`, `bs expand` and `bs gen` show you each step of a file of your own, and
[DESIGN.md](DESIGN.md) has the design of the engine.

## Building

```sh
bs check        # what is wrong, at its line in the .bs file, whether BloodScript or Blood found it, and between the files
bs run          # build, and run
bs build -o app # what `blood build` does
bs test
```

`bs` writes the Blood of each `.bs` file into `gen/`, which is not committed, and runs the installed `blood`. Code from line
12 stands on line 12, so Blood's own errors name the line you wrote.

### The direct path

`blood` can read `.bs` files itself, with no `gen/` and no `bs` before it, once it is told how. That takes some twenty lines in it today, which are in
[`direct/blood.patch`](direct/blood.patch), and a script that builds such a `blood` from Blood's own source in some five minutes:

```sh
git clone --depth 1 --branch v0.0.23 https://github.com/anomalyco/blood
sh direct/build.sh blood ~/blood-bs          # Blood's source, and where the new one goes
cd shop
bs gen && cp gen/bs_*.blood . && rm -r gen   # once: what its tables, pages and routes stand on
~/blood-bs/blood build -o app                # reads shop.model.bs and the rest as they are
```

BloodScript's front end is in that compiler as a package, and is called where Blood reads the text of a file. All after that is Blood's: it types,
builds, and remembers what has not changed. The same tests hold both ways to the same programs. It is a compiler of your own to keep until Blood has a way
in for packages, so `bs` is the way to start. [How it is made](DESIGN.md#two-ways-into-the-compiler).

## The languages

**New here? [Start here](docs/start.md)**, with an app that runs. Each language has [a page of its own](docs/README.md): what it is for, its samples, what it says when something is wrong, and every word there is.

| | For | A file |
|---|---|---|
| [**HTML**](docs/html.md) | pages and components, with all of HTML, typed | `site.html.bs` |
| [**Styles**](docs/style.md) | CSS that is checked, with names of your own | `site.style.bs` |
| [**Models**](docs/model.md) | tables, and what is asked and changed, over SQLite or Postgres | `shop.model.bs` |
| [**Routes**](docs/route.md) | pages, forms and APIs over the web, and who may use what: Bloodwork | `front.route.bs` |
| [**Flows**](docs/flow.md) | what happens by itself: queues, files, clocks, Kafka, SQS | `night.flow.bs` |
| [**Rules**](docs/rules.md) | decisions with their reasons, and decision tables | `price.rules.bs` |
| [**Resources**](docs/resource.md) | data under one name, from your database or somebody else's API | `orders.resource.bs` |
| [**Config**](docs/config.md) | what differs between your desk and where the app runs | `shop.config.bs` |
| [**Screens**](docs/ui.md) | windows, and canvases on a page, drawn by [RaktUI](https://raktui.dev) | `desk.ui.bs` |
| [**Apps in one file**](docs/app.md) | a whole business app, served by Rakt, which is not open yet | `tick.app.bs` |

[**A language of your own**](docs/own.md) says how to make one. [**Values**](docs/values.md) has what is the same in all of them: types, functions, `when`, days and
times. [**Scripts**](docs/scripts.md) are `.bs` files that stand by themselves. [**The cheat sheet**](CHEATSHEET.md) is a whole app on a page.

## Set up

Blood's installer, and `bs` built from this folder:

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/v0.0.23/tools/install/install.sh
sh install.sh --version 0.0.23
node bs.mjs language > /dev/null              # builds .build/bs
ln -s "$PWD/.build/bs" ~/.local/bin/bs        # or any folder on PATH
```

Building `bs` and pages also asks for Clang 19 or newer with its `wasm-ld` (`apt-get install clang-20 lld-20`): Blood asks
for 16, but the WebAssembly it writes uses an LLVM 19 instruction flag. Running scripts needs only Blood.

## Tests

```sh
npm ci
npm test                                  # builds `bs`, then every suite
npm run bench                             # against renderToString
```

Some suites want something to run against, and are skipped without it:

| | |
|---|---|
| `BS_TEST_PG` | a Postgres address: models and routes on it as on SQLite |
| `BS_TEST_KAFKA`, `BS_TEST_KAFKA_HOME`, `BS_TEST_SQS` | a Kafka, its tools, and an SQS or ElasticMQ address |
| `BS_TEST_KAFKA_SECURE` | how to reach that Kafka encrypted and with a password, as `name=value;…` |
| `BS_DIRECT` | a `blood` from `direct/build.sh` |
| `HURL` | [Hurl](https://hurl.dev) 8 or later: RealWorld's own tests of Conduit |
| `RAKTUI` | a checkout of [RaktUI](https://github.com/rbaljinder/RaktUI): `.ui.bs` apps are built and used |
| `RAKT`, `RAKT_CLIENT` | a checkout of Rakt, which is not open yet, and the screens it serves: `.app.bs` apps are built, asked and used |
| `MISTRI` | a built checkout of mistri, with Node 24 |

## How fast it is

`node bench/api.mjs` measures the workshop's API: signed in, over a SQLite file with 10,000 parts, on half the machine's cores while
`wrk` asks from the other half. These are two cores of a 2.8 GHz Xeon and 64 connections that never pause. Beside it is the same
API by hand in Node, a process for each core, over the same file ([`bench/node.mjs`](bench/node.mjs)).

| | a second | 99 of 100 within | Node, a second | 99 of 100 within |
|---|---|---|---|---|
| A fixed text, from a bare Blood server | 162,806 | 0.86ms |  |  |
| One part | 33,205 | 3.49ms | 22,047 | 21.99ms |
| Twenty jobs, from five tables | 9,663 | 7.89ms | 3,327 | 140.15ms |
| A change to the stock | 4,971 | 23.77ms | 8,808 | 24.51ms |
| Twenty jobs, as a page | 10,717 | 7.32ms |  |  |

Each answer is three queries at least: the session, the person, and what was asked for. What decides the rest:

- **`run(port, at_once)`** works on so many requests at a time, and on one unless told. The starter gives a request to each core.
  A route that may ask another program through a `resource` is not one of them while it waits: 32 such requests are worked on at once,
  128 more wait for their turn, and past that one is answered 503 with `Retry-After`. No other request waits for them, on whatever
  connection, though requests on one connection are answered in order. What Blood of your own waits for, called as a
  service, is not known to be slow, and does hold up its one of `at_once`.
  Blood serves an app with such a route by epoll and not by io_uring, which costs its other requests some 15 µs each: a third fewer
  of the shortest reads a second. An app without one is served as it was.
- **`readers`** are SQLite's connections that only read. Without as many as requests at once those wait for each other, and three
  cores answer less than one. The starter opens two for each core.
- **Changes** are made one at a time, as SQLite has it. On Postgres they are not.
- **`trusted`** says the database file is your own. Without it Blood's SQLite reads a whole table to change a row that is looked
  up by anything but its `id`, in case an index is damaged: with 10,000 parts that was 100 changes a second.
- A change whose `where` looks into another table still reads its whole table on SQLite. Look up the `id` first when it is large.

## The site

`node site/build.mjs` makes bloodscript.dev, this folder's `docs/` with it, pages written in BloodScript, into `site/www`, which any host of plain files can serve.
The pictures and answers of apps that Rakt serves are made by `site/bank.mjs`, and `site/public/live` is `node ui.mjs examples/ui/hotel.ui.bs --canvas` with only the files it asks for.
Every sample and message on it is read from this repository when it is built, and a mistake that is no longer found stops the build.

## What is proven

[`proofs/`](proofs) goes through every case, where a test has some.

- **A message is handled once.** `proofs/protocol` is a model of two workers, a bank and a machine that may stop between any two steps, and
  Blood's own `pkg/verify` visits every state it can come to: nothing is charged or settled twice, nothing is both settled and given up, and
  every message ends in one of the two. `proofs/delivery` is no model but the Blood that is written and what runs under it: a payment
  stopped before and after each step, taken over at each by another worker, and asked of a bank that fails at each question.
- **What is somebody's stays theirs.** `test/theirs.test.mjs` writes every resource of up to three calls, 1,920 of them, and serves each with
  `who=me.id`. In each that compiles, every address hands on who is asking, or has asked for the one as theirs first. A call that takes `who` and
  does nothing with it is refused; that a query keeps to it is yours to see to.
- **Rules always answer, and none is dead**, as far as their values go: what is worked out, as `n + 1`, is only known to be the same as itself, and rules that ask themselves are yours to end. `test/rules.test.mjs` writes 6,200 sets of rules and 4,000 decision tables and holds each to every kind of thing it may be asked. The ones
  refused were those with a rule that is never the answer or a line no rule is left for, and no others. Without an `else`, those that hold for everything between them pass, and the rest are told of a case with no answer.
- **Taken at their word**: Blood's compiler, the database, and a bank that does the same for a key it has seen.

`npm run proofs` runs the first, and `npm test` the others. Writing them found a payment that could be charged twice, when its price changed between
two tries, and a call that took `who` and forgot it. [DESIGN.md](DESIGN.md) has the rest.

## What it does not do

- **BloodScript is new.** Nobody from outside has gone over its sign-in, its keys or what it serves the web with. Until somebody has, it is for trying,
  not for customers' data.
- **A cold build of an app with a web server takes most of a minute** or half that, once; after a change it is seconds.
- **A resource** speaks JSON over HTTP and waits 20 seconds at most. It holds nobody back who asks too often, and gives a list as it came: pages after
  the first are yours to ask for. The SQL to another database is not checked until it runs, and is written for that kind of database.
- **SQS** is tested against ElasticMQ and AWS's published way of signing, not against AWS.
- **The web server** listens on this machine alone, for a proxy to stand before. What is sent to it is held in memory, 32 MB at most, and kept in a folder of the
  same machine. A post from
  another site is refused, but for an `api` that has `cors`.
- **Signing in** does not reset a forgotten password by mail, or bring somebody back to where they were going. One password tried on many
  addresses is only counted by a `limit` without `by`.
- **Pages** have no raw HTML, and are drawn whole, not streamed. What a component remembers is gone once the page is
  loaded anew, but for what stands in its address.
- **A language of your own**, as a `.lang.bs`, repeats and chooses, and does not calculate: one that does is built into a `bs` beforehand.
  What a word is written as is typed only once a file uses the word. One file gives a model or routes, not both. In `as blood` a value has
  no `Name { … }` or `?.`: put those in a `fn`. `bs check FILE` does not ask Blood, and `bs check` in the app does. One from a package is of a
  package the app names itself, not of one that a package of its names. Its Blood cannot use what `bs` puts into an app (`bs.data`, `bs.page`),
  and any `.bs` files it has of its own are not built for the app.
- `int` is 64 bits in Blood and a double in JavaScript, so sums past 2^53 differ in a page's React twin.
- **Mistakes** are said together, up to twenty in a file, but a second that may only follow from another waits until that one is mended: of two in a
  file, about every other time. What Blood finds is said once every `.bs` file is right.
- Nothing but Linux has been tried.

## Taking part

[CONTRIBUTING.md](CONTRIBUTING.md) says how to tell of a mistake, and of one that is about security. BloodScript is [MIT licensed](LICENSE).
