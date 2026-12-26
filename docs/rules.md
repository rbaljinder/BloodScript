# Rules, `.rules.bs`

A decision, with its reasons, read from top to bottom. The first rule that holds answers.

```
// carrier.rules.bs
rules carrier(total: int, country: text) -> text {
  when total > 100000 -> "courier" because "worth more than 1,000"
  when country == "IN" -> "post"
  else -> "freight" because "nothing nearer fits"
}
```

A set of rules is a function, so a page, a flow, a route and other rules `import` its file and call it: `carrier(order.total, order.country)`.

**Rules always answer.** A case that no rule has is a mistake, and so is a rule that can never be reached. `bs check` says which, with an example.

## Decision tables

Where every rule asks about the same things, they go in rows, a cell for each:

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

## Rules that add up

**`sum`** after `-> int` or `-> number` adds up what every one that holds says, and its `because` is all of theirs, one after another:

```
rules delivery(kilos: number, on: date) -> int sum {
  always 400 because "We drive in town for 4 euros."
  when kilos > 10       -> 200 because "Over ten kilos is 2 more."
  when weekday(on) == 6 -> 150 because "Saturdays are 1.50 more."
  max 700 because "It is never more than 7."
}
```

## One decision from another

**`let`** works something out once, for the rules after it. That is how one decision goes on from another. That is `let risk = risk(total, owed)` in `approve` above.

**`all`** after `-> [text]` answers with what every rule or row that holds says.

**Rules that hold for everything between them** need no `else`, and one that is never reached is a mistake. After `when !due -> …`, the rules below know that `due` is there: it is
no longer a `date?`.

## Why it said so

**Why** is `explain(fee(…))` and `explain(approve(…))`: the `result`, the `rule` or row that gave it, counted from 1, its `reason`, and the
`path`, what each decision said that it went by:

```
{"answer":"ask for a deposit","rule":2,"because":"","path":["risk: too much is owed already"]}
```

In a route, a flow or a page, `let off = explain(discount(order.total))` is worked out once, and `off.result` and `off.reason` are used from it. In a [form](route.md#forms), `check on: may_book(on)` tells the reason by
itself.

## Days in rules

Rules do not look at the clock, so that the same always gets the same answer and a test can ask about any day. Take the day in, as `today: date`, and let whoever calls say it: `fine(loan.due, today())`.

## Testing them

A test is a line of Blood, in a file beside them whose name ends in `_tests.blood`, and `bs test` runs it. The rules of `carrier.rules.bs` are `carrier.rules.carrier` there, and with the reason
`carrier.rules.carrier_explain`:

```blood
namespace app

test "what is worth a lot goes by courier" {
    assert carrier.rules.carrier(200000, "NP") == "courier"
    assert carrier.rules.carrier_explain(200000, "NP").reason == "worth more than 1,000"
}
```

A day there is `bs.time.on(2026, 12, 24)?`, and what may be missing is `Option<i64>.None` or `.Some(5)`.

## When something is wrong

`bs check` says what is wrong, where, and often what you meant.

```
// wrong.rules.bs
rules fee(weight: int, abroad: bool) -> int {
  | < 1000 | true | 9000
  | > 1000 | _    | 20000
}

rules size(count: int) -> text {
  when count > 10 -> "large"
  when count > 100 -> "huge"
  else -> "small"
}
```

```
2:7: `fee` has no answer when `weight` is 999 and `abroad` is false: add a row for that, or `| _ | _ | …` last
9:8: this rule is never reached: whatever it holds for, one above it has answered
```

## Every word

This is what `bs language rules` prints, and what the language is read by: `[…]` may be left out, `|` is one or the other, and `{…}` is a block.

```
language rules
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

// Rules over the facts they are given. The first that holds answers; with `all`, every one does, as a list, and with `sum`
// what each of them says is added up, and the reasons are told one after another.
top rules = name:name params:params "->" result:type [all:flag] [sum:flag] body:{rule}

// Holds when its test does. `because` is kept for whoever asks why.
rule when = test:expr "->" answer:expr [because why:expr]

// What is answered when nothing above holds.
rule else = "->" answer:expr [because why:expr]

// In rules that are added up, what counts whatever is asked.
rule always = answer:expr [because why:expr]

// And the least and the most the sum may be, last of all: `min 3000 because "…"`, `max 9000`.
rule min = least:expr [because why:expr]
rule max = most:expr [because why:expr]

// A value the rules after it may ask of and answer with, worked out once.
rule let = name:name "=" value:expr

// The same as rows of a decision table: a row for each rule, and a cell for each thing that is looked at, which is what
// the rules are given, or what the first row says when that has no answer. A cell is `_` for anything, a value or some
// with a `,` between, `< 100`, `100..500` which ends before 500, or `!` for what is missing. Then comes the answer.
rule "|" = cells:cells [answer:expr [because why:expr]]

instead if, case, switch, match: "write `when total > 100 -> 5`, and `else -> 0` last"
instead const, var, val: "what has a name is a `fn`, `fn twice(n: int) -> int = n * 2`, or in `rules` a `let`"
instead never, at_least, at_most: "write `min 3000` or `max 9000`, after the rules that are added up"
instead table, decision, decide, row: "a decision table is `rules` with rows in it: `rules fee(total: int, country: text) -> int \{ | > 100 | \"IN\" | 5 }`"
```
