# Apps in one file, `.app.bs`

A `.app.bs` file is an app for the people of a business: its tables, who may do what, what is done to a record, its lists and its pages.
Rakt serves it, as one program over SQLite or PostgreSQL, with the screens, forms, search and rules of all of it.

> **Rakt is not open yet**, nor is rakt.dev, so what this section shows cannot be run outside of it for now.

[`examples/tick/tick.app.bs`](../examples/tick/tick.app.bs) is all of one:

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
and whoever did something else to the record meanwhile is not written over ([`examples/repairs`](../examples/repairs/repairs.app.bs)):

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
- [`examples/bloodbank`](../examples/bloodbank/bloodbank.app.bs) has most of what this chapter tells of in 60 lines: roles, a hidden column, actions, a job, a mail, a dashboard and an API.
- Rakt's own Tick, written this way, answers all that Rakt's contract asks of it as the one in Rakt does. Its Repairs differs only in how a day is spelled in what it says.

**A screen of its own** is a `.ui.bs`, which asks the app by the names in it. What each takes and gives comes from the file, so a renamed column is a mistake in the screen at once
([`tick.ui.bs`](../examples/tick/tick.ui.bs), [`repairs.ui.bs`](../examples/repairs/repairs.ui.bs)):

```
source desk at "http://127.0.0.1:4801" of "repairs.app.bs" {
  read repairs     from list repairs            // repairs(tab: "reported"?, like: "boiler"?) -> [Repair]
  read technicians from table Technician
  do   schedule    from action schedule         // schedule(id, technician, visit_on) -> text
}

load all = repairs(like = search)
```

There is `list`, `table`, `row` and `dashboard` to read, and `add`, `edit`, `delete` and `action` to do, each only where the app allows it.

## Dashboards, and signing in

A `dashboard` is figures, charts and short lists on one page, each with a name ([`examples/deals`](../examples/deals/deals.app.bs)):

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
([`deals.ui.bs`](../examples/deals/deals.ui.bs)):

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

## What an app does by itself

A `job` is an action that nobody presses, and a `mail` tells somebody of what was written. [`helpdesk.app.bs`](../examples/helpdesk/helpdesk.app.bs):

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

## Files and pictures

A column of the type `file` holds one, and whoever sends it does so on the page of what it belongs to.
[`carlot.app.bs`](../examples/carlot/carlot.app.bs):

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

In a window it is a `picture`, asked for as whoever signed in ([`carlot.ui.bs`](../examples/carlot/carlot.ui.bs)):

```
component Shot(it: Photo) {
  card it.car description=(it.caption ?? "") {
    picture it.car it.photo height=190         // what it shows, for whoever cannot see it, and where it is
  }
}
```

Of any other API a field says so by its type, `type Car { name: text  photo: picture? }`: a path there, or a whole address. A window cannot
send a file yet, as RaktUI has no way to choose one.

Rakt's own Depot, written this way, gives all 284 answers its contract asks of files.

## Signing up, and a second factor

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

A screen of its own has them too, `sign_in` then saying whether a code is still asked for ([`carlot.ui.bs`](../examples/carlot/carlot.ui.bs)):

```
source lot at "http://127.0.0.1:4803" of "carlot.app.bs" {
  do sign_in    from session sign_in          // sign_in(email, password) -> bool
  do enter_code from session enter_code       // enter_code(code), and enter_backup_code(code)
  do sign_up    from session sign_up          // sign_up(name, email, password)
}

do sign_in(email, password) as needs_code { step = needs_code ? "code" : "sign in" } catch why { problem = why }
```

Rakt's own Jot, written this way, passes all 320 checks of its contract of second factors, and all 220 of that of signing up.

## Addresses for other programs

An `api` in the app gives other programs the same as its screens, as JSON and by the same rules ([`carlot.app.bs`](../examples/carlot/carlot.app.bs)):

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

## Every word

This is what `bs language app` prints, and what the language is read by: `[…]` may be left out, `|` is one or the other, and `{…}` is a block.

