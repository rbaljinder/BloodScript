# Routes, `.route.bs`

What is asked over the web, and what is answered: pages, forms, and APIs. This is Bloodwork, the framework, and what an app on the web is mostly made of is a line each.

```
// front.route.bs
import "shop.model.bs"
import "site.html.bs"

style "site.style.bs"
files "public" at "/assets"

page "/" "Bikes" -> Bikes bikes=bikes()
page "/bikes/{id: int}" "{bike.name}" require bike = bike(id) -> BikePage bike=bike

post "/bikes/{id: int}/sell" {
  if do sell(id) { redirect "/" }
  redirect "/bikes/{id}"
}

api "/v1" {
  get "/bikes" -> bikes()
  get "/bikes/{id: int}" -> bike(id)
}
```

```
// shop.model.bs
table Bike { name: text  price: int  sold: bool = false }
query bikes() -> [Bike] { from Bike  where !sold  sort name }
query bike(id: int) -> Bike? { from Bike  where id == $id }
change sell(id: int) -> bool { update Bike { sold = true } where id == $id && !sold }
```

```
// site.html.bs
import "shop.model.bs"
component Bikes(bikes: [Bike]) {
  ul { each b in bikes by b.id { li { a href="/bikes/{b.id}" { = b.name } } } }
}
component BikePage(bike: Bike) {
  h1 { = bike.name }
  form method="post" action="/bikes/{bike.id}/sell" { button { "Sold" } }
}
```

```
// site.style.bs
body { max-width: 44rem  margin: 2rem auto  font: 16px/1.5 system-ui, sans-serif }
```

What a line asks for has a type, in the path, `{id: int}`, or in what is sent, `(name: text, on: date?)`. What cannot be read as that never reaches you.

`main.blood` runs the first of these files, `front.route.run(…)`, and the app is that file with all it imports. [Start here](start.md) has a whole one.

## The lines there are

