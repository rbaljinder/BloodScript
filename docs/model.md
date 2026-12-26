# Models, `.model.bs`

What an app keeps, what is asked of it, and what changes it, over SQLite or Postgres 16.

```
// shop.model.bs
table Order {
  customer: Customer                       // points at a row of another table
  country: text
  total: int = 0
  state: "new" | "paid" | "sent" = "new"
  note: text?                              // may be missing
  lines: [Line]                            // the lines that point here
}
table Customer { name: text  email: text unique }
table Line { order: Order cascade  sku: text  count: int }

// What a query answers with is a type of your own. It has as much as you name.
type Card { id: int  country: text  total: int  customer: Buyer  lines: [Item] }
type Buyer { name: text }
type Item { sku: text  count: int }

query order(id: int) -> Card? { from Order  where id == $id }
query paid(country: text?) -> [Card] {
  from Order
  where state == "paid"
  where country == $country if $country
  sort id desc
  limit 50
}

change pay(id: int) -> bool { update Order { state = "paid" } where id == $id && state == "new" }
```

- **Every row has an `id`**, an `int`, by itself.
- **`query` asks and `change` changes.** Whatever changes something is called with `do`, `do pay(id)`, so a line without one changes nothing.
- **In a query, and in what a change does to a row, a name is a column and `$name` is what was passed in.** Something that is passed in and not used is a mistake.
- **There is no N+1.** A `[Item]` in what a query answers is fetched for all rows at once, not once for each.

## Tables