```
language app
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

// What the app is called, how it looks and where one is first. All of it but the name may be left out.
top app = title:text [body:{look}]
// A look and a color: `theme lumen accent="#0f766e"`.
look theme = attrs:marks
// The picture beside its name, by the name that has among Phosphor's: `logo "list-checks"`.
look logo = icon:text
// Where the menu is, how wide a page is and what stands over it: `shell top narrow search=false`.
look shell = attrs:marks
// What is typed in a record is saved as one leaves the field, and not by a button.
look autosave =
look home = at:name
// What is in the menu, in this order. Left out it is every list, as they stand here.
look nav = names:marks
// Pages follow what others change.
look live =
// How people sign in: `auth \{ users Person by email  sign_up as reader  two_factor }`, as much of it as there is.
look auth = body:{way}
// Which table they are rows of, by the address they sign in with. A column that points there may say who mail is to.
way users = of:name by column:name
// Whoever proves an address by a mail has an account, and is what this says. Without it an admin makes them.
way sign_up = as role:name
// Each may have a code asked of them after their password, from an app on their phone.
way two_factor =
look timezone = zone:text

// A table. Every row has an `id`, an int, by itself.
top table = name:name body:{column}

// A column: a text, a longtext, an int, number, bool, date or time, one of a few texts, or another table, for a row it points
// at. What is pointed at stays as long as it is; with `cascade` a row goes when it does, and with `set_null` it points at none.
// One that starts from `me`, `today()` or `now()` is written as a row is made, whatever was sent: `sent_by: text = me`.
// In a `file`, `photo: file`, is what somebody sends, and such a row is made by sending one. What it was called is in `photo_name`, or in the
// column that `name=` says; `type=` `size=` and `thumbnail=` keep those as well, and `max="4 MB"` is how large one may be, 10 MB if nothing is said.
column _ = ":" of:type ["=" start:expr] [cascade:flag] [set_null:flag] with:attrs

// What is worked out of the rest of the row, each time it is read: `let late = due_on < today() && !done`.
column let = name:name "=" value:expr

// Some of the rows, under a name that lists, tabs and other conditions go by: `filter open = !done`.
column filter = name:name [says:text] "=" test:expr

// Who may do what: `allow public to edit, delete` where nobody signs in, and else by their role, `allow writer to edit if owner == me`.
// Whoever may `edit` may add as well, and does what the actions do unless some of those are allowed by name; and nothing is written that nobody is allowed to.
column allow = who:expr "to" may:marks ["if" rows:expr]

// What somebody is not shown, nor told by mail: `hide price from member`.
column hide = cols:marks from who:expr

// What a New form asks: `form title, due_on`. Left out it is every column.
column form = cols:marks

// What is done to a row, as a button on it: what each column becomes. It may ask for something first, `(visitor: Person)`,
// go `from` one of a column's few texts `to` another, and hold only `if` something does. All of it is done, or nothing.
column action = name:name [says:text] [asks:params] [from old:type "to" new:type] ["if" test:expr] [body:{act}]

// What a column becomes. A name alone is a column of the row, and what is asked for or has a `let` has a `$`.
act _ = "=" value:expr
act let = name:name "=" value:expr
// How one of the things asked for is asked: under other words, and from where to where, `field minutes "How long" min=1 max=480`.
act field = name:name [says:text] attrs:marks
// What was asked has to hold, or the words are told beside it.
act check = field:name ":" test:expr else say:expr
// What else has to be so, or nothing is done and the words are told.
act require = test:expr else say:expr
act add = table:name body:{set}
act if = test:expr body:{act} [else other:{act}]
// What whoever pressed it is told.
act reply = value:expr
set _ = ["=" value:expr]

// A list of a table's rows, at an address of its own: `list repairs of Repair \{ show title, status  tabs status }`.
top list = name:name [says:text] of table:name attrs:marks [body:{part}]
part show = cols:marks
// A tab of it: a filter by its name, one of the texts a column has, or what holds here, `tab open = !done sort due_on`.
part tab = name:name [says:text] ["=" test:expr] [sort by:marks]
// Several of them, or one for each text that a column may have: `tabs open, done`, `tabs status`.
part tabs = names:marks
part sort = by:marks
// What it may be narrowed by.
part filters = cols:marks
// The column that holds one's own order, by which rows are dragged.
part order = by:name
// Drawn as something else than a table: things to tick off, or a lane for each text a column has.
part checklist = by:name attrs:marks
part board = by:name attrs:marks

// The page of a row: which columns, and what points at it.
top page = of:name attrs:marks [body:{piece}]
piece show = cols:marks
// `same contact` instead is of those that have the same there as this row: `related Deal "More for them" same contact`.
piece related = of:name [says:text] [by via:name] [same as:marks] [body:{part}]
// What was done to it, by whom and when, from what to what.
piece history =
part limit = rows:expr

// Figures, charts and short lists on one page. Each has a name, by which a screen of its own reads it, and says of which rows it is:
// `metric won "Won" = sum(amount) of Deal where won over closed_on`.
top dashboard = name:name [says:text] attrs:marks body:{section}
section description = text:text
section icon = icon:text
// Which days it is of, for whoever looks to choose: `period: "last 30 days" | "last 90 days" = "last 90 days"`. A section follows it that
// says by which column, `over closed_on`.
section period = ":" of:type ["=" start:expr]
// What all of it may be narrowed by.
section filters = cols:marks
// Who may look, where that is not whoever may read all that is in it.
section allow = who:expr "to" right:name
// The sections by name as they stand on the page, a text for each row: `layout "won open late" "months months stages"`.
section layout = first:text [second:text] [third:text] [fourth:text] [fifth:text] [sixth:text] [seventh:text] [eighth:text]
section metric = name:name [says:text] "=" value:expr of table:name [where test:expr] [over day:name] attrs:marks
// How much there is of each: `bar_chart months "Won by month" = sum(amount) of Deal where won by month(closed_on)`.
section bar_chart = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
section line_chart = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
section stacked_bar_chart = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
section donut_chart = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
section scatter_chart = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
section waterfall_chart = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
section heatmap = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
section treemap = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
// The largest first, each with its share, and a table of one by the other.
section ranking = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
section matrix = name:name [says:text] "=" value:expr of table:name [where test:expr] by one:expr ["," two:expr] [over day:name] attrs:marks
// How many get from each step to the next: `funnel way of Deal \{ step "Begun"  step "Won" if won }`.
section funnel = name:name [says:text] of table:name [where test:expr] [over day:name] attrs:marks body:{step}
step step = says:text ["if" test:expr] [optional:flag]
section rows = name:name [says:text] of table:name [where test:expr] [over day:name] attrs:marks [body:{part}]
// A lane for each text of a column, and the rows in it.
section board = name:name [says:text] of table:name [where test:expr] by one:expr [over day:name] attrs:marks [body:{part}]
// One of the lists, as short as `limit` says: `list next "Closing next" of deals tab=closing limit=5`.
section list = name:name [says:text] of list:name attrs:marks
section note = name:name [says:text] text:text attrs:marks
section banner = name:name says:text text:text attrs:marks
// What stands there while there is nothing.
part empty = says:text [text:text] attrs:marks

// What the app does by itself, to one row after another: `job chase of Deal where is_late every weekday at 8:00 as clock \{ … }`. It is set off
// by the clock, by a day or a time the row has, `at starts_at - 1d`, or by what is written, `on add`, `on change of state after 2h`. It may do what
// its role may, and does what stands in its block or what an action does, `do close`.
top job = name:name [says:text] of table:name [where test:expr] [every often:expr] [at hour:expr [":" minute:expr]] [on event:name] [of column:name] [after wait:expr] [as role:name] [do does:name] [body:{act}]
// What somebody is sent word of: `mail yours to doer of Errand on change of doer "\{title} is yours"`. Whom it goes to stands in a column.
top mail = name:name to who:name of table:name [where test:expr] on event:name [of column:name] says:expr

// Addresses for other programs, with JSON: `api "/api/v1" allow seller \{ serve cars at "/cars" }`. Each is asked of the app as whoever sent it, so a
// table's own `allow` and `hide` hold here as they do on a screen, and `allow` of the api only says who may come in at all. One
// may stand in another, and its address goes on from there.
top api = at:expr [allow who:expr] calls:{call}
call api = at:expr [allow who:expr] calls:{call}
// All that there is of a list, by who may: the list, one by its id, a new one, a change, a delete, and each action under its name.
call serve = of:name at at:expr
// One by itself, which goes before what is served: a list, `-> cars(like)`, one row, `-> Car(id)`, or who asks, `-> me`. `show` is what is told
// of each. With `where` only some of them, `-> photos where car_id == $id`; a part of it that is about something left out is left out as well.
call get = at:expr? [asks:params] [allow who:expr] "->" [add:flag] [edit:flag] [delete:flag] [do:flag] of:expr [where test:expr] [show cols:marks]
// What changes something: `-> add Car`, `-> edit Car(id)`, `-> delete Car(id)` and an action, `-> do sell(id)`. With nothing asked for, it asks for
// all that a form would.
call post = at:expr? [asks:params] [allow who:expr] "->" [add:flag] [edit:flag] [delete:flag] [do:flag] of:expr [where test:expr] [show cols:marks]
call put = at:expr? [asks:params] [allow who:expr] "->" [add:flag] [edit:flag] [delete:flag] [do:flag] of:expr [where test:expr] [show cols:marks]
call patch = at:expr? [asks:params] [allow who:expr] "->" [add:flag] [edit:flag] [delete:flag] [do:flag] of:expr [where test:expr] [show cols:marks]
call delete = at:expr? [asks:params] [allow who:expr] "->" [add:flag] [edit:flag] [delete:flag] [do:flag] of:expr [where test:expr] [show cols:marks]

// Rows to begin with, for whoever tries it: `add Person as ana \{ name = "Ana" }`, and then `owner = ana`.
top seed = body:{put}
put add = table:name [as id:name] body:{set}

// What is written here for words that other ways to say this have.
instead model, resource, entity: "write `table Task \{ title: text }`"
instead view, grid: "write `list tasks of Task \{ show title, done }`"
instead command, mutation, method: "what is done to a row is an `action` of its table: `action finish if !done \{ done = true }`"
instead segment, scope: "write `filter open = !done`"
instead column, columns, fields: "write `show title, done`"
instead examples, fixtures, sample: "write `seed \{ add Task \{ title = \"Plan the week\" } }`"
instead return, say, message: "what whoever pressed it is told is `reply \"Booked.\"`"
instead fail, throw, refuse: "write `require left > 0 else \"None is left.\"`, or `check on: $on >= today() else \"…\"` for what was asked"
instead validate, assert: "write `check on: $on >= today() else \"Say a day to come.\"`"
instead insert, create: "write `add Note \{ body = \"Done.\" }`"
instead related_list, has_many: "write `related Note \{ show body }`"
instead widget, panel, tile, kpi: "a figure is `metric won \"Won\" = sum(amount) of Deal where won`"
instead chart: "write `bar_chart months \"By month\" = count() of Deal by month(made_on)`, or `line_chart`, `donut_chart`, `heatmap`"
instead route, router, endpoint, rest: "write `api \"/api/v1\" \{ serve tasks at \"/tasks\" }`"
instead report: "write `dashboard sales \{ metric open = count() of Deal where open }`"
instead register, signup, self_signup, registration: "write `auth \{ sign_up as reader }` in the `app`"
instead sign_up, two_factor, people, users, accounts, login, session: "how people sign in stands in the `app`: `auth \{ users Person by email  sign_up as reader  two_factor }`"
instead save: "write `autosave`"
instead mfa, totp, otp, second_factor: "write `auth \{ two_factor }` in the `app`"
instead cron, schedule, timer, task: "write `job close of Deal where is_late every day at 8:00 \{ … }`"
instead email, notify, notification: "write `mail yours to owner of Deal on change of owner \"\{name} is yours\"`"
once app: "a file is one app"
once seed: "all of them stand together"
```