| | |
|---|---|
| `page "/bench" "The bench" auth -> Bench jobs=board("")` | a component at an address |
| `form "/" "Book a repair" (name: text, …) public -> Book { … }` | a page that asks, and what is done with what was typed |
| `post "/jobs/{id: int}/done" auth { … }` | what a button does |
| `api "/v1" auth { get … post … }` | data for other programs, as JSON |
| `serve orders at "/orders" who=me.id` | in an `api`, all that a [resource](resource.md) has |
| `auth me = person { login "/sign-in" find by_email  logout "/sign-out"  home "/" }` | a session, the page that asks for it, and signing out |
| `auth me = person { login "/sign-in" }` | the same, where the form for signing in is your own |
| `api_keys "/v1/keys" auth` | keys for programs, which act as whoever made them |
| `form … (photo: image) …`, `post … (papers: [file]) …` | what somebody [sends from their own disk](#files-that-are-sent) |
| `style "site.style.bs"` | [the style](style.md) of every page. A sheet that is had already goes by its address, `style "/assets/site.css"` |
| `files "public" at "/assets"` | files as they are |

## What stands in the braces

A `post`, a `form` or a call of an `api` is done line by line, as one transaction, and ends with an answer:

| | |
|---|---|
| `let it = by_email(email)` | gives something a name |
| `require it = order(id)` | not found, a 404, when there is no such order |
| `check sku: !product(sku) else "There is one already."` | says what is wrong with what was sent, by its name. [All that is wrong is told at once](#what-is-told-and-when) |
| `do pay(id)` | calls what changes something |
| `if`, `when`, `each` | as everywhere |
| `to queue "sent" with id` | hands something to a [flow](flow.md), if all of this is kept |
| `limit 10 per 15m by email` | [not too often](#not-too-often) |
| `log "…"` | says something in the log |
| `redirect "/thanks"`, `reply it`, `created id`, `not_found` | the answer, at the end |

- **One that might end without an answer is a mistake**, and so is a `get` or a `page` that changes something.
- **A `page` has no braces.** What it needs stands on its line, before the arrow: `page "/plan" "Plan" (of: int?) let y = of ?? year(today()) -> Year y=y`. `require` may stand there too, in any route.
- **One that only sends on**: `page "/old" "Old" public redirect "/new"`, or with a condition, `page "/in" "Sign in" public redirect "/" if me != none -> SignIn`.
- **A `reply` of something that is missing** is a 404.
- **An address that no line has** is answered with a 404 and one line of text. There is no page of your own for that yet.
- **Your own words**: save what `bs language route` prints as `route.lang.bs` beside your files and change it, as the nearest one is used. `bs expand` shows what a file of yours is written as.

## Held to each other

Once every file is right by itself, `bs check`, `build` and `run` look at them together: an address in an
`href`, an `action` or a `redirect` that no route answers, or only for another method; a name that a form sends and nothing asks for, or that is asked
for and not sent; a queue nobody takes from; a flow that takes something else than what is sent.

```
site.html.bs:58:31: `/pitches/{id}` asks for no `fone`; did you mean phone?
front.route.bs:26:7: nothing answers at `/thank`; did you mean /thanks?
```

Addresses that something else answers, a proxy or Blood of your own, are said once: `external "/blog"`. `bs check a.html.bs a.route.bs` does this for some files
alone. The [compiler that reads `.bs` itself](../README.md#the-direct-path) goes a file at a time, and does not.

## An API

This is from [`examples/store`](../examples/store), which is an API and nothing else:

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

### What it answers

200, or 201 for `created`, or what `status` says; 204 for a call that does something and has nothing to tell, with no `reply`, and 404 for something that
is not there, or that a change on the line itself did not do, `-> do pay(id)`. What is wrong comes as JSON, each `check` by the name that was asked with:

```
422 {"errors":{"sku":["There is a product with that number."],"price":["A price is in cents, from 1."]}}
404 {"errors":{"article":["not found"]}}
401 {"errors":{"token":["Sign in first."]}}
```

A status of its own is said with it: `check sku: !part(sku) else "is taken" status 409`. What is not found goes by the name after its `require`, and
what is wrong with the request and no part of it, as an `id` that is no number, by `request`.

Whatever says it takes `text/html`, as a browser does, is told in words instead.

### For screens and other programs

All of this is one call of [Conduit](../examples/conduit)'s, whose API somebody else wrote down first:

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

### What calls have in common

An `api` may stand in another: its address goes on from there, and it is for whom that one is, needs what that one needs, and has its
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

### Keys

**A program signs in with a key.** `post "/v1/keys"` with a `name`, by somebody signed in, makes one and tells it that once: the database has
only its hash. `Authorization: Bearer key_…` is then whoever made it, with all they may do, making keys included, until
`delete "/v1/keys/ID"`. A key that is not one is a 401, whatever cookie is beside it.

## Forms

A `form` line is two things: the page that asks, and what is done with what somebody sends. This one asks for four things:

```
form "/" "Write to us" (name: text, order: int, message: text, phone: text?) public -> ContactForm action="/" {
  check name: len(trim(name)) > 0 else "Say who you are."
  check order: order > 0 else "Order numbers start at 1."
  to queue "sent" with do contact_save(name, order, message, phone)
  redirect "/thanks"
}
```

When a `check` does not hold, nothing after it is done. The page comes back with what was typed, and with what is wrong beside each field.

### What the page is given

The component gets `values` and `errors`, beside what the line gives it, and takes both as `fields`:

```
component ContactForm(action: text, values: fields, errors: fields) {
  form method="post" action=action {
    input name="name" value=values.name
    if errors.name { p class="wrong" { = errors.name } }
    …
  }
}
```

- `values.name` is what was typed, and `errors.name` what is wrong with it. Each is a `text?`. A name that the form does not ask for does not compile.
- **The first time the page is shown, both are empty.** A box that somebody emptied is `""` and not missing. So **a form that changes something** says
  `value=(values.name ?? car.name)`: what was typed, or else what is kept.
- What the address names, and what `require` found on the line, is there for the page both times.
- A page with one button and nothing to fill in takes `errors: fields` alone, and draws `errors.id`.

### What is told, and when

Everything that is wrong is told at once, each beside its field:

1. **Each value is read as its type.** One that cannot be is told in words that are always the same: `This is a whole number.`, `This is a day, as 2026-12-23.`
2. **An empty box** is `none` where the type has a `?`, as `int?` or `image?`. Where it has none it is `This is needed.`, or, for a `text` that has a `check`, what that
   says in your words.
3. **Each `check`** of what could be read is tried. Of several for one field, the first that does not hold is told.

A `check` may need what another one found. After `check phone: phone else "…"`, the phone is there and no longer a `text?`. In the same way
`check code: bill.open else "…"` after `check bill: bill else "…"` is only tried once there is a bill.

**Two ways to say more in a check:**

- **By [rules](rules.md)**: `check on: may_book(on, me.staff)` needs no `else`, as it tells the `because` of the rule that said no.
- **By what a change did**: `check many: do take(id, many) else "There are not so many left."` When that fails, whatever was done before it in the braces is undone:

```
form "/events/{id: int}" "{event.title}" (name: text, many: int) public
  require event = event(id) -> Buy event=event {
  check name: len(trim(name)) > 0 else "Who is it?"
  do join(id, name)
  check many: do take(id, many) else "There are not so many left."      // nobody has joined then
  redirect "/events/{id}"
}
```

### Sent from another site

A browser that sends a form from somebody else's page gets a 403, and nothing is done. The cookie is `SameSite=Lax` besides. There is no token to put in a form.

[`examples/desk`](../examples/desk) has several forms.

## Who may use what

One line says who the people are and where they sign in. After it, every line of the file, and of every file that imports it, says who it is for, or it does not
compile:

```
auth me = person { login "/sign-in"  logout "/sign-out"  home "/inbox" }     // person(id: int) -> Person? is a query of your model

page "/inbox" "Inbox" auth -> Inbox me=me rows=contact_all()

form "/people" "People" (email: text, name: text, password: text) allow lead -> People me=me rows=people() {
  check email: !by_email(email) else "Somebody here has that address."
  check password: len(password) > 7 else "At least eight characters."
  do hire(email, name, false, hash(password))
  redirect "/people"
}
```

| | |
|---|---|
| `public` | whoever comes, signed in or not |
| `auth` | whoever has signed in. A browser is sent to sign in, and a program told so with a 401 |
| `allow staff`, `allow baker \|\| driver` | of those, the ones who are that. Others get a 403 |
| `allow staff \|\| article.author.id == me.id` | or of whom something holds |

- **`me` is the person**, by the name the `auth` line gives. On a `public` line it may be missing, so a page takes it as `me: Person?` and says `if me { … }`. After
  `require me` it is there.
- **`allow staff`** asks for a column of the people that is a `bool`, `staff: bool`. **`allow baker`** asks for one of what their `role` may be,
  `role: "baker" | "driver"`. A name that is neither does not compile, and something of the same name that is sent with the request is never meant.
- **There is one `auth` in an app.** Two kinds of people are one table, with a `role: "guest" | "staff"`.
- **How the first person comes to be** is in [Start here](start.md#the-first-person).

### Signing in

```
form "/sign-in" "Sign in" (email: text, password: text) public redirect "/inbox" if me != none -> SignIn {
  limit 10 per 15m by email on password else "That is too many tries. Wait a quarter of an hour, and try again."
  let found = by_email(email)
  check password: matches(password, found?.secret) else "That is not the address and password of anybody here."
  require found
  login found.id
  redirect "/inbox"
}
```

- **`hash(password)`** makes what is kept of a password, for a column of the type `secret`. It is Argon2id, as other programs write it.
- **`matches(password, found?.secret)`** holds a password to it. It takes as long when there is nobody by that address, so that the time tells nothing.
- **`login found.id`** signs them in, and `logout` out again. `logout everywhere` ends their sessions on other machines too.
- **A `secret` goes nowhere else.** A page that draws one, or a `reply`, a `to` or a `log` with one anywhere in what it is given, does not compile. In Blood it is a
  `str`, and Blood has to mind it itself.
- **Hashing is slow on purpose**, and holds nobody up: it is worked out with no transaction open. The handler is stopped there, what it did is undone, and it
  is run again from the top with the answer. You see that only if it calls a Blood function that does something of its own.

The browser has a random token, and the database only its hash. Behind a proxy that says `X-Forwarded-Proto: https` the cookie is `__Host-` and `Secure`. What `files` serves is
for everybody.

### Asking about what was found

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

- An `api` in another adds to what is asked there, and `public` ends it.
- What asks about `me` alone is asked before anything of the request is read.
- **When not even that it exists is anybody's business**, let the query ask whose it is: `require mine = order(id, me.id)`. For somebody else that is a 404, where `allow` would
  be a 403.
- **`allow me.firm`**, where the column may be missing, lets in whoever has one, and in the braces it is there.

### Not too often

`limit 10 per 15m by email` lets something be asked ten times in a quarter of an hour for each e-mail address. After that the answer is a 429 with `Retry-After`, and nothing
is done.

- **`by`** is what they say, or who they are, `by me.id`. Without it, all who ask are counted together.
- **`on password`** says which field of a form it is told beside. It is needed when `by` names no field of that form.
- **It stands first in the braces.** Only who may, `require` and a `redirect … if …` may come before it.
- **Whatever uses `matches` has to have one.** Once somebody is signed in, their count begins at nothing again.
- **It counts addresses and not places**: somebody who knows an address can keep its owner from signing in for as long as they go on. Whoever is signed in already stays so.

## Files that are sent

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

## Services of your own

What reaches outside in the app's own way, a mailer or a till, is a service in Blood:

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

`do` stands before what changes something: a change of a model, and a function like this one, that says `needs` or `fails`. One that says neither is asked as any function is, with no `do`.

The need goes up through every file that has this one, to the app's `run`. `main` provides it one way, and does not compile without:

```
provide { …, post.Folder("receipts") } { … api.route.run(port, cores)? }
```

A test provides another, which keeps the letters to be read: [`examples/store/background_tests.blood`](../examples/store/background_tests.blood), run with
`bs test`. One that `fails` is tried again as the rest of its flow is; one that always answers leaves that out,
`use rate(of: text) -> number? from "post.rate" needs "post.Rates"`. Either takes several services, with commas between. What a request asks of
somebody far away, others wait for: hand it to a `queue`, and let a flow do it.

## Over several files

A file imports another, and what is in that one is part of the app too, its
pages, its API and its flows, whatever it imports itself included:

```
import "auth.route.bs"     // the session, which every file imports that says who may use what is in it
import "bench.route.bs"
import "api.route.bs"
import "flows.flow.bs"
```

`run` of the first is then the whole app. Files are held to each other as the lines of one are: two that take the same address
or queue are a mistake, and so is one, however far down, that people can ask and that does not say who may. A message that waits for a flow
knows it by its file and its name. Before you rename a flow or move it to another file, let what waits for it be done.
[`examples/workshop`](../examples/workshop) is a whole app of such files: bookings, quotes, parts, staff, an API and its flows.

## When something is wrong

`bs check` says what is wrong, where, and often what you meant.

```
// wrong.route.bs
type Bike { id: int  name: text }
use bike(id: int) -> Bike? from "shop.bike"
use sell(id: int) -> bool from "shop.sell" fails

api "/v1" {
  get "/bikes/{id: int}" -> bike(it)
  get "/bikes/{id: int}/sell" { do sell(id)  reply bike(id) }
  post "/bikes" (name: text) {
    check nam: name != "" else "Say what it is."
  }
}
```

```
7:34: there is no `it` here; did you mean id?
8:33: a `get` changes nothing, as a browser may ask again or ahead: use `post`
10:11: what is asked has no `nam`; did you mean name?
```

## Every word

This is what `bs language route` prints, and what the language is read by: `[…]` may be left out, `|` is one or the other, and `{…}` is a block.

```
// The web in a line each: pages, forms, an API, and signing in.
language route
start top

// Who is signed in: a query that has them by their id, and the address where they sign in, which whoever has not is
// sent to. With `find`, a query that has them by their e-mail address, the page there is written too; without it that is
// a `form` of the app's own. A `post` to the address of `logout` signs them out, `home` is where they are once in, and it
// `expires` after 30 days if nothing is said.
top auth = me:name "=" by:name "\{" login at:expr [find mail:name] [logout out:expr] [home home:expr] [expires long:expr] "}"

// Keys for programs, which act as whoever made them: `Authorization: Bearer key_…`. A post of a `name` makes one and tells
// it once, a get lists them, and a delete of `/ID` ends one.
top api_keys = at:expr held:*{need}

// Who may, once people sign in: anybody, whoever has signed in, or of those the ones who are something, `allow staff || baker`, or of whom
// something holds, `allow it.by.id == me.id`. A name by itself is a column of theirs that is a bool, or one of what their `role` may be.
// Whoever has not signed in is sent to where they can, or told what stands after `else`, and whoever may not is told
// so. An address in another goes by what is said there as well, unless it is `public`.
need public =
need auth = ["else" no:expr]
need allow = [field:name ":"] test:expr ["else" say:expr]
// What a line needs, as many of them as there are: `require job = card(id) allow job.owner.id == me.id`. What is not there, or
// does not hold, is not found.
need require = [name:name "="] value:expr
// What the page needs under a name of its own, and what is checked as well: `let cost = price(id)`.
need let = name:name "=" value:expr
// Goes to another address instead, always or `if` something holds: `redirect "/mine" if me != none`.
need redirect = at:expr ["if" test:expr]

// The files of a folder, served as they are.
top files = folder:expr at at:expr

// What is under this address is answered by something beside this app, so a link there is no mistake: `external "/blog"`.
top external = at:expr

// The style of every page, said once in an app: `"site.style.bs"`, which is served by itself, or the address of a sheet that is had already.
top style = sheet:file

// A page at an address, who may see it, and what it needs, by `require`: when that is not there, neither is the page. What changes
// in an address stands there with what it is, `"/orders/{id: int}"`, and with nothing said it is a text. One
// that only sends elsewhere has no arrow: `page "/cakes" "Cakes" public redirect "/"`.
top page = at:expr title:expr [asks:params] held:*{need} ["->" show:name props:attrs]

// A page that asks, and what is done with what was typed. Until all of it is right the page comes back as it was typed.
// What is in the address, `form "/events/{id: int}"`, is there for the page as well: `require event = event(id)`. So is what a
// `let` on the line finds, `let cost = price(id)`, for the page and for what is checked.
top form = at:expr title:expr [asks:params] held:*{need} "->" show:name props:attrs body:{step}

// What a button does.
top post = at:expr [asks:params] held:*{need} body:{step}

// What several APIs have in common, said once: `base open = "/api" cors auth`, and then `api "/shops" extends open { … }`, in
// this file or in one that imports it.
top base = name:name "=" at:expr [cors:flag] held:*{need}

// What is at the address itself says none, `get -> it`, and nor does an API that only has something in common: `api allow owner { … }`.
// An API may stand in another. Its address goes on from there, and so does what is required; what else it does not say is as
// it is there.
nest api = at held [base]

// Data, for other programs: every call under one address, who may make them, and what all of them require. With `cors` a page of any other site may ask it, by a key or a token and never
// by a cookie.
top api = at:expr? [extends base:name] [cors:flag] held:*{need} calls:{call}

// `get`, `post`, `put`, `patch` or `delete`: what it takes, who may when that is not everybody the API is for, and
// what is answered. What it needs is asked by `require`, as for a page. Nothing found is 404, and a change with nothing to say is 204. What is wrong is told as JSON.
// With `in article`, what is asked stands under that name in the body: `{"article": {"title": "…"}}`. And `sent.title`
// tells whether it was there at all, which a `null` is too.
call _ = at:expr? [asks:params] [in under:name] held:*{need} ["->" gives:expr] [status code:expr] [body:{step}]

// All of a resource: a list, one by its id, and what is done with one. What is given here is not asked for, so
// `who=me.id` keeps each to their own. A call written out for the same address stands in place of this.
call serve = of:name at at:expr held:*{need} given:attrs

// What was asked has to hold, or the words are told beside it. Checks that stand together are all tried. One may be a
// change, `check code: do admit(code) else …`, and when one fails whatever was done before it is undone. One that asks a
// set of `rules`, `check on: may_book(on)`, tells their reason when it says nothing itself.
// `status 409` is for one that says more than that something was not right. In an `api` it may then be about anything.
step check = field:name ":" test:expr ["else" say:expr] [status code:expr]
// How often one may ask, `by` what they say or who they are, or all of them together. It is told beside what it goes `by`,
// or the field it is `on`.
step limit = times:expr per span:expr [by whose:expr] [on field:name] ["else" say:expr]
step let = name:name "=" value:expr
// What the rest needs, `require job = card(id)` or `require job.open`: when it is not there, or does not hold, it is not found.
step require = [name:name "="] value:expr
// The same as on the line, for what is known only here.
step allow = [field:name ":"] test:expr ["else" say:expr]
step if = test:expr body:{step} [else other:{step}]

// For each of a list.
step each = item:name in list:expr [where test:expr] body:{step}

// Whatever changes something is called with `do`, here and wherever its answer is wanted: `let id = do open(name)`.
step do = what:expr
// To a `queue` or a `topic` of this app, `files` in a folder, another program by `http`, or a broker, by `kafka` or `sqs`.
step to = by:name at:expr [with value:expr] [after wait:expr] headers:attrs
step log = what:expr

// Signs in whoever has this id, or whoever is there out: in this browser, or `everywhere`. A program has no browser, and is
// given what to send from then on, `Authorization: Bearer …`: `login found.id as token`. `token()` is what it sent.
step login = id:expr ["as" token:name]
step logout = [everywhere:flag]

step reply = value:expr [status code:expr] [also [as by:name] then:{step}]
// The same with 201, for something there was not before. `also { … }` is done with what is told, which is `it` there, before
// that is sent: `created do write(title) also { to topic "published" with it }`, or `also as id { … }`.
step created = value:expr [also [as by:name] then:{step}]
step not_found =
step redirect = at:expr

// What is written here for words that other ways to make a site have.
instead "\{": "a page has no block: what it needs stands on its line, `page \"/year\" \"A year\" auth let y = year(today()) -> Year y=y`, `redirect \"/\" if me != none` as well"
instead get, put, patch, delete: "data for other programs goes in an `api`: `api \"/v1\" \{ get \"/orders\" -> orders() }`"
instead route, router, endpoint, app, controller: "each address has a line: `page`, `form` or `post`, and calls for other programs in an `api`"
instead authenticate, session: "write `auth me = person \{ login \"/sign-in\" find by_email  logout \"/sign-out\"  home \"/\" }`"
once auth: "one table of people signs everybody in, with a column for what each is, `role: \"guest\" | \"staff\"`, and `allow staff` says who may"
instead signin: "who signs in is said once, `auth me = person \{ login \"/sign-in\" find by_email }`, and a step of your own does it by `login found.id`"
instead for: "who may is `public`, `auth` or `allow staff`, and each of a list is gone through by `each job in jobs \{ … }`"
instead keys, tokens: "write `api_keys \"/keys\" auth`"
instead signout: "write `logout`"
instead guard, authorize, only, permit: "who may stands in the line: `page \"/bench\" \"Bench\" allow staff -> Bench`"
instead validate, assert, ensure: "write `check name: len(name) > 0 else \"Say who you are.\"`"
instead filter, where: "write `require total > 0`: when it does not hold it is not found"
instead go, navigate: "write `redirect \"/orders\"`"
instead return, answer, respond, send, json, response: "write `reply total`"
instead render, show, view, component: "a page is drawn by what stands after its arrow: `page \"/\" \"Orders\" -> Orders orders=orders()`"
instead notfound, missing, abort, error, fail: "what is not there is `not_found`, and what is wrong is said by a `check`"
instead queue, topic, publish, emit, enqueue: "what goes somewhere goes `to` it: `to queue \"stock\" with line`"
instead call, run, set: "what changes something is called with `do`: `do pay(id)`"
instead retry, once, gather: "that is for a flow: send it `to` a `queue`, and have a `flow` take it from there"
instead serve, static, assets: "write `files \"public\" at \"/assets\"`"
instead throttle, ratelimit: "write `limit 10 per 15m by email`"
instead css, stylesheet: "write `style \"site.style.bs\"`"
instead choose: "write `when it.state \{ \"paid\" -> …  else -> … }`, or `if a \{ … } else \{ … }`"
instead group, prefix, resource, mount, scope: "what several calls have in common stands on their `api`, and one may stand in another: `api \"/shops/\{id: int}\" require shop = shop(id) \{ … }`"

write auth as html {
  $if mail {
    component SignIn(error: text?) {
      form class="card" method="post" action=$at {
        h1 { "Sign in" }
        label { "E-mail" input name="email" type="email" required }
        label { "Password" input name="password" type="password" required }
        if error { p class="error" { = error } }
        button { "Sign in" }
      }
    }
  }
}

write auth as web {
  session $me from $by at $at $if long { for $long } $else { for 30d }

  $if mail {
    route sign_in { from get $at  public  answer SignIn titled "Sign in" }

    route signed_in {
      from post $at (email: text, password: text)
      public
      limit 10 per 15m by email on password
      let found = $mail(email)
      check password: matches(password, found?.secret) else "That is not the address and password of anybody here."
      check password: found else "That is not the address and password of anybody here."
      wrong { answer SignIn error=errors.password titled "Sign in" }
      login found.id
      $if home { redirect $home } $else { redirect "/" }
    }
  }

  $if out { route sign_out { from post $out  public  logout  redirect $at } }
}


write api_keys as web {
  type KeyMade { key: text  name: text }
  route keys${at} { from get $at  auth  $held  reply keys_of(who_.id) }
  route key_made${at} {
    from post $at (name: text)
    auth  $held
    check name: len(trim(name)) > 0 else "Say what it is for."
    reply KeyMade { key = do new_key(who_.id, name)  name } status 201
  }
  route key_dropped${at} { from delete "$at/{id: int}"  auth  $held  require do drop_key(who_.id, id)  reply keys_of(who_.id) }
}

write files as web { files $folder at $at }
write external as web { external $at }
write style as web { style $sheet }

write page as web {
  route page${at} {
    from get $at $if asks { ($asks) }
    $held
    $if show { answer $show $if props { $props } titled $title }
  }
}

write form as web {
  route form${at} {
    from get $at
    $held
    answer $show $props titled $title
  }
  route sent${at} {
    from post $at $if asks { ($asks) }
    $held
    wrong {
      $held
      answer $show $props values=values errors=errors titled $title
    }
    $body
  }
}

write post as web {
  route post${at} { from post $at $if asks { ($asks) } $held $body }
}

write api as web {
  $if cors { cors $at }
  $each _ in calls {
    route ${word}${api.at}${at} {
      from $word "${api.at}$at" $if asks { ($asks) } $if under { in $under }
      $api.held
      $held
      $if body { $body }
      $if gives { reply $gives $if code { status $code } } $else { nothing }
    }
  }
  $each serve in calls {
    serve $of at "${api.at}$at" $api.held $held $given
  }
}

write check as web { check $field: $test $if say { else $say } $if code { status $code } }
write limit as web { limit $times per $span $if whose { by $whose } $if field { on $field } $if say { else $say } }
write step let as web { let $name = $value }
write step require as web { require $if name { $name = } $value }
write need public as web { public }
write need auth as web { auth $if no { else $no } }
write need allow as web { allow $if field { $field: } $test $if say { else $say } }
write step allow as web { allow $if field { $field: } $test $if say { else $say } }
write need require as web { require $if name { $name = } $value }
write need let as web { let $name = $value }
write if as web { if $test { $body } $if other { else { $other } } }
write each as web { each $item in $list $if test { where $test } { $body } }
write do as web { do $what }
write to as web { to $by $at $if value { with $value } $if wait { after $wait } $headers }
write log as web { log $what }
write step login as web { login $id $if token { as $token } }
write logout as web { logout $if everywhere { everywhere } }
write reply as web { $if then { let $if by { $by } $else { it } = $value $then reply $if by { $by } $else { it } } $else { reply $value } $if code { status $code } }
write created as web { $if then { let $if by { $by } $else { it } = $value $then reply $if by { $by } $else { it } } $else { reply $value } status 201 }
write not_found as web { not_found }
write need redirect as web { $if test { if $test { redirect $at } } $else { redirect $at } }
write step redirect as web { redirect $at }
```
