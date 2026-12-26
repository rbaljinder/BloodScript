# Resources, `.resource.bs`

Data under one name, wherever it is kept: in the app's own database, with somebody else behind an API, or in another database. This is
`orders.resource.bs`, from [`examples/store`](../examples/store), where an order is the shop's and its payment is the bank's:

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

## What a call is from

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

## Served by an API

| | | |
|---|---|---|
| `read` that answers a list | `GET /orders` | |
| `read` of one | `GET /orders/{id}` | 404 when there is none |
| any other `read` with that `id` | `GET /orders/{id}/payment` | |
| `add` | `POST /orders` | 201 and the new one |
| `change` | `PATCH /orders/{id}` | the one, as it is then |
| `delete` | `DELETE /orders/{id}` | 204 |
| `do` | `POST /orders/{id}/send-off` | |

Everything about one asks for the one first.

**`who=me.id` holds each to their own.** It is given to every call that takes a `who`, and nobody who asks can say another. So every call has to take it, or be about one thing that was
found with it, as a `payment(id)` is about the order. One that does neither would show anybody what is somebody else's, and the app does not build. `allow staff` says who may, as on any route.
 A route written out for the same address stands in place of the one served, and `bs expand api.route.bs` shows them all.

## Asking somebody else

- **They are never asked while a transaction is open.** When a handler comes to a place where it needs their answer, what it did is undone, they are asked, and it is run again from the top with
  the answer. You see that only in a `log`, or in a function of your own, that stands before that place: it is done twice.
- **What a flow was answered is kept**, for thirty days, with the message it was asked for. When a later step fails and the flow is tried again they are
  not asked again: one charge, however often what follows it fails. Should the app die between their answer and keeping it, or they take over a minute,
  they are asked again with the same `Idempotency-Key`, and it is theirs to know it.
- **What is asked again is what was asked before.** When a price has changed since, they may have done it at the old one, so it is not asked at the
  new one: the message is given up, to `catch`, for a person to look at.
- **What changes something at an API is asked from a flow.** A request that charged a card and then failed could not take it back, so one is refused there, with the way
  out: send to a `queue`. A `read` may be anywhere a query may.
- **`cache`** has all of the app's copies share an answer. A 404 is not kept, and a change at the same source forgets all that is kept of it.
- **Whoever is away** is asked again as the flow's `retry` says. A page that needs their answer is a 500 until they are back, unless a `cache` has it. If the page has to stand, let a flow ask
  them `every 1h` and keep the answer in a table. What they refuse, any 4xx but 408, 425 and 429, is given up at once, to `catch`.

Where a source is and what lets the app in there are [told from outside](config.md): a key is a `secret`, and never written in a file. An
address may be written out. Another database is opened around the app's own, and given its name:

```
provide { sql.sqlite.Open("old.db", …) } {
  provide { bs.base.As("old") } {
    provide { sql.pg.Pooled(pool) } { api.route.run(port, cores)? }
  }
}
```

A third is `bs.base.Also("ledger")` in the same way. A key goes as `Authorization: Bearer …`, or in a header of theirs: `key config.rates_key as "X-Api-Key"`.

## When something is wrong

`bs check` says what is wrong, where, and often what you meant.

```
// wrong.resource.bs
source bank at "https://bank.example"
type Card { last: text }
resource cards of Card {
  read card(id: int) -> Card? from bank.get "/cards/{who}"
  read other(id: int) -> Card? from bnk.get "/cards/{id}"
}
```

```
5:54: `card` takes no `who`
```

## Every word

This is what `bs language resource` prints, and what the language is read by: `[…]` may be left out, `|` is one or the other, and `{…}` is a block.

```
language resource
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

// Where things are: an API of somebody else's, by the address all of it is under, and by the `key` that lets us in, which
// goes as `Authorization: Bearer …`, or as the header after `as`. Both are settings of the app, from a `.config.bs`:
// `source bank at config.bank_url key config.bank_key`. An address may be written out, and a key never is.
// With no address it is another database, which `main` provides by this name, and which is only read.
top source = name:name [at at:expr [key secret:expr [as header:expr]]]

// Data under one name. `of` says what it has many of.
top resource = name:name [of kind:type] body:{call}

// Each call says where it is `from`. A function: `person(id)`, or any value made of what functions answer. An API:
// `bank.get "/cards/{id}"`, where what the path has no place for goes after a `?`. Or a database: `old "SELECT …"`.
// One that may be missing, as `-> Card?` says, is missing when the API answers 404 or the database no row.
// `cache` has what an API answered stand for so long. With a name and no more, it is the function of that name, as it is.
call read = name:name [params:params "->" result:type from what:expr [path:text] [cache long:expr]]

// Does something with one, or with none in particular. What the path has no place for goes in a body of JSON, with an `Idempotency-Key`, the same however
// often it is tried.
call do = name:name [params:params ["->" result:type] from what:expr [path:text]]

// Makes a new one, changes one or removes one, which whoever serves the resource wants to know.
call add = name:name [params:params ["->" result:type] from what:expr [path:text]]
call change = name:name [params:params ["->" result:type] from what:expr [path:text]]
call delete = name:name [params:params from what:expr [path:text]]
```