The types are `text`, `int`, `number`, `bool`, `date`, `time`, `secret` (a [password](route.md#who-may-use-what)), one of a few texts, and another table. A `?` after one says that it may be missing.

- A column may be a [`date` or a `time`](values.md#days-and-times), and start from what the clock says: `added: date = today()`.
- **A code that nobody else has**, for a link in a letter, is `uuid()`: `code: text = uuid() unique`, or in a change or a route.

### One of a few texts

**One of a few texts** is written so, and anything else is a mistake, wherever it is given or asked about. `Job.state` is the type
that column has, for whatever else holds one, and a request that asks for one is held to it:

```
table Job { fault: text  state: "new" | "agreed" | "done" = "new" }
query board(only: Job.state?) -> [Job] { from Job  where $only ? state == $only : state != "done" }
change finish(id: int) -> bool { update Job { state = "done" } where id == $id && state == "agreed" }
```

A few that more than one place holds have a name, in any language here, and whoever imports the file has it too:
`type Role = "owner" | "nurse" | "vet"`, then `role: Role = "vet"` and `query staff(role: Role?) -> …`.

### Only one of its kind

`email: text unique` is one column that no two rows may have the same.

**`unique room, day`** is the same of two columns together, or of three. The database keeps it, so when two people book at once, one gets the room.

What happens to the other is for the change to say. `add Booking { … } else rollback` undoes the change, and it answers that nothing was done. Without that the second
is an error, and whoever asked gets a 500.

### Rows that go with another

**`cascade`** says that a row goes when what it points at does: `table Comment { article: Article cascade  body: text }`. Without it, what something
points at cannot be deleted.

You can add `cascade` to a table that is there already on Postgres. SQLite cannot change that in a table it has, so there the app does not start, and says why.

### Written once, used in several

**What several have in common is written once.** Columns that tables share are `columns`, fields that types share are taken from another type or from the same `columns`, and a query may
go on `from` another, with all it asks for:

```
columns Stamps { made: time = now()  changed: time? }
table Article { ...Stamps  title: text  body: text  author: Person  out: bool = false }

type Card { id: int  title: text  by: text }
type Whole { ...Card  body: text }

query published(like: text?) -> [Card] {
  from Article
  where out
  where contains(lower(title), lower($like)) if $like
  let by = author.name
  sort made desc
}
query latest() -> [Card] { from published()  limit 5 }
query theirs(who: int) -> [Card] { from published()  where author.id == $who  sort title }
query how_many(like: text) -> int { from published($like)  count() }
```

It is one question to the database, as if it had been written out. A `sort` stands in place of the one before, and what is worked out there and not used here is
not asked.

### Over several files

An app's tables may be spread over files. With `import "rooms.model.bs"` a table here may point at one of there, and a query or a change here be
of it: `table Key { room: Room }`. What columns there are is said where the table is.

## Queries

**A query goes in one order**: `from`, then `let` and `where`, `group`, `sort`, and `limit` and `skip` last, or a `count()`, `sum(…)`, `max(…)`, `min(…)` or `avg(…)` in their
place.

- **By two things** a query is sorted with two lines: `sort day desc` and then `sort name`.
- **A `let`** gives a name to something worked out, and the lines after it may use it. When the answer has a field of that name, it goes there too.
- **A `where` with an `if`** is asked only when that holds: `where price < $under if $under` leaves out nothing when `under` is not given.
  `where state in $states` is for one of a list, `on in $from..=$to` between two, `!in` for none of it, and a `fn` of the file may be asked: `fn late(due: date, on: date) -> bool = due < on`,
  `where late(due, $today)`.
- **What a `where` asks for is there** for the lines after it: past `where paid`, `paid` is a `date` and no longer a `date?`, in what is answered too.
  A column with nothing in it is neither less nor more than anything, adds nothing to a `sum`, and as a `bool?` does not hold.
- **What a `let` worked out** can be asked about and sorted by: `let sold = sum(lines.cost)  where sold > 100  sort sold desc`.
- A column that may be missing is held to a value with `==` and `!=` as any other: two that are missing are the same. `starts + minutes * 1m`
  is a time as long after another as a column says, and `round`, `min` and `max` work in a query too. What a row points at may be missing, and
  then has nothing in any column: `where pen.id == $which` leaves it out.
- `page: int = 1` is what one is when it is not given, in a `query`, a `change`, a `fn`, a `component` and what a route asks.
- **A row as its table has it**, as in `-> Loan?`, has `book_id`, the number of the book, and not the `book`. To have that, answer with a type of your own that says
  what you want of it: `type LoanCard { id: int  book: BookCard }`.
- `format(day, "YYYY-MM")` spells a day or a time in a query as it does [anywhere else](values.md#days-and-times).

### Searching

`contains(title, $like)` minds capitals: `saw` does not find `Saw`. So make both sides small:

```
query found(like: text?) -> [Card] {
  from Article
  where contains(lower(title), lower($like)) if $like
}
```

In a query, `lower` and `upper` know the letters A to Z and no others, in both databases. So `säge` does not find `SÄGE`. Where that matters, keep a column to search in, and make
it small in the change, where `lower` knows every letter:

```
table Tool { name: text  about: text  words: text }

change add_tool(name: text, about: text, words: text) -> int { add Tool { name  about  words } }
query tools(like: text) -> [Tool] { from Tool  where contains(words, $like) }
```

The route gives it `do add_tool(name, about, lower("{name} {about}"))` and asks with `tools(lower(like))`.

### One value of all the rows

One value of all the rows is the query's last word: `query owed() -> int { from Order  where !paid  sum(total) }`, or `count()`, or `max(total)` and
`min(placed)`, which are `-> int?` and `-> time?`, as there may be no row.

- **How many there are in all**, beside a `limit`, is `total(articles(…))`, of the same call: what it is given for its `limit` and `skip` is left out.

### Of the rows that point here

`count(lines)` and `sum(lines.cost)` are of the rows that point here:
`query worn() -> [Worn] { from Part  let sold = sum(lines.cost)  sort sum(lines.cost) desc }`. A query that answers with `Part?` gives the
first there is.

- **Of some of them**: `count(orders where !sent)`, `sum(orders.total where sent && total > 100)`. In that `where` a name is a column of the rows that point here.
- **Of the rows that point to those**: `sum(orders.lines.count)` is of all lines of all orders.
- **`max(lines.cost)` and `min(lines.cost)`** may be missing, as there may be no line.
- **The rows themselves, but only some**: `let open = tasks where !done`, all on one line. A `where` on a line of its own is about the query's own rows.

- **A list of one thing of each**: `let tagList = tags.name` is a `[text]`. **And what a row it points at has worked out**:
  `let author.following = count(author.followers where who.id == $me) > 0`, where `author` is answered with a type that has a `following`.

### Rows in groups

**Rows in groups** are one row of the answer each, with what is worked out of them all:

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

## Changes

A change is all or nothing. It answers with the id of the row it adds, `-> int`, the first of several or the one it
says last, `add Job as job { … }` and `reply job`, or with whether it
changed anything, `-> bool`. Where the rest must not be done unless the first of it was, that one says so:

```
change put(id: int, what: int, count: int, cost: int) -> bool {
  update Product { left = left - $count } where id == $what && left >= $count else rollback
  add Line { order = $id  product = $what  count  cost }
}
```
`else rollback` may stand further on, and in an `each`, too: what was done before it is undone, so a list is sold whole or not at all.

### Asking on the way

**A change asks and decides** as it goes. It may call the queries of its file, which see what it has done so far, name what they answer with
`let`, and go one way or the other with `if`. `require` names what it cannot do without: when that is not there, or does not hold, nothing is changed at all:

```
table Booking { room: Room  day: date  who: text  cost: int  unique room, day }

change book(room: int, day: date, who: text) -> int? {
  require it = room(room)
  add Booking as id { room = $it.id  day  who  cost = $it.price } else rollback
  if it.price > 100 { add Note { booking = $id  says = "{$who} pays before the day" } }
}
```

**What it asked still holds when it writes.** Two people may want a room for nights that overlap. Their changes are done one after the other, so the second one sees the booking of the
first. That is so for every change that asks how many rows there are, or which.

A change that asks only for one row, by its `id`, waits for nobody. Whatever has to hold of that row is asked where it is changed:
`update Room { left = left - 1 } where id == $id && left > 0 else rollback`.

### One change in another

**A change may do another**, of its own file or of one it imports: `do take(id, count) else rollback`, or `let it = do open(name)`. That one is then a
part of it, and is undone with it. One that answers `bool` or `T?` may not be done, and **what may not be done has to be asked whether it was**:
`else rollback` here, `check id: do pay(id) else "It is paid already."` or `require do pay(id)` in a route, `if do pay(id) { … }` anywhere, and where it is
all the same, `let done = do pay(id)`. Left alone it does not compile: nobody is told "It is yours" when it is not. What is asked of somebody outside cannot be undone, so that is for a flow, once the change is kept.

### Names that are the same on both sides

**What goes by the same name** is said once: `add Person { email  name  lead = true }` is `email = $email` and `name = $name`. It is so in an
`update`, and in what is made of a `type`, `Charge { order = id  cents }`, where there is no row and so no `$`.
**All of a record** goes in at once with `...`: `add Car { ...$car  dealer = $dealer }` has a value for each column that `car` has a field for, and what stands
beside it wins.

### Lists that are here already

A list that a page, a rule or a flow has been given is asked with the same words, and there each of it is **`it`**, as in Kotlin:
`count(orders where it.state == state)`. Those for which something holds are a list again, `let late = loans where it.due < today()`, and in an `each` one goes by the name it has there: `each l in loans where l.late { … }`.

## The database itself

`prepare()` brings the database to the model when the app starts: all of it, or none of it and why.

### When a model changes

Tables, columns and indexes that are new are made. Anything that could lose something is said in the model:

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

## When something is wrong

`bs check` says what is wrong, where, and often what you meant.

```
// wrong.model.bs
table Person { name: text  state: "new" | "known" = "new" }

query known() -> [Person] { from Person  where state == "knwon" }
query named(like: text) -> [Person] { from Person  where contains(nam, $like) }
change rename(id: int, name: text) -> bool { update Person { name = "x" } where id == $id }
```

```
4:58: "knwon" is none of "new" | "known"; did you mean known?
5:67: there is no `nam` here; did you mean name?
```

## Every word

This is what `bs language model` prints, and what the language is read by: `[…]` may be left out, `|` is one or the other, and `{…}` is a block.

```
language model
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

// A table. Every row has an `id`, an int the database gives it. `renamed_from` is the name it had before.
top table = name:name [renamed_from old:name] body:{column}

// Columns that several tables have: `columns Stamps { made: time = now()  changed: time = now() }`, and `...Stamps` in each.
top columns = name:name body:{column}
column "..." = of:name

// A table there was, by its name in the database. What is in it is lost.
top drop = table:name

// A column: a text, int, number or bool; another table, for a row it points at; or a list of a table whose rows
// point here, `by` which of its columns when several do. `renamed_from` is the name it had before, and `from` what is put in
// the rows already there when it is new.
column _ = ":" of:type ["=" start:expr] [by back:name] [unique:flag] [indexed:flag] [renamed_from old:name] [from how:expr] [cascade:flag]

// No two rows have the same in all of these: `unique room, day`.
column unique = a:name ["," b:name ["," c:name]]

// A column there was. What is in it is lost, once whatever is worked out `from` it has been.
column drop = name:name ":" of:type

// A question. It answers with a list, with one row that may be missing, or with a `count()` or `sum(cost)`.
top query = name:name params:params "->" result:type body:{step}

// The table asked, when what is answered is not that table's own rows. Or the rows of another query, to ask more of them:
// `from published()  where author.id == $who`. An order said here stands in place of the one they had there.
step from = table:expr

// Which rows. Several must all hold. In a query a name alone is a column, and what is passed in has a `$`. With `if` it is
// asked only when that holds: `where price < $under if $under`.
step where = test:expr [if given:expr]

// A field of the answer that is worked out, or some of the rows that point here: `let open = (tasks where !done)`, or a
// column of each, `let tags = tagged.name`. Of what is pointed at, `let by.late = …` works out a field of `by`.
step let = name:path "=" value:expr

// One row of the answer for all that have the same here. What else it has is worked out of them, with `count()`,
// `sum(cost)`, `min(cost)` or `max(cost)`, and a `where` of those is of the groups.
step group = by:marks

// The order; `desc` puts the greatest first.
step sort = by:expr [desc:flag]
step skip = rows:expr
step limit = rows:expr
step count = "(" ")"
step sum = "(" of:expr ")"
step max = "(" of:expr ")"
step min = "(" of:expr ")"
step avg = "(" of:expr ")"

// Changes made together: all of them, or none. It answers with nothing, with an `int`, the id of the row it adds, or
// with a `bool`, whether it changed anything.
top change = name:name params:params ["->" result:type] body:{act}

// Adds a row; `as` names its id for what follows. With `else rollback` a row that cannot be, as what is `unique` in it is
// there already, stops the change.
act add = table:name [as id:name] body:{set} [else rollback:flag]

// Another change, as part of this one: what it did is undone when this one stops. With `else rollback` this one stops when
// that one did, or changed nothing.
act do = what:expr [else rollback:flag]

// With `else rollback` nothing is changed at all when there is no such row, whatever was done before it and for however many
// of a list. The answer is then `false`, or missing where that is an `int?`.
act update = table:name body:{set} where test:expr [else rollback:flag]
act delete = table:name where test:expr [else rollback:flag]

// The changes inside, for every item of a list.
act each = item:name in list:expr [where test:expr] body:{act}

// What is read, by a query or worked out, under a name of its own.
act let = name:name "=" value:expr

// The changes inside only when this holds, and those after `else` when it does not.
act if = test:expr body:{act} [else other:{act}]

// What the rest needs, `require job = card(id)` or `require job.open`: when it is not there, or does not hold, the change stops,
// as after `else rollback`.
act require = [name:name "="] value:expr

// Which row's id the change answers with, where it adds several: `add Job as job { … }`, and last `reply job`.
act reply = of:expr

// What a column becomes, `by = $who`: what stands around or is passed in has its `$` in an `add` as it has in an `update`. A name
// with no `=` is what goes by that name here: `add Person { name  email }`.
// All that something passed in has under the names of the columns, `add Car { ...$car  dealer = $who }`: what is said beside it is as it says.
set _ = ["=" value:expr]
set "..." = of:expr

// What is written here for words that other ways to ask a database have.
instead down, descending: "`sort title desc` puts the greatest first"
instead asc, ascending, up: "`sort title` puts the least first"
instead order, orderby: "write `sort title`, or `sort title desc` for the greatest first"
instead select: "what is read is the fields of what the query answers with: `query books() -> [Book] { from Book }`"
instead stop, fail, abort, throw: "in a change write `require left > 0`: when it does not hold nothing is changed at all, and it answers `false`. A query has none: what it answers with is the rows its `where` leaves"
instead return, answer: "in a change that adds several write `reply job`, last in it. A query answers with the rows its `where` leaves"
instead insert, create, into: "write `add Book { title  sold = false }`"
instead remove, destroy: "write `delete Book where id == $id`"
instead set: "write `update Book { title  sold = true } where id == $id`"
instead filter, having: "write `where`"
instead call, run, perform: "another change is done with `do`: `do pay(id)`"
instead offset: "write `skip`"
instead take, top, first: "write `limit 5`; a query that answers with `Book?` gives the first"
instead include, with, populate: "what a row points at comes with the answer when its type has a field for it: `type Card { id: int  customer: Buyer }`"
instead like, ilike: "write `where contains(title, $part)`"
instead join, inner, left: "a row is reached by the column that points there, as `customer.name`"
instead average, mean: "a query may end in `avg(cost)`, as in `count()` or `sum(cost)`; of the rows that point at each it goes `let paid = avg(gifts.amount)`, and of the rows in each group `let paid = avg(amount)`"
```
