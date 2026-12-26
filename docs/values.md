# Values, the same in every language

All the languages share one set of types and expressions, so what you learn in a page holds in a rule, a query and a flow, and in a language of your own.

## Types

| | |
|---|---|
| `text` `int` `number` `bool` | `"Igor"`, `611`, `2.5`, `true`. An `int` is a whole number |
| `date` `time` | a day, and an instant. [More below](#days-and-times) |
| `text?` | may be missing, and is then `none` |
| `[text]` | a list. `[a, b]` is one that is written out |
| `"new" \| "paid"` | one of a few texts, and nothing else |
| `type Car { name: text  price: int }` | a shape of your own. `Car { name = "Mini"  price = 100 }` is one of it |
| `type Role = "owner" \| "vet"` | a name for a few texts |
| `secret` `file` `image` `action` | what is kept of a password, what somebody sends, and what a screen does |

A type that another file has is there once it is imported: `import "shop.model.bs"`.

## What may be missing

- **`note ?? "none"`** is the note, or that.
- **`order?.customer`** reads on from what may be missing, and may then be missing itself.
- **`if note { … }`**: in there the note is there, and no longer a `text?`. So it is after `if note && …`, and on the other side of `!note ||`.

## Working things out

| | |
|---|---|
| `+` `-` `*` `/` | of numbers. `/` gives a `number`, so `round(a / b)` where an `int` is wanted. Texts are put together in a text, `"{first} {last}"` |
| `==` `!=` `<` `<=` `>` `>=` | of two of one type. Texts are the same when every letter is, capitals too |
| `&&` `\|\|` `!` | and, or, not |
| `sold ? "Sold" : "For sale"` | one or the other |
| `state in ["new", "paid"]`, `day !in days` | whether it is one of a list |
| `1..10`, `1..=10` | up to 10 without it, and with it: `each n in 1..=10`, `n in 1..10` |
| `??` `?.` | [what may be missing](#what-may-be-missing) |

## Texts

`"Dear {name}, {count(orders)} orders"` has values in it, and `\{` is a brace. A text over several lines stands between `"""`. Nothing in it is read as anything else, and the
room it is set in by is not part of it:

```
// letter.page.bs
fn css() -> text = """
  p { margin: 0 }
    a > b { color: red }
"""
component Letter { code { = css() } }
```

## Functions

| | |
|---|---|
| texts | `len` `trim` `lower` `upper` `contains(text, part)` `starts_with(text, part)` `split(text, ",")` `join(names, ", ")`, of a list of texts |
| numbers | `round` `floor` `ceil` `min` `max` `fixed(price, 2)` `group(12000)`, which is `12,000` |
| lists | `count` `sum` `avg` `min` `max` `first` `join` |
| days and times | [below](#days-and-times) |

- `round(cents * 15 / 100)` is an `int` again, a half going away from nothing.
- `contains` and `starts_with` mind capitals: `contains(lower(name), lower(like))` does not. [In a query](model.md#searching) there is a little more to it.
- There is no turning each of a list into something else. A page does that with `each`, and `join` takes a column of a list, `join(jobs.title, ", ")`.

**A list** is asked in the same words as a database: `count(jobs where it.paid)`, `sum(lines.cost)`, `max(jobs.cost)`, which may be missing, `first(jobs where it.paid)`, and
`join(jobs.title, ", ")`. In a `where`, each of the list is `it`.

**One of your own** is a line: `fn late(due: date, on: date) -> bool = due < on`. One written in Blood is named with its types:
`use money(cents: int) -> text from "shop.money"`.

**A call** takes its values in order, or by name after those: `hire(email, name, lead=false)`. What may be missing may be left out.

## `when`, `apply` and `also`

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
- **What it is about** is a name, `when order.state`, or a call that works something out, `when weekday(on)`.
- **In a query** it is a `CASE` of the database.
- **Where something is done or drawn** and not worked out, so are its cases, one thing each or several in braces:

```
when order.state {
  "new" -> do pay(order.id)
  "paid" -> { do ship(order.id)  to topic "shipped" with order.id }
  "sent" -> not_found
}
```

**`apply`** is the same with something changed, `job.apply { state = "done"  tries = job.tries + 1 }`. `job` stays as it was. To make one of another type out of it,
write `Line { ...job  kept = true }`. That takes every field that both have. A field that `Line` needs and `job` has not is a mistake until you give it, as `kept` is here.

**`also`** does something with what a call answers, before that is sent: `created do write(title) also { to topic "written" with it }`.

## Days and times

Every language has two types for them. A `date` is a day with no time, and a `time` is an instant, to the millisecond. **Both are UTC**: `today()`
is the day it is in UTC, whatever zone the machine is in. This is from the library in [`test/apps/library`](../test/apps/library):

```
// library.model.bs
table Book { title: text }
table Loan { book: Book  who: text  out: time = now()  due: date = today() + 21d  back: time? }

change renew(loan: int, most: date) -> bool { update Loan { due = due + 7d } where id == $loan && !back && due + 7d <= $most }
query late(at: date) -> [Loan] { from Loan  where !back && due < $at  sort due }
```

```
// fines.rules.bs
rules fine(due: date, today: date) -> int {
  when today <= due -> 0 because "It is not late."
  else -> days(due, today) * 50 because "It was due on {due}, {days(due, today)} days ago."
}
```

```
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
