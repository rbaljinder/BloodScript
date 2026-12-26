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
[wants touching](https://bloodscript.dev/#hotel), and its own language in [`examples/words`](examples/words). [How to make yours](#a-language-of-your-own)
is below.

[**The whole of it on a page**](CHEATSHEET.md): a small app in ten files, the functions, and what is easily got wrong.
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

**`site.page.bs`**: what is drawn.

```
view OrderView(order: Card) {
  Frame title="Order {order.id}" {
    p { "For {order.customer.name}, to {order.country}, by {order.carrier ?? "nobody yet"}." }
    ul { each line in order.lines by line.sku { li { "{line.count} × {line.sku}" } } }
  }
}
```

**`orders.route.bs`**: what is asked over the web, and what is answered.

```
import "shop.model.bs"
import "site.page.bs"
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
left out, `board()` for `board(only: text?)`, as it may of a record or a view.

**From Blood** each file is a namespace, called what the file is without its `.bs`: `shop.model.order(7)?`, `carrier.rules.carrier(parcel)`,
`site.page.OneProps { order }.html()`, `orders.route.run()?`. So `books.model.bs`, `books.rules.bs` and `books.page.bs` may stand side by side.
In a `.bs` file that imports another its names go by themselves, `order(7)`. A name of your own may be one that every file has a function
of, as `join` or `max`: it is then yours in the files that import it.

**And the other way.** A type or a function written in Blood is named where it is used, with as much of it as is read:

```
type Size from "stock.Size" { width: int  name: text }
type Crate from "stock.Crate" { sku: text  size: Size  tags: [text] }
use widest(all: [Crate]) -> Crate? from "stock.widest"

view Widest(big: Crate?) { if big { b { "{big.sku} {big.size.width}" } } }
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
report. Its screens are [RaktUI](#an-interface-drawn-by-raktui), over that API.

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

## The same in every language

`when` and `apply`, from Kotlin, and `...`, from TypeScript, stand in every language there is, your own as well; `also` stands where a call answers.

**`when`** is a value for each of several cases:

```
type State = "new" | "paid" | "sent"

fn state_text(state: State) -> text = when state {
  "new" -> "We have your order"
  "paid", "sent" -> "It is on its way"
}
fn size(n: int) -> text = when n { < 1 -> "none"  1..10 -> "a few"  else -> "many" }
```

- **A case** is a value or several, a span, `< 5` or `none`, and `else` is what is left. Of a few texts, a `bool` or what may be missing,
  one with no `else` has to have a case for each: a new state added to `State` is told of wherever a `when` knows nothing of it.
- **After `none -> …`** it is there in the cases that follow, `when note { none -> "-"  else -> upper(note) }`.
- **About nothing in particular**, each case asks for itself: `when { left == 0 -> "Sold out"  left < 5 -> "The last few"  else -> "" }`.
- **In a query** it is a `CASE` of the database.
- **Where something is done or drawn** and not worked out, so are its cases, one thing each or several in braces:

```
when order.state {
  "new" -> do pay(order.id)
  "paid" -> { do ship(order.id)  to topic "shipped" with order.id }
  "sent" -> not_found
}
```

**`apply`** is the same with something changed, `job.apply { state = "done"  tries = job.tries + 1 }`. `job` stays as it was. One of another type
takes what it has in common, `Line { ...job  kept = true }`, and what it needs and `job` has not is told.

**`also`** does something with what a call answers, before that is sent: `created do write(title) also { to topic "written" with it }`.

## Rules

`rules` are read from the top, and the first that holds answers. Where every rule asks about the same things,
they go in rows, a cell for each, which is a decision table:

```
// post.rules.bs
rules fee(weight: int, country: text, express: bool) -> int {
  | < 1000     | "IN"       | _     | 4000
  | < 1000     | _          | true  | 9000 because "abroad, and by air"
  | < 1000     | _          | false | 7000
  | 1000..5000 | "IN", "NP" | _     | 9000
  | _          | _          | _     | 20000 because "it goes by lorry"
}

rules risk(total: int, owed: int?) -> text {
  | _        | > 10000 | "high" because "too much is owed already"
  | >= 50000 | _       | "high"
  | _        | !       | "new"
  | _        | _       | "low"
}

rules approve(total: int, owed: int?) -> text {
  when total == 0 -> "nothing to pay"
  let risk = risk(total, owed)
  when risk == "high" -> "ask for a deposit"
  else -> "yes"
}
```

| a cell | holds for |
|---|---|
| `_` | anything |
| `"IN"`, `"IN", "NP"` | this, or one of these: a text, a number, a bool, a date |
| `< 100`, `<=`, `>`, `>=`, `!= "IN"` | what stands so to it |
| `1000..5000` | from 1000 up to 5000, and not 5000 itself; `date("2026-12-24")..date("2027-01-02")` as well |
| `!` | what is missing. No other cell but `_` holds for that |

- **A column** is one of the things the rules are given, in their order. Where it is something of them, a first row with no answer says so:
  `| parcel.weight | parcel.country | days(due, today) |`.
- **A row that could never answer is a mistake, and so is a case that no row has**, told by an example:
  `` `fee` has no answer when `weight` is 1000 and `country` is none of "IN", "NP": add a row for that, or `| _ | _ | _ | …` last ``.
  A cell may be held to another value, as `< limit`: that one is less, the same or more, and all three have to have an answer.
- **Every case is gone through**, so of a `state: "new" | "paid"` a table needs no last row once it has both, and is told of the one it forgot.
- **Rules that hold for everything between them** need no `else`, and one that is never reached is a mistake. What a rule asks to be missing,
  `when !due -> …`, is there in all that follow it.
- **`all`** after `-> [text]` answers with what every rule or row that holds says.
- **`sum`** after `-> int` or `-> number` adds up what every one that holds says, and its `because` is all of theirs, one after another:

```
rules delivery(kilos: number, on: date) -> int sum {
  always 400 because "We drive in town for 4 euros."
  when kilos > 10       -> 200 because "Over ten kilos is 2 more."
  when weekday(on) == 6 -> 150 because "Saturdays are 1.50 more."
  max 700 because "It is never more than 7."
}
```

- **`let`** works something out once, for the rules after it. That is how one decision goes on from another.
- **Why** is `explain(fee(…))` and `explain(approve(…))`: the `result`, the `rule` or row that gave it, counted from 1, its `reason`, and the
  `path`, what each decision said that it went by:

```
{"answer":"ask for a deposit","rule":2,"because":"","path":["risk: too much is owed already"]}
```

A set of rules is a function, so a page, a flow, a route and other rules `import` its file and call it. Of a `let off =
explain(discount(…))` they use `off.result` and `off.reason`.

## Models

- `table`, `query` and `change` over SQLite or Postgres 16. A `[Line]` in what a query answers is fetched for all rows at
  once, not once for each.
- `prepare()` brings the database to the model when the app starts: all of it, or none of it and why.
- A change is all or nothing. It answers with the id of the row it adds, `-> int`, the first of several or the one it
  says last, `add Job as job { … }` and `reply job`, or with whether it
  changed anything, `-> bool`. Where the rest must not be done unless the first of it was, that one says so:

  ```
  change put(id: int, what: int, count: int, cost: int) -> bool {
    update Product { left = left - $count } where id == $what && left >= $count else rollback
    add Line { order = $id  product = $what  count  cost }
  }
  ```
  `else rollback` may stand further on, and in an `each`, too: what was done before it is undone, so a list is sold whole or not at all.
- **A change may do another**, of its own file or of one it imports: `do take(id, count) else rollback`, or `let it = do open(name)`. That one is then a
  part of it, and is undone with it. One that answers `bool` or `T?` may not be done, and **what may not be done has to be asked whether it was**:
  `else rollback` here, `check id: do pay(id) else "It is paid already."` or `require do pay(id)` in a route, `if do pay(id) { … }` anywhere, and where it is
  all the same, `let done = do pay(id)`. Left alone it does not compile: nobody is told "It is yours" when it is not. What is asked of somebody outside cannot be undone, so that is for a flow, once the change is kept.
- **A query goes in one order**: `from`, then `let` and `where`, `group`, `sort`, and `limit` and `skip` last, or a `count()`, `sum(…)`, `max(…)`, `min(…)` or `avg(…)` in their
  place. What a `let` works out goes by its name in the lines after it, and one that is only for them needs no place in the answer.
- **A change asks and decides** as it goes. It may call the queries of its file, which see what it has done so far, name what they answer with
  `let`, and go one way or the other with `if`. `require` names what it cannot do without: when that is not there, or does not hold, nothing is changed at all:

  ```
  table Booking { room: Room  day: date  who: text  cost: int  unique room, day }

  change book(room: int, day: date, who: text) -> int? {
    require it = room(room)
    add Booking as id { room = $it.id  day  who  cost = $it.price } else rollback
    if it.price > 100 { add Note { booking = $id  says = "{$who} pays before the day" } }
  }
  ```

  What it asked still holds when it writes: of changes that ask how many there are, or which, one is done after another, so of two who want a room for
  nights that overlap one finds it taken. On Postgres that is a turn the second waits for; SQLite has one that writes at a time anyway. A change that asks for one row
  waits for nobody, so what that row has to say is asked where it is changed: `update Room { left = left - 1 } where id == $id && left > 0 else rollback`.
- **`cascade`** says that a row goes when what it points at does: `table Comment { article: Article cascade  body: text }`. Without it, what something
  points at cannot be deleted. The database does it, so it holds for a table that is already there as well, on Postgres; on SQLite, where that would take
  making the table anew, the start stops and says so.
- **`unique room, day`**, of two columns or three, is kept by the database, so of two people who book at once one has it. `else rollback` after
  an `add` is for that one that cannot be. Without it a row that is there already is an error, as it is for a single `unique` column.
- **A `where` with an `if`** is asked only when that holds: `where price < $under if $under` leaves out nothing when `under` is not given.
  `where state in $states` is for one of a list, `on in $from..=$to` between two, `!in` for none of it, and a `fn` of the file may be asked: `fn late(due: date, on: date) -> bool = due < on`,
  `where late(due, $today)`.
- **One of a few texts** is written so, and anything else is a mistake, wherever it is given or asked about. `Job.state` is the type
  that column has, for whatever else holds one, and a request that asks for one is held to it:

  ```
  table Job { fault: text  state: "new" | "agreed" | "done" = "new" }
  query board(only: Job.state?) -> [Job] { from Job  where $only ? state == $only : state != "done" }
  change finish(id: int) -> bool { update Job { state = "done" } where id == $id && state == "agreed" }
  ```

  A few that more than one place holds have a name, in any language here, and whoever imports the file has it too:
  `type Role = "owner" | "nurse" | "vet"`, then `role: Role = "vet"` and `query staff(role: Role?) -> …`.
- A column may be a [`date` or a `time`](#days-and-times), and start from what the clock says: `added: date = today()`.
- In a query, and in what a change does to a row, **a name is a column, and `$name` is what was passed in**: `where state == $state if $state`,
  `{ left = left - $by }`, `add Line { order = $id }`. It is so always, so nobody has to know what columns there are, and what is passed in and never asked for is a mistake. Of a list
  that is here already, on a page, in a rule or in a flow, each is **`it`**, as in Kotlin, and every other name is what stands around: `count(orders where it.state == state)`.
  Those of a list for which something holds are a list again, `let late = loans where it.due < today()`, and in an `each` one goes by the name it has there: `each l in loans where l.late { … }`.
- A column that may be missing is held to a value with `==` and `!=` as any other: two that are missing are the same. `starts + minutes * 1m`
  is a time as long after another as a column says, and `round`, `min` and `max` work in a query too. What a row points at may be missing, and
  then has nothing in any column: `where pen.id == $which` leaves it out.
- One value of all the rows is the query's last word: `query owed() -> int { from Order  where !paid  sum(total) }`, or `count()`, or `max(total)` and
  `min(placed)`, which are `-> int?` and `-> time?`, as there may be no row.
- `count(lines)` and `sum(lines.cost)` are of the rows that point here:
  `query worn() -> [Worn] { from Part  let sold = sum(lines.cost)  sort sum(lines.cost) desc }`. A query that answers with `Part?` gives the
  first there is. They may be some of the rows, and go through a list to its lists: `sum(orders.total where sent && total > 100)`,
  `count(orders where !sent)`, `sum(orders.lines.count)`. `max(lines.cost)` and `min(lines.cost)` go the same way, and may be missing. In a `where` a bare name is the row's own. The rows themselves, but only some:
  `let open = tasks where !done`, on the line of that `let`; a `where` on a line of its own, or after anything else, is of the query's own rows.
- **Rows in groups** are one row of the answer each, with what is worked out of them all:

  ```
  type Month { month: text  jobs: int  total: int  mean: number }

  query takings(year: int) -> [Month] {
    from Job
    where paid
    where year(paid) == $year
    group month = format(paid, "YYYY-MM")
    let jobs = count()
    let total = sum(cost)
    let mean = total / jobs
    where total > 0
    sort month desc
  }
  ```
  `count()`, `sum(cost)`, `min(cost)` and `max(cost)` are of the group, and a `where` that names one, or a `let` of one, is of the groups.
  They may be of some of its rows: `count(where paid)`, `sum(cost where paid)`. `group part_id` is by a column of that name, and
  `group part_id, month = month_start(made)` by both. They come in the order of what they are grouped by, unless `sort` says another.
- **A list of one thing of each**: `let tagList = tags.name` is a `[text]`. **And what a row it points at has worked out**:
  `let author.following = count(author.followers where who.id == $me) > 0`, where `author` is answered with a type that has a `following`.
- **How many there are in all**, beside a `limit`, is `total(articles(…))`, of the same call: what it is given for its `limit` and `skip` is left out.
- **What a `let` worked out** goes by its name in a `where` or a `sort` after it: `let sold = sum(lines.cost)  where sold > 100  sort sold desc`.
- **What goes by the same name** is said once: `add Person { email  name  lead = true }` is `email = $email` and `name = $name`. It is so in an
  `update`, and in what is made of a `type`, `Charge { order = id  cents }`, where there is no row and so no `$`.
  **All of a record** goes in at once with `...`: `add Car { ...$car  dealer = $dealer }` has a value for each column that `car` has a field for, and what stands
  beside it wins.
- **What a `where` asks for is there** for the lines after it: past `where paid`, `paid` is a `date` and no longer a `date?`, in what is answered too.
  A column with nothing in it is neither less nor more than anything, adds nothing to a `sum`, and as a `bool?` does not hold.
- **A code that nobody else has**, for a link in a letter, is `uuid()`: `code: text = uuid() unique`, or in a change or a route.
- `page: int = 1` is what one is when it is not given, in a `query`, a `change`, a `fn`, a `view` and what a route asks.
- **What several have in common is written once.** Columns that tables share are `columns`, fields that types share are taken from another type or from the same `columns`, and a query may
  go on `from` another, with all it asks for:

  ```
  columns Stamps { made: time = now()  changed: time? }
  table Article { ...Stamps  title: text  body: text  author: Person  out: bool = false }

  type Card { id: int  title: text  by: text }
  type Whole { ...Card  body: text }

  query published(like: text?) -> [Card] {
    from Article
    where out
    where contains(title, $like) if $like
    let by = author.name
    sort made desc
  }
  query latest() -> [Card] { from published()  limit 5 }
  query theirs(who: int) -> [Card] { from published()  where author.id == $who  sort title }
  query how_many(like: text) -> int { from published($like)  count() }
  ```

  It is one question to the database, as if it had been written out. A `sort` stands in place of the one before, and what is worked out there and not used here is
  not asked.
- An app's tables may be spread over files. With `import "rooms.model.bs"` a table here may point at one of there, and a query or a change here be
  of it: `table Key { room: Room }`. What columns there are is said where the table is.
- `format(day, "YYYY-MM")` spells a day or a time in a query as it does [anywhere else](#days-and-times).

**When a model changes**, tables, columns and indexes that are new are made. Anything that could lose something is said in the model:

```
table Person renamed_from Customer {
  full: text from "{first} {last}"      // worked out from the rest of the row, for the rows already there
  mail: text unique renamed_from email           // the same column by another name
  drop first: text                      // what is in it is given up
  drop last: text
}

drop Fax
```

These lines may stay as long as you like: where there is nothing left to do they do nothing, so a new database, last month's and
today's all end up the same. A table or column the model does not mention is left alone. What only a person can decide (a column of
another type, a new one with nothing to put in it, two rows with the same in what is now `unique`) stops the start and says so.
`unprepared()` answers with the SQL that `prepare()` would run, to read before you ship.

A program of before a rename or a `drop` cannot use the database after it. With two versions running at once, add the new column in one release
and drop the old in the next. Nothing goes back by itself: take a copy first.

## Flows

What happens by itself. A flow starts where something arrives, and takes a step for each arrow. This is some of
[`flows.flow.bs`](examples/workshop/flows.flow.bs) in the workshop:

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

| | starts `from` | goes to |
|---|---|---|
| this app | `queue "stock"`, `topic "paid"`, `every 1h`, `every day at 7:30`, `every monday at 8:00` or `every month at 6:00`, on its first day | `to queue "stock" with line after 10m`, `to topic "paid"` |
| files | `files "inbox"` | `to files "outbox/{by}"` |
| Kafka | `kafka "orders-in"` | `to kafka "orders-out" with order key=order.code` |
| Amazon SQS | `sqs "jobs"` | `to sqs "jobs"`, and `.fifo` queues by `key` |
| another program | | `to http "https://…"` |

Between them: `let`, `require` for what the rest cannot do without, `if`, `each`, `do` for a change or a Blood function that
reaches outside, and `log`. A flow sends as often as it likes, and goes on after. What it sends is what arrived, unless it says
`with` something else, and what follows it by name are headers. `each`, `if`, `else` and `when` have their steps in braces, or an arrow and one line of them. `bs language flow` prints all of it.

**Steps that several flows take** are a flow that starts nowhere and takes something by name. It is called as anything else that changes something is, from a flow or a route
of any file that imports it, and is part of the same transaction:

```
flow tell(who: int, say: text)
  -> require it = person(who)
  -> to files "letters/{it.email}" with say

flow receipt from topic "paid" as id: int
  -> require order = order(id)
  -> do tell(order.who, "Order {id} is paid.")
```

**What Camel and Spring Integration have names for**, as steps of a flow:

| | |
|---|---|
| message filter, content-based router, splitter | `require`, `if`, `each` |
| content enricher | `let` and `require`, from a query, a rule or a function of your own |
| aggregator | `batch 20 or 10m by order.city as orders`: what follows has them all, as a list |
| idempotent consumer | `once by payment.reference for 90d`: for what may come twice, as from Kafka and SQS |
| publish and subscribe, wire tap | `topic`, which each flow that reads it has for itself, and sending anywhere on the way |
| transactional outbox | everything sent: it goes if what the flow did is kept, and only then |
| dead letter channel, redelivery | `catch -> …` and `retry 5 after 1m`, each time after twice as long |
| correlation identifier | `message.correlation`, shared by all that came of one thing arriving |
| delayer, polling consumer | `to queue … after 10m`, `every 1h` |

A message of a batch is in the database until the rest have come, and a key is known for as long as you say, so neither is lost with a
worker. There is no circuit breaker, throttle or resequencer yet.

An app may be flows and nothing else: `background.flow.run()` goes on, and `background.flow.once()` handles what is waiting and returns. Or a `route` file
imports them, and they run beside its pages.

**What it promises.** Everything goes through a table in the app's own database. A message is handled in one transaction with
the changes it makes *and the messages it sends*: the outbox pattern, with no way to send around it. So:

- a crash or an error half way leaves nothing behind, and the message is tried again, waiting twice as long each time, until
  `retry` gives it up to `catch`, which knows what the flow began with, and why: `catch why -> log "{id}: {why}"`;
- what leaves the app is sent **at least once**, under an id that stays the same (`Idempotency-Key` over HTTP,
  `bs-message-id` in Kafka and SQS). A BloodScript app that reads it from Kafka or SQS drops the second by itself;
  over HTTP, and for any other receiver, that is the receiver's to do;
- `every day at 7:30` is by the clock in UTC, and once for all the app's workers. When none was up at the time it is done as soon as one is; an
  app that is put up for the first time waits for the next.
- `message.correlation` follows everything that came of one thing arriving, across queues, Kafka, SQS and HTTP, and
  `header("name")` reads what came with it. A caller may start it with `X-Correlation-Id`.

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

Several processes may share the work, on Postgres or on
one machine's SQLite file.

## Resources

Data under one name, wherever it is kept: in the app's own database, with somebody else behind an API, or in another database. This is
`orders.resource.bs`, from [`examples/store`](examples/store), where an order is the shop's and its payment is the bank's:

```
import "shop.model.bs"
import "store.config.bs"

source bank at config.payments_url key config.payments_key

type Payment { order: int  cents: int  settled: bool }

resource orders of Full {
  read  orders_of(who: int, state: text?) -> [Brief]  from orders(who, state)
  read  order_of(id: int, who: int) -> Full?          from order(id, who)
  read  payment(id: int) -> Payment?                  from bank.get "/charges/{id}"
}
```

**In an API it is one line**, in place of three routes and their checks:

```
api "/v1" auth {
  serve orders at "/orders" who=me.id
}
```

```
GET /v1/orders?state=paid      their orders
GET /v1/orders/1               one of them, or a 404 when it is somebody else's
GET /v1/orders/1/payment       what the bank says of it, once the order is known to be theirs
```

A file that imports a resource has functions with types, and cannot tell where each comes from. So a table can become an API later, or an API a table,
and no route or flow is touched.

### What a call is from

| | |
|---|---|
| `read customer` | the function of that name, as it is |
| `… from person(id)` | a query, a change, a rule, a function of Blood, or a value made of several |
| `… from bank.get "/cards/{id}"` | an API, by `get`, `post`, `put`, `patch` or `delete` |
| `… from old "SELECT … WHERE customer = {id}"` | another database, which is only read |
| `… from bank.get "/cards/{id}" cache 1h` | an API, asked once an hour for each address |

Several places at once are a record like any other:

```
source old                                 // no address: a database that `main` provides by this name

resource customers of Customer {
  read   customer(id: int) -> Customer?    from customer_by(id)
  read   card(id: int) -> Card?            from bank.get "/customers/{id}/card" cache 1h
  read   past(id: int) -> [Invoice]        from old "SELECT id, cents, paid FROM invoice WHERE customer = {id}"
  read   whole(id: int) -> Whole?          from Whole { who = customer(id)  card = card(id)  past = past(id) }
  change rename(id: int, name: text)       from set_name(id, name)
}
```

With an API, what is in the path goes there. The rest of a `read` goes after a `?`, and of any other in a body of JSON; what is missing is left
out. Of a database, columns are read by their names, and `{id}` is always a value and never part of the SQL. Either answer is held to its type,
and what it has besides is left. A 404, or no row, is what may be missing, being missing.

### Served

| | | |
|---|---|---|
| `read` that answers a list | `GET /orders` | |
| `read` of one | `GET /orders/{id}` | 404 when there is none |
| any other `read` with that `id` | `GET /orders/{id}/payment` | |
| `add` | `POST /orders` | 201 and the new one |
| `change` | `PATCH /orders/{id}` | the one, as it is then |
| `delete` | `DELETE /orders/{id}` | 204 |
| `do` | `POST /orders/{id}/send-off` | |

Everything about one asks for the one first. What is given on the line, `who=me.id`, is not asked of anybody, and holds each to their own: a call
that neither takes it nor is about one that does would open what is somebody else's, so it stops the build, and so does one that takes a `who: int` that is not given. `allow staff` says who may, as on any
route. A route written out for the same address stands in place of the one served, and `bs expand api.route.bs` shows them all.

### Asking somebody else

- **They are never asked while a transaction is open.** Where one needs an answer it does not have, all it did is undone, they are asked, and it starts
  again with the answer. So a handler that asks them does its own part more than once, which shows nowhere but in a function of your own or a `log` before it.
- **What a flow was answered is kept**, for thirty days, with the message it was asked for. When a later step fails and the flow is tried again they are
  not asked again: one charge, however often what follows it fails. Should the app die between their answer and keeping it, or they take over a minute,
  they are asked again with the same `Idempotency-Key`, and it is theirs to know it.
- **What is asked again is what was asked before.** When a price has changed since, they may have done it at the old one, so it is not asked at the
  new one: the message is given up, to `catch`, for a person to look at.
- **What changes something at an API is asked from a flow.** A request that charged a card and then failed could not take it back, so one is refused there, with the way
  out: send to a `queue`. A `read` may be anywhere a query may.
- **`cache`** has all of the app's copies share an answer. A 404 is not kept, and a change at the same source forgets all that is kept of it.
- **Whoever is away** is asked again as the flow's `retry` says. What they refuse, any 4xx but 408, 425 and 429, is given up at once, to `catch`.

Where a source is and what lets the app in there are [told from outside](#told-from-outside): a key is a `secret`, and never written in a file. An
address may be written out. Another database is opened around the app's own, and given its name:

```
provide { sql.sqlite.Open("old.db", …) } {
  provide { bs.base.As("old") } {
    provide { sql.pg.Pooled(pool) } { api.route.run(port, cores)? }
  }
}
```

A third is `bs.base.Also("ledger")` in the same way. A key goes as `Authorization: Bearer …`, or in a header of theirs: `key config.rates_key as "X-Api-Key"`.

## Told from outside

What is another on your desk than where the app runs, an address, a port, a key, stands in a `.config.bs`. This is
[`examples/store/store.config.bs`](examples/store/store.config.bs):

```
config {
  port: int = 8080
  database: text = "app.db"

  payments_url: url = "http://localhost:9000/v1"
  payments_key: secret

  // Who runs it, made the first time it does.
  lead: text?
  password: secret?
}

for production { payments_url = "https://payments.example/v1" }
```

A file that imports it has all of it as one value, `config`, with a type for each: `at config.payments_url`, `if config.env == "production"`,
`to files config.letters`. In Blood it is `store.config.config()`, over a service that `main` provides:

```
let config = store.config.load()?
provide { store.config.With(config.clone()), sql.sqlite.Open(config.database, …) } { api.route.run(config.port.to_u16(), cores)? }
```

- **Each is also a variable** of its own name, `PAYMENTS_KEY`, which goes before what the file has. `APP_ENV=production` says where the app runs, and it is `dev`
  when nobody says. There, and only there, a file `.env` with `NAME=value` on its lines is read as well.
- **An app that lacks anything does not start**, and says all of it at once: what is not set, and what cannot be read as what it is.
  ```
  this cannot start as `production`:
    PORT is `x`, and `port` is an int
    PAYMENTS_KEY is not set: `payments_key` is a secret, and has no value in store.config.bs
  ```
- **A `secret` is never in the file**: `bs check` refuses one that has a value there. Nor does it leave the app, in an answer, a page, a message or a log. What
  a variable had in it is told when it cannot be read, but never a secret's. An address with a password in it, as a database's often has, is a `secret` too.
- **What is on your desk stays there.** A `url` that is `http://localhost` when nobody says otherwise is refused anywhere but in `dev`, unless the file says it for that place.
- **The types** are `text`, `url`, `int`, `number`, `bool`, `date`, `secret`, one of a few texts, `"quiet" | "loud"`, and a list of texts or whole numbers, `[text]` `[int]`, told with commas. One that may be missing
  is `url?`.
- **Some names are taken**: `home`, `path`, `user`, `shell`, `lang`, `editor` and a few like them are variables that most machines have already, so a setting is not called that.
- **`bs config store.config.bs .`** writes `.env.example`, with a line for each.
- **A test** says what it needs: `provide { store.config.With(store.config.of([("PAYMENTS_KEY", "k")])?) }`.

## Bloodwork

The framework: what an app on the web is mostly made of, in a line each, in files such as `api.route.bs`. This is from
[`examples/store`](examples/store), which is an API and nothing else:

```
auth me = person {
  login "/sign-in" find by_email
  logout "/sign-out"
  home "/v1/orders"
}
api_keys "/v1/keys" auth

api "/v1" auth {
  get  "/products"    (like: text?, under: int?, page: int?) public -> products(like ?? "", under, page ?? 1)
  get  "/orders/{id: int}" -> order(id, me.id)
  post "/products"    (sku: text, name: text, price: int) allow staff {
    check sku: !product(sku) else "There is a product with that number."
    check price: price > 0 else "A price is in cents, from 1."
    created do list(sku, name, price)
  }
  post "/deliveries"  (crates: [Crate]) allow staff -> do receive_stock(crates)
}
```

| | |
|---|---|
| `page "/bench" "The bench" auth -> Bench jobs=board("")` | a view at an address |
| `form "/" "Book a repair" (name: text, …) public -> Book { … }` | a page that asks, and what is done with what was typed |
| `post "/jobs/{id: int}/done" auth { … }` | what a button does |
| `api "/v1" auth { get … post … }` | data for other programs, as JSON |
| `serve orders at "/orders" who=me.id` | in an `api`, all that a [resource](#resources) has |
| `auth me = person { login "/sign-in" find by_email  logout "/sign-out"  home "/" }` | a session, the page that asks for it, and signing out |
| `auth me = person { login "/sign-in" }` | the same, where the form for signing in is your own |
| `api_keys "/v1/keys" auth` | keys for programs, which act as whoever made them |
| `form … (photo: image) …`, `post … (papers: [file]) …` | what somebody [sends from their own disk](#files-that-are-sent) |
| `files "public" at "/assets"`, `style "/assets/site.css"` | files as they are, and the style sheet of every page |

`page "/old" "Old" public redirect "/new"` shows nothing, and only sends whoever comes on, and so may one that shows something else, `page "/in" "Sign in" public redirect "/" if me != none -> SignIn`.
A `page` has no braces: what it needs stands on its line before the arrow, `let y = of ?? year(today()) -> Year y=y`. In the braces of the others go `check`, `limit`, `let`, `require`, `if`, `when`, `each`, `do`, `to`, `log`, and at the end `reply`, `created`, `redirect` or
`not_found`; one that might end without an answer is an error, and so is a `get` or a `page` that changes something. `require found = order(id)`,
in the braces or on the line itself, is not found when there is no such order, and a `reply` of something that is missing is a 404. A `require` may name what is always there as well, `require total = count(orders)`. Checks that stand together are all tried, and
all that is wrong is told at once; one that goes by what another found, `check code: bill.open` after `check bill: bill else …`, waits for it.

`bs language route` prints all of it, with what each word is written as, which `bs expand` shows for a file of yours. For words of your own, save
that as `route.lang.bs` beside your files and change it: the nearest one is used.

**What goes from one file to another is held to it.** Once every file is right by itself, `bs check`, `build` and `run` look at them together: an address in an
`href`, an `action` or a `redirect` that no route answers, or only for another method; a name that a form sends and nothing asks for, or that is asked
for and not sent; a queue nobody takes from; a flow that takes something else than what is sent.

```
site.page.bs:58:31: `/pitches/{id}` asks for no `fone`; did you mean phone?
front.route.bs:26:7: nothing answers at `/thank`; did you mean /thanks?
```

Addresses that something else answers, a proxy or Blood of your own, are said once: `external "/blog"`. `bs check a.page.bs a.route.bs` does this for some files
alone. The [compiler that reads `.bs` itself](#direct) goes a file at a time, and does not.

**What an API answers.** 200, or 201 for `created`, or what `status` says; 204 for a call that does something and has nothing to tell, with no `reply`, and 404 for something that
is not there, or that a change on the line itself did not do, `-> do pay(id)`. What is wrong comes as JSON, each `check` by the name that was asked with:

```
422 {"errors":{"sku":["There is a product with that number."],"price":["A price is in cents, from 1."]}}
404 {"errors":{"article":["not found"]}}
401 {"errors":{"token":["Sign in first."]}}
```

A status of its own is said with it: `check sku: !part(sku) else "is taken" status 409`. What is not found goes by the name after its `require`, and
what is wrong with the request and no part of it, as an `id` that is no number, by `request`.

Whatever says it takes `text/html`, as a browser does, is told in words instead.

**An API that screens and other programs use.** All of this is one call of [Conduit](examples/conduit)'s, whose API somebody else wrote down first:

```
api "/api" cors auth else "is missing" {
  post "/users/login" (email: text = "", password: text = "") in user public {
    limit 20 per 10m by email
    let it = by_email(email)
    check credentials: matches(password, it?.secret) else "invalid" status 401
    require it
    login it.id as token
    reply user(it, token)
  }
  put "/user" (bio: text?, tags: [text] = []) in user { … sent.bio ? bio : me.bio … }
}
```

- `in user` is where in the JSON it all stands: `{"user": {"email": …}}`.
- `cors` lets a page of another site ask, with a token and never with a cookie.
- `else "is missing"` after `auth` is what whoever has not signed in is told, at `token`.
- `login it.id as token` starts a session with no cookie: `Authorization: Bearer …`, or `Token …`, is then whoever it was given to, for as long as a session lasts. `token()` is the one
  that came with the request, and `logout` ends it.
- `sent.bio` is whether it was sent at all: what is left out stays as it was, and what is sent as `null` is taken away.

**What calls have in common is said once.** An `api` may stand in another: its address goes on from there, and it is for whom that one is, needs what that one needs, and has its
`cors`, unless it says another. What an address holds is typed where it stands, and is there for all that is inside:

```
base v1 = "/v1" cors auth                             // in auth.route.bs, for every file that imports it

api "/shops" extends v1 {
  get -> shops(me.id)
  api "/{id: int}" require shop = shop(id, me.id) {       // not found, for all of these, when it is not theirs
    get -> shop
    get "/orders" (page: int = 1) -> orders(shop.id, page)
    api "/desk" allow staff { post "/close" -> do close(shop.id) }
  }
}
```

What stands at the address itself says none, `get -> shop`, and so does an `api` that only has something in common, `api allow staff { … }`.
`bs expand` writes them out, each with all that holds for it.

**A program signs in with a key.** `post "/v1/keys"` with a `name`, by somebody signed in, makes one and tells it that once: the database has
only its hash. `Authorization: Bearer key_…` is then whoever made it, with all they may do, making keys included, until
`delete "/v1/keys/ID"`. A key that is not one is a 401, whatever cookie is beside it.

**Services of an app's own.** What reaches outside in the app's own way, a mailer or a till, is a service in Blood:

```
pub shareable service Mailer { fn send(to: str, say: str) -> bool; }        // post.blood

pub fn tell(to: str, say: str) needs { Mailer } fails { bs.route.Failed } { … }
```

Whoever calls it says what it needs, and nothing else does:

```
use tell(to: text, say: text) from "post.tell" needs "post.Mailer" fails    // background.flow.bs

flow receipt from topic "paid" as id: int
  -> require order = order_buyer(id)
  -> do tell(order.by.email, "Order {id} is paid.")
```

The need goes up through every file that has this one, to the app's `run`. `main` provides it one way, and does not compile without:

```
provide { …, post.Folder("receipts") } { … api.route.run(port, cores)? }
```

A test provides another, which keeps the letters to be read: [`examples/store/background_tests.blood`](examples/store/background_tests.blood), run with
`bs test`. One that `fails` is tried again as the rest of its flow is; one that always answers leaves that out,
`use rate(of: text) -> number? from "post.rate" needs "post.Rates"`. Either takes several services, with commas between. What a request asks of
somebody far away, others wait for: hand it to a `queue`, and let a flow do it.

**An app stands in as many files as it likes.** A file imports another, and what is in that one is part of the app too, its
pages, its API and its flows, whatever it imports itself included:

```
import "auth.route.bs"     // the session, which every file imports that says who may use what is in it
import "bench.route.bs"
import "api.route.bs"
import "flows.flow.bs"
```

`run` of the first is then the whole app. Files are held to each other as the lines of one are: two that take the same address
or queue are a mistake, and so is one, however far down, that people can ask and that does not say who may. What waits for a flow
waits for it by its file and its name, so let that be handled before you move the flow to another.
[`examples/workshop`](examples/workshop) is a whole app of such files: bookings, quotes, parts, staff, an API and its flows.

**A form that is not right** comes back as it was typed. A `check` names what was asked and says what is wrong when it does not hold:

```
form "/" "Write to us" (name: text, order: int, message: text, phone: text?) public -> ContactForm action="/" {
  check name: len(trim(name)) > 0 else "Say who you are."
  check order: order > 0 else "Order numbers start at 1."
  to queue "sent" with do contact_save(name, order, message, phone)
  redirect "/thanks"
}
```

The page is given `values` and `errors` beside what the line gives it: `values.name` is what was typed and `errors.name` what is wrong with it, if
anything. It takes them as `fields`, `view ContactForm(action: text, values: fields, errors: fields)`: whatever name is asked of one is there, as a
`text?`, and one that no form of the page asks for is a mistake, in whatever view of it that is drawn. All checks that stand
together are tried, those of one field until one fails, and after `check phone: phone else "…"` the phone is there.
One that asks a set of `rules` may leave the words to them: `check on: may_book(on, me.staff)` tells the `because` of the rule that said no.
A change that says whether it did anything is a check too, and one that fails after something was done undoes that:

```
form "/events/{id: int}" "{event.title}" (name: text, many: int) public
  require event = event(id) -> Buy event=event {
  check name: len(trim(name)) > 0 else "Who is it?"
  do join(id, name)
  check many: do take(id, many) else "There are not so many left."      // nobody has joined then
  redirect "/events/{id}"
}
```

What the address names is there for the page, for what is typed again and for what is wrong with it. A page with one button and nothing to fill in takes
`errors: fields` alone, and draws `errors.id`. [`examples/desk`](examples/desk) has several such forms.

**Who may use what** is part of the line. Once a file has an `auth`, or imports one, everything in it says who may use it, or it does not
compile:

```
auth me = person { login "/sign-in" }               // person(id: int) -> Person? is a query of the app's own

page "/inbox" "Inbox" auth -> Inbox me=me rows=contact_all()

form "/people" "People" (email: text, name: text, password: text) allow lead -> People me=me rows=people() {
  check email: !by_email(email) else "Somebody here has that address."
  check password: len(password) > 7 else "At least eight characters."
  do hire(email, name, false, hash(password))
  redirect "/people"
}

form "/sign-in" "Sign in" (email: text, password: text) public -> SignIn {
  limit 10 per 15m by email on password else "That is too many tries. Wait a quarter of an hour, and try again."
  let found = by_email(email)
  check password: matches(password, found?.secret) else "That is not the address and password of anybody here."
  check password: found else "That is not the address and password of anybody here."
  login found.id
  redirect "/inbox"
}

post "/sign-out" public { logout  redirect "/sign-in" }     // or `logout everywhere`
```

| | |
|---|---|
| `public` | whoever comes, signed in or not |
| `auth` | whoever has signed in. Others are sent to sign in, or told so with a 401 when it is no person asking for a page |
| `allow staff`, `allow baker \|\| driver` | of those, the ones who are that. Others get a 403 |
| `allow staff \|\| article.author.id == me.id` | or of whom something holds |

A name by itself after `allow` is who one is: a column of the people that is a `bool`, `staff: bool`, or one of what their `role` may be,
`role: "baker" | "driver"`. It is never what goes by that name in the call, which whoever asks may fill in, and one that nobody can be does not compile.

`allow` and `require` stand together and are asked in turn, so one may ask about what the other found:

```
api "/articles/{id: int}" auth require article = article(id) {
  get public -> article
  api allow article.author.id == me.id else "Only its author may." {
    put (title: text) -> do rename(article.id, title)
    delete -> do drop(article.id)
  }
}
```

An `api` in another adds to what is asked there, and `public` ends it. What asks about `me` alone is asked before anything of the
request is read. Where even that there is one is nobody's business, ask by `require mine = order(id, me.id)`: somebody else's is then not
there. `allow me.firm`, of what may be missing, lets in whoever has one, and from there on it is there.
There is one `auth` in an app. Two kinds of people are one table, with a `role: "guest" | "staff"`.

A column of the type `secret` holds what is kept of a password: `hash(password)` makes one (Argon2id, as other programs write it), and
`matches` holds a password to it, taking as long when there is none. Both are slow on purpose, and are worked out with no
transaction open, so people who sign in keep nobody else's changes waiting: what the handler did up to there is undone, and it runs again with the answer. Nothing else can be done with it. A page that draws one, or a `reply`, `to` or
`log` with one anywhere inside what it is given, does not compile. Blood code sees it as a `str`, and has to mind it itself.

#### Files that are sent

```bs
form "/cars/{stock}/photos" "Photographs" (photos: [image]) allow desk require it = car(stock) -> Photos it=it {
  check photos: count(photos) <= 10 else "Ten at once are enough."
  each p in photos {
    let large = do store(resize(p, 1600), "photos")
    let small = do store(resize(p, 480), "photos")
    let new = do show(it.id, large, small)
  }
  redirect "/cars/{stock}/photos"
}
files "photos" at "/photos"
```

An `image` is a JPEG, PNG, WebP or GIF by what is in it, whatever it is called; a `file` is anything. `do store(photo, "photos")` keeps it in that folder and
answers what it is called there, `eeab….jpg`, which is a text for a column. That name is made from what is in the file, so the same one twice is kept once, and nothing
that somebody typed is part of a path. The folder is written out, with at most an id in it. `photo.name` is what its owner called it and `photo.size` its bytes, for a `check` or to show.

The form says `method="post" enctype="multipart/form-data"` and has an `input type="file" name="photos" multiple`; `bs check` says so when it does not. A program sends the same,
`curl -F photos=@front.jpg`. One file is 10 MB at most and all of a request 32 MB; every other route goes on taking no more than 1 MB. What a browser would run, as HTML or SVG, is kept
as `.bin`. Deleting the row leaves the file, since another row may have the same one.

**An `image` says no more where it was taken.** What a phone wrote in it is gone before the route sees it: the place, the time, the phone, its small copy, and the film some set behind it.
The picture itself is not touched, and how it is to be turned and what its colours mean stay. A `file` is kept to the byte, so ask for an `image` where one is meant.

`resize(photo, 480)` is the picture with no side longer than 480 points, upright: a JPEG, or a PNG where it can be seen through. One that is no larger is as it was, and a GIF that moves
stands still once it is made smaller. It is worked out by Blood's own package `image`, which `bs check` has you add to `package.blood`, with no transaction open and apart from
other requests, as many at a time as half of what `run` works on at once. Ten photographs of 12 million points in two sizes each took 1.6 s, while pages went on being answered in 1 ms. A picture has at most 50 million points.

`limit` counts how often this is asked, in a `get` as well, `by` what somebody says or is (`by me.id`), or without `by` all of them together. Past that the
answer is a 429 with `Retry-After`, on the form when there is one, and nothing after the `limit` is done. Whoever is signed in there is counted
anew. Whatever uses `matches` has to have one. The count is by address and not by where they are, so somebody who knows an address can
keep its owner from signing in while they go on; whoever is in already stays in.

The browser has a random token and the database only its hash. Behind a proxy that says `X-Forwarded-Proto: https` the cookie is
`__Host-` and `Secure`. Files under `serve` are public. [`examples/desk`](examples/desk) does all of this.

## Pages

```
type Vehicle { id: int  title: text  priceCents: int  note: text? }

use money(cents: int) -> text from "shop.money"      // a function in ordinary Blood

view Listing(vehicle: Vehicle, saved: bool, onSave: action?) {
  article id="v-{vehicle.id}" {
    h1 { = vehicle.title }
    p class="price" { = money(vehicle.priceCents) }
    if vehicle.note { p { = vehicle.note } }         // inside, `note` is no longer optional
    button aria-pressed=saved onClick=onSave { = saved ? "Saved" : "Save" }
  }
}
```

`note?.text` reads on from what may be missing, and may then be missing itself.
`= value` draws a value and `"text {value}"` a text. `if`/`else`, `when`, `each item, i in list where item.paid by key`, with an `else { … }` for when there is none, `each n in 1..rows + 1` for so many times,
`let first = rows.name` for what stands after it in the same block, `slot` (the block a view was given) and `fn` are the rest of it, and `style.background-color=…` writes one property of a style; `bs language` prints the whole language, and
[`examples/listing.page.bs`](examples/listing.page.bs) uses all of it. Types are `text`, `int`, `number`, `bool`, `date`, `time`, `action`,
`[T]`, `T?` and the ones a page declares or imports. The functions built in are `len` (of a text), `count` (of a list), `trim`, `lower` and `upper` (in a query, of the letters A to Z), `contains(text, part)`,
`starts_with`, `join`, `split`, `fixed`, `group`, `round`, `floor`, `ceil`, `min`, `max`, `avg` and `sum`, and
those of [days and times](#days-and-times). `round(cents * 15 / 100)` is an `int` again, a half going away from nothing. `sum(lines.cost)` and `count(jobs where it.paid)` are
of any list, as are `first(jobs where it.paid)`, which may be missing, `max(jobs.cost)` and `min(jobs.cost where it.paid)`, which may be as well, and `join(jobs.title, ", ")`; `[a, b]` is one that is written out.
After `if x && x > 3`, or on the other side of `!x ||`, a value that may be missing is there. An attribute goes by HTML's own name, `for`, `colspan`, `tabindex`, `datetime`. What a `select` or a `textarea` holds is its
`value`, as in React, or say `option value="2" selected=(many == 2)` and `textarea { = about }`.
Lines and spaces stay as they are in a `pre`, and there alone.
What a browser would let be is a mistake here: an attribute the element has not got, `img scr=…`, a style there is none of, and an element where it cannot
stand, as a `ul` in a `p` or a link in a link. `data-…` and `aria-…` are yours.

**All of HTML is there**: each element of the standard and its attributes, SVG and MathML with it. [A test](test/html5.test.mjs) goes through every one.
A view may be a whole page, head and all, and other views stand in it:

```
view Site(title: text, about: text) {
  html lang="en" {
    head {
      meta charset="utf-8"
      title { = title }
      meta name="description" content=about
      link rel="icon" href="/favicon.svg"
      style { """
        body { margin: 0 }
      """ }
    }
    body { slot }
  }
}

view Shop(name: text) {
  Site title=name about="Bikes, and who mends them" {
    h1 { = name }
    dialog id="ask" closedby="any" { p { "We are open until six." } }
    button commandfor="ask" command="show-modal" { "When are you open?" }
    price-tag amount=20 { "20" }                     // a custom element, by its own name
  }
}
```

- **In an app** such a page is sent as it is, with the title of its address if it says none, and with the app's `style`. A page without an `html` is put in one, as before.
- **A text over several lines** stands between `"""`, in any language here. Nothing in it is read as anything else, so its `{` needs no `\`.
- **A `script`, a `style` and an `onclick="…"` are written out.** A value in one is a mistake, so nobody's text is ever run. It goes in a `data-…`, or as JSON in a `script type="application/json" { = json }`.
- **A `slot`** is where a view draws its block. In a `template`, or with a name, it is HTML's.
- **React** is given no head, script, template or custom element to draw again: a view with one is the server's alone.

```sh
node bs.mjs build examples/listing.page.bs --with examples/shop.blood --native
dist/listing/listing Listing < examples/listing.json      # the native binary
```

A page of a `route` file is HTML alone. The last two lines build one as WebAssembly too, with a React twin that takes the HTML
over in the browser, for a host in JavaScript: `host.mjs` loads it. A test holds the two to each other byte for byte.

### In mistri

[`integrations/mistri/room.page.bs`](integrations/mistri/room.page.bs) is [mistri](https://github.com/rbaljinder/mistri)'s public room (`PublicRoom.tsx`), which draws every list and
record a signed-out visitor is sent. `integrations/mistri/hook.mjs` has a built mistri use it, with no change to mistri. On the
Forecourt fixture all 60 vehicles, the Vehicles list and the Dealers list come out the same, byte for byte.

| Forecourt, median | React | BloodScript |
|---|---|---|
| drawing a vehicle | 0.21 ms | 0.05 ms |
| drawing the list | 1.05 ms | 0.38 ms |
| the whole request, a vehicle | 50.7 ms | 51.8 ms |
| the whole request, the list | 43.1 ms | 42.1 ms |

**Drawing is not what a visitor waits for**: it is under 3% of the request, and the difference is lost in the noise. The
rest is mistri's own work around the page: reading, the row policy, and the data the client starts from.

## A whole app, served by Rakt

A `.app.bs` file is an app for the people of a business: its tables, who may do what, what is done to a record, its lists and its pages.
Rakt serves it, as one program over SQLite or PostgreSQL, with the screens, forms, search and rules of all of it.

> **Rakt is not open yet**, nor is rakt.dev, so what this section shows cannot be run outside of it for now.

[`examples/tick/tick.app.bs`](examples/tick/tick.app.bs) is all of one:

```
app "Tick" { logo "list-checks"  theme workshop accent="#0f766e"  autosave }

table Task {
  name: text
  completed: bool = false
  due_on: date?
  position: number?

  let is_overdue = due_on < today() && !completed
  allow public to edit, delete
  form name, due_on

  action complete if !completed { completed = true }
  action reopen if completed { completed = false }
}

list tasks of Task quick_add open=modal {
  show name, completed, due_on
  checklist name done=completed under=due_on
  order position
  tab open = !completed
  tab overdue = is_overdue sort due_on
  tab done = completed
}
```

An action may ask for something, go from one state to another, add to other tables and say what was done. All of it is one transaction,
and whoever did something else to the record meanwhile is not written over ([`examples/repairs`](examples/repairs/repairs.app.bs)):

```
action schedule "Schedule visit" (technician: Technician, visit_on: date) from "reported" to "scheduled" {
  check visit_on: $visit_on >= today() else "A visit is booked for today or a day still to come."
  technician = $technician
  visit_on = $visit_on
  add Note { repair = it  body = "{$technician.name} will come on {$visit_on}."  written_on = today() }
  reply "Booked {$technician.name} for {$visit_on}."
}
```

```sh
export RAKT=~/rakt                                # a checkout of Rakt, which is not open yet
export RAKT_CLIENT=~/mistri/package/dist/client   # npm pack @mistriwork/mistri, unpacked: the screens in a browser
node app.mjs tick.app.bs --check                  # what is wrong with it, in seconds
node app.mjs tick.app.bs --serve                  # http://127.0.0.1:4800, with its examples in a new database
```

- **`let`** is worked out of a row whenever it is read, and **`filter`** names some of the rows: a tab, a list and other conditions go by it. A `tab` says its own as well, and `tabs status` is one for each text that a column may have.
- **`allow`** says who may do what. Where nobody signs in it is `allow public to edit`. With `type Role = "editor" | "writer"` it is by role, `allow writer to edit, flag if owner == me`, where `flag` is an action, and nothing is allowed that no line says.
- **What a row points at** has its type, `technician: Technician?`. It cannot be deleted while something points at it, unless that says `cascade` or `set_null`.
- **A mistake is told at its line here**, and `--check` asks Rakt for the rest: an icon it has not, a delete that nobody would be let to do.
- [`examples/bloodbank`](examples/bloodbank/bloodbank.app.bs) has most of what this chapter tells of in 60 lines: roles, a hidden column, actions, a job, a mail, a dashboard and an API.
- Rakt's own Tick, written this way, answers all that Rakt's contract asks of it as the one in Rakt does. Its Repairs differs only in how a day is spelled in what it says.

**A screen of its own** is a `.ui.bs`, which asks the app by the names in it. What each takes and gives comes from the file, so a renamed column is a mistake in the screen at once
([`tick.ui.bs`](examples/tick/tick.ui.bs), [`repairs.ui.bs`](examples/repairs/repairs.ui.bs)):

```
source desk at "http://127.0.0.1:4801" of "repairs.app.bs" {
  read repairs     from list repairs            // repairs(tab: "reported"?, like: "boiler"?) -> [Repair]
  read technicians from table Technician
  do   schedule    from action schedule         // schedule(id, technician, visit_on) -> text
}

load all = repairs(like = search)
```

There is `list`, `table`, `row` and `dashboard` to read, and `add`, `edit`, `delete` and `action` to do, each only where the app allows it.

### Dashboards, and signing in

A `dashboard` is figures, charts and short lists on one page, each with a name ([`examples/deals`](examples/deals/deals.app.bs)):

```
dashboard pipeline {
  period: "last 30 days" | "last 90 days" | "last 12 months" = "last 90 days"
  filters account

  metric won "Won" = sum(amount) of Deal where won over close_on better=up to=deals
  metric late "Late" = count() of Deal where is_late opens=false
  bar_chart months "Won by month" = sum(amount) of Deal where won by month(close_on) over close_on width=two_thirds
  ranking accounts "Open by account" = sum(amount) of Deal where open by account limit=5 to=deals width=half
  rows to_call "To call" of Contact where reachable width=half { show name, account, email  sort name }
  list next "Closing next" of deals tab=closing limit=5
}
```

What says `over close_on` follows the period one looks at. There are also `line_chart` `stacked_bar_chart` `donut_chart` `scatter_chart` `waterfall_chart` `heatmap` `treemap`
`matrix` `funnel` `board` `note` and `banner`; `layout "won open" "months months"` says where each stands, by its name, and `allow manager to read` who has it.

A screen of its own has all of a dashboard in one read, with a field for each name. Where there are roles, one signs in on it as well
([`deals.ui.bs`](examples/deals/deals.ui.bs)):

```
source desk at "http://127.0.0.1:4802" of "deals.app.bs" {
  read me        from session me               // me() -> Me?, which has a name, an email and roles
  do   sign_in   from session sign_in
  do   sign_out  from session sign_out
  read pipeline  from dashboard pipeline       // pipeline(period?, account?) -> PipelineDashboard
}

load who = me()
load page = pipeline(period, account) if who

app "Deals" {
  require who else { … }                       // the pages wait for this, and until then the form is there
  page pipeline "Pipeline" { stat_card "Won" money(page.won.value) … }
}
```

`node app.mjs deals.app.bs --serve` makes an account for each role to try it with, and says the password of that one time (or takes `APP_PASSWORD`).
Whoever signed in stays so while the window is open, and signs in again in the next one.

Rakt's own Deals, written this way, answers 240 of the 242 things its contract asks as the one in Rakt does. The other two are the
descriptions of the app, where a condition reads `stage = "won"` instead of `stage = won`.

### What an app does by itself

A `job` is an action that nobody presses, and a `mail` tells somebody of what was written. [`helpdesk.app.bs`](examples/helpdesk/helpdesk.app.bs):

```
type Role = "lead" | "agent" | "clock"

app "Helpdesk" { auth { users Agent by email } }   // a column that points at an Agent says who mail is to

job nudge of Ticket where late && agent != none every weekday at 8:00 as clock {
  nudged_on = today()
  add Note { ticket = it  body = "{agent.name ?? ""} was reminded."  on = today() }
}
job close_solved of Ticket at solved_on + 7d as clock do close       // what the action `close` does
job unclaimed of Ticket where state == "new" on add after 4h as clock { … }

mail yours to agent of Ticket on change of agent "Ticket {id} is yours: {title}"
mail overdue to agent of Ticket where late on change of nudged_on "{title} was due on {due}"
```

| A job is set off | by |
| --- | --- |
| `every day at 8:00`, `every weekday at 8:00`, `every monday at 8:30`, `every month at 6:00`, `every hour`, `every 15m` | the app's clock, for each row that `where` lets through |
| `at starts_at - 1d`, `at solved_on + 7d` | a day or a time the row has |
| `on add`, `on change of state`, and `after 2h` behind either | what is written |

- Each row is a transaction of its own, and `where` is asked again when its turn comes: a visit that was cancelled is not reminded of.
- A job is run `as` a role, and may see and do what that role may. Where nobody signs in, there is no `as`.
- A mail goes to the address in its column, or to the one of the row it points at. It is not sent to whoever made the change, nor to
  somebody who may not see the record or a column it names. `hide price from member`, in a table, is how a column is not shown.
- An action may ask for a time as well, `action book (starts_at: time)`, written `2030-05-06 09:00` and read by Greenwich's clock.

`--serve` sends nothing: what would have been sent is kept, and `dist/app/helpdesk mail list FILE.db` shows it. To send it, say where:
`--mail smtps://mail.example.com --mail-from help@example.com --public-url https://help.example.com`, with `RAKT_SMTP_USER` and
`RAKT_SMTP_PASSWORD` in the environment. `dist/app/helpdesk jobs list FILE.db` shows the jobs and how their latest runs ended.

Rakt's own Clinic and Errands, written this way, pass everything its contracts ask of jobs and mail.

### Files and pictures

A column of the type `file` holds one, and whoever sends it does so on the page of what it belongs to.
[`carlot.app.bs`](examples/carlot/carlot.app.bs):

```
table Photo {
  car: Car cascade
  photo: file max="4 MB"                       // its name is kept beside it, in photo_name
  caption: text?
  sent_by: text? = me                          // written by the server, whatever a request says
  sent_on: date? = today()

  allow manager to edit, delete
  allow seller to edit, delete if car.mine     // a filter of Car holds for what points at one
  allow buyer to read if car.for_sale
}

page Car { show name, year, price, state  related Photo "Photos" }       // a gallery, and a place to drop files

seed { add Photo { car = mini  photo = file("photos/mini.webp")  caption = "From the front" } }
```

- A file is 10 MB at the most where no `max` is said, and 25 MB whatever is said.
- `data: file name=file_name type=content_type size=byte_size thumbnail=small` keeps more of it, each in a column of that name.
- A file is as visible as its row. Whoever is not shown one of its columns, or who sent it, is not given the file either: that is Rakt's rule.
- PNG, JPEG, GIF, WebP and AVIF are drawn, by what their bytes are. Anything else may be sent as well, and is a download.
- Rakt makes smaller copies of JPEG and PNG for a screen. What was sent is kept as it came, with the place where a phone says it was taken.

In a window it is a `picture`, asked for as whoever signed in ([`carlot.ui.bs`](examples/carlot/carlot.ui.bs)):

```
view Shot(it: Photo) {
  card it.car description=(it.caption ?? "") {
    picture it.car it.photo height=190         // what it shows, for whoever cannot see it, and where it is
  }
}
```

Of any other API a field says so by its type, `type Car { name: text  photo: picture? }`: a path there, or a whole address. A window cannot
send a file yet, as RaktUI has no way to choose one.

Rakt's own Depot, written this way, gives all 284 answers its contract asks of files.

### Signing up, and a second factor

How people sign in stands in the `auth` of the app. An admin makes the accounts, unless it says that people make their own:

```
type Role = "manager" | "seller" | "buyer"

app "Car lot" {
  auth {
    sign_up as buyer        // whoever confirms their address by mail gets an account, as a buyer
    two_factor              // each may have a code from their phone asked for after their password
  }
}
```

- **There is no account until the link in the mail is used**, with the password that was chosen. Whoever signs up with an address that has one
  already is told the same, and the mail says it. Nobody signs up as `admin`, nor as a role that jobs are run as.
- **A second factor is each person's own to turn on**, in their settings in the browser, which show the picture for the phone and ten recovery codes.
- `--serve` sends no mail and shows each in the terminal instead, with its link. A server for others is given `--mail`, `--mail-from` and `--public-url`, and
  `RAKT_SEAL_KEY`, of `openssl rand -hex 32`, by which second factors are sealed: the same each time, and kept apart from the database.

A screen of its own has them too, `sign_in` then saying whether a code is still asked for ([`carlot.ui.bs`](examples/carlot/carlot.ui.bs)):

```
source lot at "http://127.0.0.1:4803" of "carlot.app.bs" {
  do sign_in    from session sign_in          // sign_in(email, password) -> bool
  do enter_code from session enter_code       // enter_code(code), and enter_backup_code(code)
  do sign_up    from session sign_up          // sign_up(name, email, password)
}

do sign_in(email, password) as needs_code { step = needs_code ? "code" : "sign in" } catch why { problem = why }
```

Rakt's own Jot, written this way, passes all 320 checks of its contract of second factors, and all 220 of that of signing up.

### Addresses for other programs

An `api` in the app gives other programs the same as its screens, as JSON and by the same rules ([`carlot.app.bs`](examples/carlot/carlot.app.bs)):

```
api "/api/v1" {
  get "/me" -> me show name, roles
  serve cars at "/cars"
  get "/cars/{id: int}/photos" -> photos where car_id == $id show photo, caption
  api "/search" allow buyer || seller {
    get (max: int?, since: int?) -> cars where price <= $max && year >= $since show name, year, price
  }
}
```

`serve cars at "/cars"` is all there is of a list, as far as the table says that somebody may do it:

| | |
|---|---|
| `GET /api/v1/cars?like=mini&tab=for_sale&limit=20&offset=40` | the list, with how many there are in `X-Total-Count` |
| `GET /api/v1/cars/3` | one |
| `POST /api/v1/cars` | a new one, 201 and the row |
| `PATCH /api/v1/cars/3` | what is sent is changed, and the row as it is then |
| `DELETE /api/v1/cars/3` | where the table has an `allow … to delete` |
| `POST /api/v1/cars/3/sell` | the action `sell`, and the row as it is then, or `{"message": …}` where the action replies |

- **Nobody gets more here than on a screen.** Each call is asked of the app as whoever sent it, so the `allow`, `hide` and `if` of a table hold. `allow` on the `api`
  or a call only says who may come in at all.
- One written by hand goes before one that is served: `get "/cars/{id: int}" -> Car(id) show name`. What changes something says what: `post "/cars" -> add Car`,
  `patch "/cars/{id: int}" -> edit Car(id)`, `post "/cars/{id: int}/sell" -> do sell(id)`. With nothing asked for, it asks for all that a form would.
- A part of a `where` that is about something left out is left out as well: `/search?max=20000` is by the price alone.
- A program signs in as people do, `POST /api/auth/sign-in/email`, and sends the cookie it is given, or what is in it as `Authorization: Bearer …`.
- What is wrong is told in one shape, `{"errors": {"year": ["This is a whole number."]}}`, with 401, 403, 404, 405 or 422.

This needs a Rakt that lets an app have addresses of its own.

An app takes functions and types from other files, `import "price.rules.bs"`. Routes, pages and flows are served by Bloodwork and no part of it, and importing one
for nothing is a mistake.

What is not there yet: Rakt's tenants and rollups, and a screen on a page instead of in a window, which Rakt answers only from its own address.

## An interface, drawn by RaktUI

A `.ui.bs` file is an app's screens, written over [RaktUI](https://raktui.dev) ([its repository](https://github.com/rbaljinder/RaktUI)), whose components are native in Blood. The same file is a window of
its own, or a canvas on a page. There is no HTML and no CSS in it. [`examples/ui/today.ui.bs`](examples/ui/today.ui.bs):

```
type Todo { id: int  title: text  done: bool }
type Shown = "all" | "open" | "done"

state {
  todos: [Todo] = []
  draft: text = ""
  shown: Shown = "all"
  night: bool = false
}

theme lumen teal dark=night

fn is_shown(it: Todo, shown: Shown) -> bool = shown == "all" || it.done == (shown == "done")

action add_todo(title: text) {
  if trim(title) != "" {
    add todos { title = trim(title)  done = false }
    draft = ""
  }
}

app "Today" width=460 height=620 {
  row { heading "Today"  space  switch_row "Dark" night }
  form {
    row {
      input "New task" draft placeholder="What needs doing?" framed
      button "Add" primary disabled=(trim(draft) == "") { do add_todo(draft) }
    }
  } send { do add_todo(draft) }
  segmented_control "Which ones" shown
  scroll {
    each it in todos where is_shown(it, shown) by it.id {
      Row drop=do remove(it.id) { check_field it.title it.done }
    } else {
      empty_state "Nothing here" description="Go outside." icon=sun
    }
  }
}

action remove(id: int) { delete todos where id == $id }

// Whatever stands in its braces, and a button that asks once more before it does what it was handed.
view Row(drop: action) {
  state { sure: bool = false }
  row {
    slot
    space
    if sure { button "Really?" danger sm { do drop } }
    else { button "Remove" ghost sm { sure = true  after 3s { sure = false } } }
  }
}
```

**RaktUI's components are the words.** 112 of them, each by the name RaktUI has for it, with what it takes by the names it has there: `badge "Late" critical`,
`stat_card "Ready" 3 icon=check_circle good`, `date_picker "Ready by" due monday_first`. What a word takes, `bs check` says when it is given something else.
[`examples/ui/gallery.ui.bs`](examples/ui/gallery.ui.bs) has every one. [`examples/ui/workshop.ui.bs`](examples/ui/workshop.ui.bs) has the large ones at work, in a bike workshop, and [`examples/ui/hotel.ui.bs`](examples/ui/hotel.ui.bs) in a hotel for vampires.

| | |
|---|---|
| words and marks | `heading` `text` `eyebrow` `code` `code_block` `kbd` `value` `badge` `status_dot` `avatar` `person` `callout` `empty_state` `progress_bar` `meter` `radial_gauge` and more |
| fields | `text_field` `input` `number_input` `password_input` `text_area` `date_picker` `time_input` `slider` `color_picker` `rating` `check_field` `switch_row` and more |
| one or several of a few | `segmented_control` `select` `radio_group` `combobox` `multi_select` `checkbox_group` `toggle_group` and more |
| that hold others | `row` `col` `card` `grid` `form` `form_columns` `tabs` `accordion` `carousel` `toolbar` `scroll` |
| lists | `facts` `stepper` `activity_feed` `item_list` `checklist` `breadcrumbs` `pagination` `kpi_strip` |
| charts | `line_chart` `area_chart` `bar_chart` `stacked_bar_chart` `donut_chart` `scatter_chart` `sparkline` `funnel_chart` |
| over the rest | `dialog` `drawer` `confirm`, open while what they are about is there, and `toast` |

**The large ones are a few lines.** A table that is sorted, searched, paged, ticked and edited, and a board whose cards are dragged, from [`examples/ui/workshop.ui.bs`](examples/ui/workshop.ui.bs):

```
table "Jobs" each j in jobs where matches(j, search) by j.id page_size=10 choose_columns {
  column "Bike" = j.bike sortable editable
  column "Owner" = j.owner sortable { person j.owner sm }
  column "Spent" = j.spent sortable format=pounds tone=(j.spent > j.quoted ? critical : neutral)
  open { opened = j }
  menu { item "Take off the books" icon=trash danger { leaving = j } }
  bulk "Mark ready" icon=check { j.stage = "ready" }
} else { empty_state "No such job" description="Try another word." }

board "Jobs by stage" each j in jobs by j.id lane j.stage {
  card j.bike code=j.ref description=j.note who=j.owner
  lane in_repair "On the stand" info limit=4
  open { opened = j }
}
```

A table goes through any list that the state or a `load` leads to: `each p in opened.parts where p.left > 0`, a `let` before it, or what a view is handed that is drawn in one place. What is `editable`, and what a step changes in a row, has to be in
the `state` itself, as everything on a board does. Each remembers how it was sorted and what was ticked, so it stands in one place, and in no `each`.

A press on a card opens it, and a drag takes it to another lane.

An app with a `page` in it has RaktUI's shell around them, with the way between them at its side: `page jobs "Jobs" icon=wrench count="{count(jobs)}" { … }`, in a
`group` or not, and `go jobs` leads there.

- **Views nest.** One may be written inside another, or inside a block, and sees what stands before it there. What stands in a view's block is drawn where it says `slot`.
- **A view may remember.** Its `state` is its own, one for each place it is drawn, and an item keeps it by its `by` when the list changes.
- **A control is about something in the `state`**, and changes it: `check_field it.said it.done`, `select "Stage" only`. What it keeps for itself, whether a list is open or which month a calendar shows, is kept for it. Of anything else, a block says what it does.
- **An `action`** is something to do that a view is given: `drop=do forget(it.id)`, and `do drop` does it.
- **A `form`** does on Enter what its button does, the `primary` one where there are more; one with none says it after itself, `form { … } send { … }`.
- **`today()`** is the day the window was opened on, in a `state` as well: `on: date = today()`.
- **What is done** is written as it is: `require name` ends it there, and after that `name` is there; `n = n + 1`, `it.done = true`, `add todos { … }`, `update todos { … } where …`, `delete todos where …`, `do keep(draft)`, `after 3s { … }`, `toast "Saved" good`. An item is not touched once its list was taken from: `bs check` says so.
- **`theme`** is one of RaktUI's looks and palettes, and may change while the app runs: `theme look=look teal dark=night`. A palette may be a color of one's own, `palette="#2d4fd6"`. `theme bloodscript clot` is a look of our own, [`looks/bloodscript.blood`](looks/bloodscript.blood): a desktop of the nineties, after dark.

```sh
export RAKTUI=~/RaktUI                    # git clone https://github.com/rbaljinder/RaktUI, tried with its commit d7a9545
node ui.mjs today.ui.bs --run             # a window
node ui.mjs today.ui.bs --canvas          # a page that any web server serves, in the folder it says
node ui.mjs today.ui.bs --picture a.png   # what it looks like, with no window
node ui.mjs today.ui.bs --say --do "press New task,type Milk,key enter,wait 500"
```

RaktUI is written for Blood 0.0.22, which `blood` fetches by itself the first time; everything else here is built with 0.0.23. The last one uses the app by the names of what is on it, and says what is there afterwards, in the words a screen reader is told: `test/ui.test.mjs` tests the examples that way, with no browser and no window.

**An app is as many files as it likes.** One that imports another has all of it, what it remembers, does and draws, as if it stood there itself:
`import "basket.ui.bs"`.

**It asks an API**, as [`examples/bikes`](examples/bikes) does, whose other end is a Bloodwork app in `examples/bikes/api`. The routes there are

```
api "/v1" public {
  get  "/bikes"  (like: text?)          -> bikes(like ?? "")
  post "/orders" (id: int, name: text) { … created wanted }
}
```

and that is where a screen has it from what each takes, what it answers and what a `Bike` is. Nothing of it is written twice:

```
source shop at config.shop_url of "api/api.route.bs" {
  read find  from get "/bikes"
  do   order from post "/orders"
}

load bikes = find(search)

app "Spoke & Co" {
  input "Search bikes" search
  loaded bikes lines=6 { each b in bikes by b.id { BikeCard bike=b take=do take(b) } }
  …
  button "Order" disabled=sending {
    do order(b.id, name) as bought { toast "{bought.name} is yours" good } catch why { toast "Not ordered" error description=why }
  }
}
```

- **Both ends are held to each other.** Rename a column, and `bs check` says which screen read it: `Bike has no `price``. An address that no route answers, or answers to another method, is refused with those there are.
  Only what the routes say is read: nothing of the server is in the app. The API of somebody else says itself what it takes and answers: `read rate(from: text) -> Rate? from get "/rates/{from}"`, with a `type Rate` beside it.
- **`load`** is a value in the state, and is asked for again whenever what it is asked by is another: here, as one types. `load bike = bike(id) if opened` waits until that holds.
- **`loaded`** draws placeholders until it is there, and when it is refused says why, with a button to ask again. What stands after its `else` is for one thing that there is none of.
- **`do`** of what a source does changes something, and `sending` is true until there is an answer. What the API said when it refused is in `why`; with no `catch` it is told in a toast.
  Whatever was loaded from there is asked for again, after a refusal too, which was of something old.
- **On a page** a worker does the asking. An address such as `/v1` is on the server that the page came from: `for web { shop_url = "/v1" }`, and `node ui.mjs shop.ui.bs --canvas --env web`. A page is told no
  more once it is made, so it is not made while a setting has no value there, and a secret never has.

What is not there yet: copying to the clipboard, and RaktUI's trees, calendars, split views and command palette. All here was run on Linux and in Chromium only.

## Days and times

Every language has two types for them. A `date` is a day with no time, and a `time` is an instant, to the millisecond. **Both are UTC**: `today()`
is the day it is in UTC, whatever zone the machine is in. This is from the library in [`test/apps/library`](test/apps/library):

```
// library.model.bs
table Loan { book: Book  who: text  out: time = now()  due: date = today() + 21d  back: time? }

change renew(loan: int, most: date) -> bool { update Loan { due = due + 7d } where id == $loan && !back && due + 7d <= $most }
query late(at: date) -> [Loan] { from Loan  where !back && due < $at  sort due }

// fines.rules.bs
rules fine(due: date, today: date) -> int {
  when today <= due -> 0 because "It is not late."
  else -> days(due, today) * 50 because "It was due on {due}, {days(due, today)} days ago."
}

// front.route.bs
form "/lend" "Lend" (who: text, until: date, since: time?) -> Lend today=today() {
  check until: until > today() else "A day after {today()}."
  do lend_since(1, who, since ?? now(), until)
  redirect "/"
}
```

| | |
|---|---|
| `now()`, `today()` | what the clock says |
| `now() - 30m`, `due + 7d` | moved, by `s`, `m`, `h` or `d`. A day and so many hours is a time: `day + 7h` |
| `at + minutes * 1m`, `due - n * 7d` | moved by as many as a value says |
| `date(at)`, `date("2026-12-23")` | the day a time is on, and one that is written out, which has to be one there is |
| `days(from, to)` | how many days lie between two days, as an `int`. `to - from` is refused |
| `hours(from, to)`, `minutes(from, to)`, `seconds(from, to)` | how many whole ones went by from one time to another, and less than nothing where that was before |
| `months(from, to)`, `years(from, to)` | how many whole ones went by, so `years(born, today)` is how old somebody is |
| `add_months(day, 3)` | the same day of a later month, or its last one where that is shorter |
| `month_start(day)`, `month_end(day)` | the first day of its month, and the last |
| `year(day)`, `month(day)`, `weekday(day)` | as an `int`. A Monday is 1 and a Sunday 7 |
| `hour(at)`, `minute(at)` | what a clock shows then |
| a time where a day is asked for | the day it is on, so `year(made)` and `days(made, today())` need no `date(…)` |
| `<`, `==`, `sort` | a day with a day, and a time with a time |
| `format(due, "dddd D MMMM YYYY")` | spelled your way, from `YYYY` `MMMM` `MMM` `MM` `M` `DD` `D` `dddd` `ddd` `HH` `H` `mm` `ss` |

- **For a reader** they are `23 Dec 2026` and `23 Dec 2026, 16:48`, in a text or drawn on a page. **For a program** they are `2026-12-23` and
  `2026-12-23T16:48:05.000Z`: in JSON, in a queue, and as an attribute, so `input type="date" value=due` and `time datetime=at` work, and so does an address, `href="/plan/{due}"`.
- **Coming in**, by a path, a query, a form or JSON, they are read from the same, and what cannot be read is a 400 of an address, and of a form or JSON is said beside its field.
  What `<input type="date">` and `datetime-local` send is read as it comes. A time may say its zone, `+09:00`; one that says none is in UTC.
- **`now()` and `today()` are not for rules, pages or a `fn`**: those answer the same for the same, which is what makes a rule one you can test and a
  page one that React draws again as it was. Take the day in, as `today: date`, and let whoever calls say it.
- **In a database** they are `date` and `timestamptz` in Postgres, and in SQLite texts that sort as they should.
- **In Blood** they are `bs.time.Day` and `bs.time.Time`: `bs.time.on(2026, 12, 23)?`, `d.date()` for a `std.time.Date` and `t.stamp()` for a
  `std.time.Timestamp`, and `bs.time.day_of` and `bs.time.at` back.
- Not there: any zone but UTC.

## A language of your own

When an app keeps saying the same kind of thing, give it words, and in what order they go. The hotel's in [`examples/words`](examples/words)
read as Igor would say them, and are a list on its screen:

```
line guest = who:text "is" age:int "and" "sleeps" "in" coffin:text       # door.lang.bs
write guest as ui { item $who note="$age years old" meta=$coffin }

guest "Count Nigel" is 611 and sleeps in "No. 9"                        # tonight.door.bs
```

Write `are` where it says `is`, and you are told: ``expected `is` here, and there is `are`: it goes `guest "…" is age and sleeps in "…"` ``. Write `"very old"` for the
age, and it is ``expected int for `age`, and this is text``. A second guest in No. 9 is told `line 2 has this coffin already: a coffin sleeps one`, as
the language says so:

```
unique guest.coffin: "a coffin sleeps one"
```

[`examples/desk`](examples/desk) has a language for forms, and this is `contact.form.bs` in it:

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

**The words.** A line is `GROUP WORD = what follows`, and the comment over it is its description. A slot is `name:KIND`, where a kind
is `name`, `path` for one with dots in it, `author.following`, `text` for one in quotes, `int`, `number`, `bool`, `date` or `time`, one of a few texts, `wood:"oak" | "pine"`, `expr` for any value at all, `type`, `params`, `attrs`, `cells`, a word that is there or not, `[loud:flag]`, or a block `{group}`, which `name:->{group}` lets be written along arrows too, `-> one -> two`; `[…]` is optional, and those a line ends in stand in any order; anything else is written as it stands. The word
`_` is any word, and a line with no word is a statement that is only a value. A mark in quotes stands where a word does, so
`row "|" = cells:cells answer:expr` is a row, `| < 100 | "IN", "NP" | 5`, each of its cells a test of a name that is empty. `import`, `type`, `use` and `fn` are in every
language already. Between the fields of a `type` or a `table`, and the `key = value` pairs of a row, a comma may stand or not.

**What a slot is held to.** A value in a slot with a type is held to it in the file where it is written, before anything is made of it, so whoever uses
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

**What they are written as.** `write WORD as page`, `model`, `rules`, `flow`, `resource`, `config` or `ui`, in the order they need each other, or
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

**Written as Blood.** The template is Blood, laid out as you like:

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

```sh
bs expand contact.form.bs                    # what it is written as, to read
bs check form.lang.bs                        # what is wrong with the language itself
bs tree form.lang.bs contact.form.bs         # the tree, as JSON, for tools
```

### One for several apps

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
`bs language notice` prints it. [`test/apps/shared`](test/apps/shared) is an app and such a package.

### One that works things out

A template repeats and chooses. A language that has to calculate, or hold one word to another, has Blood of its own: a package that
gives the engine a `bs.Dsl`, which is its name, its words and a function from a typed source to Blood. It may add types, and say what
else a file of its becomes, as a page becomes React by `bs page`. That is how `rules`, `page`, `model` and `flow` are made, in
[`languages/rules`](languages/rules/rules.blood), under a hundred and fifty lines, [`languages/html`](languages/html/page.blood),
[`languages/orm`](languages/orm/model.blood) and [`languages/integration`](languages/integration/flow.blood), over nothing but what is `pub` in [`engine`](engine/dsl.blood). Such a
language is compiled into `bs` beforehand, so it takes a `main` that names it:

```
pub fn main() -> u8 {
    let all = bs.languages()
    all.push(scale.language())
    provide { std.sys.Host } { bs.command(all) }
}
```

That `bs` then has `.scale.bs` files wherever it has `.page.bs`: checked, built, imported by the others, and written by a `.lang.bs`.
[`test/dsl.test.mjs`](test/dsl.test.mjs) does all of this from outside. The engine is as young as the rest and its names will change.

## Scripts

A `.bs` file with no kind in its name is ordinary Blood with its statements left loose. It is compiled the first time it runs
and started from a cache after that.

```
#!/usr/bin/env bs
// Greets whoever is named, or everyone.
struct Tally { greeted: u64 }

fn greet(name: str) { say("Hello, $name!") }

fn all(names: [str]) -> Tally {
    for name in names { greet(name) }
    Tally { greeted: names.len() }
}

let done = if args.is_empty() { all(["everyone"]) } else { all(args) }
say("${done.greeted} greeted on ${sh"uname -s".text()?}")
```

All of Blood is there, typed and checked as it always is, without `main`, `provide`, or a `needs` on each function. A
mistake is placed at its line in the script. Added to it:

| | |
|---|---|
| `args` | the script's arguments |
| `say(x)`, `input()?`, `read(path)?`, `write(path, text)?`, `env(name)` | output, what is piped in, files, the environment |
| `sh"git push $branch".run()?` | runs a command; the script stops unless it ends with 0 |
| `.text()?`, `.code()?` | what the command wrote, or how it ended |
| `stop("why")?`, `return 3` | ends the script, saying why, or with a status |
| `import "stock.blood"`, `import "listing.page.bs"` | Blood from another file, or a page |

No shell reads `sh"…"`: `$branch` is one argument whatever is in it. A pipe names its shell, `sh"sh -c 'ls | wc -l'"`.

A new script is ready in about 1.4 s once Blood has compiled one on the machine (the very first takes several seconds),
and starts in about 10 ms after that. Built scripts are kept in `~/.cache/bloodscript`, which can be deleted at any time.

[`examples/outline.bs`](examples/outline.bs) makes a small DSL inside a script, from functions whose last argument is a
block. [`examples/stock.bs`](examples/stock.bs) draws a page from a JSON file.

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

`node site/build.mjs` makes bloodscript.dev, pages written in BloodScript, into `site/www`, which any host of plain files can serve.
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
- **Pages** have no hooks or state of their own, no custom elements or raw HTML, and are drawn whole,
  not streamed.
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
