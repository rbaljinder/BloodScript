# BloodScript on a page

An app is many small files, `NAME.KIND.bs`, and each imports the ones it uses. Things on one line are told apart by a space, and need no
commas, but for a list that is written on one line, `[1, 2]`. `//` starts a comment. These files are a whole app, and `bs check *.bs` holds them to each other.

```
// bakery.model.bs : what is kept. Every row has an `id`, an int, by itself.
// A few texts with a name, or `kind: "sweet" | "savoury"` in place; anything else is a mistake wherever one is wanted.
type State = "new" | "paid" | "fetched"
table Person { email: text unique  name: text  staff: bool = false  secret: secret  orders: [Order] }
table Cake   { name: text unique  price: int  kind: "sweet" | "savoury" = "sweet"  left: int = 0 }
table Order  { by: Person  on: date  made: time = now()  state: State = "new"  note: text?  code: text = uuid() unique  lines: [Line] }
table Line   { order: Order  cake: Cake  count: int  unique order, cake }

// A query answers with a type of your own, and reads what that has: columns, rows it points at, lists of rows, or a `let`.
// In a query, and in what a change does to a row or puts in a new one, a name is a column, and `$name` what was passed in.
type OrderSummary { id: int  on: date  state: State }
type OrderCard  { ...OrderSummary  code: text  by: Buyer  lines: [LineInfo]  cakes: int }   // all that OrderSummary has, and more
type Buyer { name: text  email: text }
type LineInfo  { count: int  cake: CakeInfo }
type CakeInfo  { name: text  kind: Cake.kind }
type Month { month: date  orders: int  paid: int }
type CakeCount  { cake: int  count: int }

query cakes(kind: Cake.kind?) -> [Cake] { from Cake  where kind == $kind if $kind  sort name }
query cake(id: int) -> Cake? { from Cake  where id == $id }
query person(id: int) -> Person? { from Person  where id == $id }
query by_email(email: text) -> Person? { from Person  where email == $email }
query orders(who: int, page: int = 1) -> [OrderCard] {
  from Order
  where by.id == $who && state != "fetched"
  let cakes = sum(lines.count where cake.kind == "sweet")
  where cakes > 0
  sort on desc
  skip ($page - 1) * 20
  limit 20
}
// A query may ask more of the rows that another has, with an order and a `limit` of its own.
query all() -> [OrderCard] { from Order  let cakes = sum(lines.count) }
query on_day(on: date) -> [OrderCard] { from all()  where on == $on  sort made }
query order(code: text) -> OrderCard? { from all()  where code == $code }
query order_count(who: int) -> int { from Order  where by.id == $who  count() }
query months(year: int) -> [Month] {
  from Order
  where year(on) == $year
  group month = month_start(on)
  let orders = count()
  let paid = count(where state != "new")
  sort month desc
}

change create_account(email: text, name: text, secret: secret) -> int { add Person { email  name  secret } }
change pay(id: int) -> bool { update Order { state = "paid" } where id == $id && state == "new" }
// All of it or nothing: `else rollback` undoes what came before, so the answer may be missing.
change order_cakes(who: int, on: date, wants: [CakeCount]) -> int? {
  each w in wants { update Cake { left = left - $w.count } where id == $w.cake && left >= $w.count else rollback }
  add Order as it { by = $who  on }
  each w in wants { add Line { order = $it  cake = $w.cake  count = $w.count } else rollback }
}
// A change may do another, which is then part of it: this pays for the order at once, or does neither.
change order_paid(who: int, on: date, wants: [CakeCount]) -> bool {
  let it = do order_cakes(who, on, wants)
  require it
  do pay(it) else rollback
}
```

```
// price.rules.bs : a decision, the first line that holds.
rules discount(total: int, orders: int) -> int {
  when total >= 10000 -> round(total * 10 / 100) because "a tenth off a large order"
  when orders > 9     -> 200                     because "you come here often"
  else -> 0
}
// The same as a table: a column each, `_` for whatever it is, and the answer after the last bar.
rules days_ahead(cakes: int, kind: text) -> int {
  | cakes  | kind    |
  | > 20   | _       | 5
  | 5..20  | "sweet" | 3
  | _      | _       | 1
}
// With `sum`, every line that holds counts, and all their reasons are told. A `let` names a value for the lines after it.
rules delivery(kilos: number, on: date) -> int sum {
  let boxes = ceil(kilos / 10)
  always 400 because "We drive in town for 4 euros."
  when boxes > 1        -> (boxes - 1) * 200 because "{boxes} boxes, and each after the first is 2 more."
  when weekday(on) == 6 -> 150               because "Saturdays are 1.50 more."
  max 1500 because "It is never more than 15."
}
rules can_order(on: date, today: date, staff: bool) -> bool {
  when staff            -> true
  when on < today       -> false because "That day is over."
  when weekday(on) == 7 -> false because "We are closed on Sundays."
  else -> true
}
```

```
// auth.route.bs : one table of people signs everybody in, once in an app, in a file that the others import.
import "bakery.model.bs"
auth me = person {
  login "/sign-in" find by_email
  logout "/sign-out"
  home "/mine"
}
```

```
// front.route.bs : each address, who may use it, and what it shows or does.
import "auth.route.bs"
import "bakery.model.bs"
import "price.rules.bs"
import "background.flow.bs"
import "shop.html.bs"

style "bakery.style.bs"

page "/" "Cakes" (kind: Cake.kind?) public -> Shop cakes=cakes(kind) kind=kind
page "/mine" "My orders" auth -> MyOrders me=me orders=orders(me.id)
page "/orders/{code}" "Order {it.id}" public require it = order(code) require it.state != "fetched" -> OrderView order=it
page "/today" "Today" allow staff -> DayOrders orders=on_day(today()) months=months(year(today()))

form "/join" "Join us" (email: text, name: text, password: text) public -> SignUp {
  limit 5 per 1h by email else "Too many tries. Wait an hour."
  check email: contains(email, "@") && !by_email(email) else "That address will not do, or somebody has it."
  check password: len(password) > 7 else "At least eight characters."
  login do create_account(email, name, hash(password))
  redirect "/mine"
}
form "/order/{id: int}" "Order" (on: date, count: int) auth require cake = cake(id) -> OrderForm cake=cake today=today() {
  let ahead = days_ahead(count, cake.kind)
  check on: can_order(on, today(), me.staff)
  check on: on >= today() + ahead * 1d else "We need {ahead} days for that."
  check count: count > 0 else "One, or more."
  let made = do order_cakes(me.id, on, [CakeCount { cake = id  count }])
  check count: made else "There are {cake.left} left."
  to queue "ordered" with made
  redirect "/mine"
}
post "/orders/{id: int}/pay" allow staff {
  if do pay(id) { to topic "paid" with id }
  redirect "/today"
}

page "/cakes" "Cakes" public redirect "/"

api_keys "/api/keys" auth
api "/api" auth {
  get  "/cakes" (kind: Cake.kind?) public -> cakes(kind)
  get  "/off" (total: int) -> explain(discount(total, order_count(me.id)))
  post "/orders" (on: date, wants: [CakeCount]) {
    limit 30 per 1h by me.id on wants
    let id = do order_cakes(me.id, on, wants)
    check wants: id else "We have not got all of that."
    created id
  }
  // One inside another has its address, who it is for, and what it requires.
  api "/desk" allow staff {
    post "/orders" (on: date, wants: [CakeCount]) {
      check wants: do order_paid(me.id, on, wants) else "We have not got all of that."
    }
    api "/orders/{code}" require it = order(code) {
      get  -> it
      post "/pay" -> do pay(it.id)
    }
  }
}
```

```
// shop.html.bs : HTML, `name attribute=value { what is inside }`. `= x` draws a value, and `"… {x} …"` a text.
import "bakery.model.bs"

// One with a `state` is drawn by the server as any is, and goes on in the browser: `value=kind` goes both ways, what is done `on click` changes
// the state, and `load` asks the address of the page again, `/?kind=sweet`, when what it goes by is another. Only what is used here is sent.
component Shop(cakes: [Cake]) {
  state { kind: Cake.kind?  likes: [Like] }
  load cakes by kind
  h1 { "Cakes" if kind { ", only {kind}" } }
  select value=kind aria-label="Kind" { option value="" { "All" }  option value="sweet" { "Sweet" }  option value="savoury" { "Savoury" } }
  ul { each c in cakes by c.id {
    let gone = c.left == 0
    li class=(gone ? "gone" : "here") { a href="/order/{c.id}" { = c.name }  " {euros(c.price)}" }
    Heart on like { if count(likes where it.cake == c.id) == 0 { add likes { cake = c.id  name = c.name } } else { delete likes where cake == $c.id } }
  } }
  if count(likes) > 0 { p { "You like {join(likes.name, ", ")}." } }
}
type Like { cake: int  name: text }
// What is for whoever draws it is an `action`, done by `do`. This one remembers nothing, so it is the same as a part of the component around it.
component Heart(like: action) { button type="button" { "♥" } on click { do like } }
// What comes with one is said there, `pick: action(id: int)`, done by `do pick(cake.id)` and seen to by `Row cake=c on pick(id) { … }`.
// A library in JavaScript: `use component Chart(bars: [Bar], pick: action(name: text)) from "chart.js"`, where `chart.js` has `export function Chart(element, props, does)`,
// answers with `{ update(props), remove() }` and calls `does.pick(name)`. It is drawn as any other, and its block is there until the script is.
// `send` asks a `post` of the app and stays on the page. What is loaded is asked for again after it, and what `update orders` showed until then is taken back if it failed.
// `loading`, `sending` and `failed` are what the component waits for. `in address push`: `?tab=paid`, and the way back goes through it.
component Till(orders: [OrderCard]) {
  state { tab: "new" | "paid" = "new" in address push  said: text = "" }
  load orders
  each o in orders where o.state == tab by o.id {
    button type="button" disabled=sending { "Paid: {o.id}" } on click {
      update orders { state = "paid" } where id == $o.id
      send "/orders/{o.id}/pay"                         // and what goes along: `send "/orders" { cake = c.id }`
      then { said = "{o.id} is paid." }
      catch why { said = why }
    }
  }
  if said != "" { p { = said } }
}
component MyOrders(me: Person, orders: [OrderCard]) { h1 { "Hello {me.name}" }  each o in orders by o.id { OrderView order=o } }
component OrderView(order: OrderCard) {
  article { h2 { "{order.cakes} cakes for {order.on}, {order.state}" }
    each l in order.lines { p { "{l.count} × {l.cake.name}" } } }
}
component DayOrders(orders: [OrderCard], months: [Month]) {
  each o in orders by o.id { OrderView order=o  if o.state == "new" { form method="post" action="/orders/{o.id}/pay" { button { "Paid" } } } }
  each m in months by m.month { p { "{format(m.month, "MMMM")}: {m.orders}, {m.paid} of them paid" } }
}
// What a `form` line shows takes `values: fields, errors: fields` as well: what was typed, and what is wrong with it, by the names it asks for.
component SignUp(values: fields, errors: fields) { form method="post" action="/join" {
  Field name="email" label="E-mail" value=values.email error=errors.email
  Field name="name" label="Name" value=values.name error=errors.name
  Field name="password" label="Password" type="password" error=errors.password
  button { "Join" }
} }
component OrderForm(cake: Cake, today: date, values: fields, errors: fields) { form method="post" action="/order/{cake.id}" {
  Field name="on" label="For" type="date" value=(values.on ?? "{format(today, "YYYY-MM-DD")}") error=errors.on
  Field name="count" label="How many" type="number" value=values.count error=errors.count
  button { "Order {cake.name}" }
} }
component Field(name: text, label: text, type: text = "text", value: text?, error: text?) {
  label { = label  input name=name type=type value=value required  if error { strong { = error } } }
  // How this component looks, and no other. It may use the names of the app's style.
  style {
    label { display: grid  gap: calc(gap / 4) }
    strong { color: crust }
  }
}
fn euros(cents: int) -> text = "{fixed(cents / 100, 2)} €"
```

```
// bakery.style.bs : CSS, a line for each property, with names for what is said more than once. It is what every page looks like.
theme { cream = #fbf6ee  crust = #8a4b1c  gap = 1rem  edge = 1px solid crust }

body { background: cream  font: 16px/1.5 system-ui, sans-serif  margin: 0 auto  max-width: 44rem  padding: gap }
a { color: crust  &:hover { text-decoration: none } }     // `&` is what the block round it is about
li {
  padding: calc(gap / 2) 0
  border-bottom: edge
  &.gone { opacity: 0.5 }                                 // a class has its dot, and an element has none
  &.here a { font-weight: 600 }
}
on phone { body { padding: calc(gap / 2) } }              // `tablet` `desk` `print` `below 50rem` `above 50rem`
```

```
// background.flow.bs : what happens by itself. It starts where something arrives or by the clock, and takes a step for each arrow.
import "bakery.model.bs"
import "services.resource.bs"
import "bakery.config.bs"

flow on_ordered from queue "ordered" as id: int retry 5 after 1m
  -> log "order {id}"
  catch why -> to files "look-at-these" with "{id}: {why}"
flow on_paid from topic "paid" as id: int -> log "order {id} is paid"
flow remind every day at 7:30 -> each o in on_day(today() + 1d) where o.state == "new" { do email_buyer(o, "Tomorrow") }
// One that takes something is a step of others, here or in a file that imports this one.
flow email_buyer(o: OrderCard, when: text)
  -> require contains(o.by.email, "@")
  -> do send_email(o.by.email, "{when}: {o.cakes} cakes, {config.site}/orders/{o.code}")
flow report every month at 6:00 -> let last = add_months(month_start(today()), -1) -> to files "months" with months(year(last))
```

```
// orders.ui.bs : the screens of an app, over RaktUI. Not a page of HTML: a window of its own, or a canvas on a page.
type Order { id: int  by: text  cakes: int  state: State  on: date }
type State = "new" | "baked" | "gone"

state {
  orders: [Order] = []
  search: text = ""
  current: Order?
  by: text = ""
  cakes: int = 1
  night: bool = false
}
theme lumen teal dark=night

action add_order(who: text) {
  add orders { by = who  cakes  state = "new"  on = today() }
  toast "Taken" good description=who
  go all
}

app "Bakery" description="Orders" width=1200 height=800 {
  page all "Orders" icon=package count="{count(orders)}" {
    input "Search" search leading=magnifying_glass clearable framed
    table "Orders" each o in orders where contains(lower(o.by), lower(search)) by o.id choose_columns {
      column "By" = o.by sortable { person o.by sm }
      column "State" = o.state badge tone=(o.state == "baked" ? good : neutral)
      open { current = o }
      bulk "Baked" icon=check { o.state = "baked" }
    } else { empty_state "No orders" description="Take one first." }
  }
  page new "New order" icon=plus {
    card { form {
      text_field "Who for" by required
      number_input "Cakes" cakes framed
      form_actions { button "Take it" primary disabled=(by == "") { do add_order(by) } }
    } }
  }
  drawer "Order" current {
    Line title="By" { text current.by }
  } footer { button "Close" outline { current = none } }
}

component Line(title: text) { row { text title muted  space  slot } }
```

```
// bakery.config.bs : what is another where the app runs. `ORDERS_KEY` and the rest are variables there, or lines of `.env` on your desk.
config {
  port: int = 8080
  site: url = "http://localhost:8080"
  orders_url: url = "http://localhost:8080/api"
  orders_key: secret
  mail_from: text?
  log: "quiet" | "loud" = "loud"
}
for production { site = "https://bakery.example"  orders_url = "https://bakery.example/api"  log = "quiet" }
```

```
// counter.ui.bs : an app that asks the API of `front.route.bs`: the routes there say what each call takes and answers, and bring their types.
import "bakery.config.bs"

source bakery at config.orders_url of "front.route.bs" key config.orders_key {
  read find  from get "/cakes"
  do   order from post "/orders"
}
state { search: text = "" }
load cakes = find()

app "Counter" {
  input "Search" search
  loaded cakes {
    each c in cakes where contains(lower(c.name), lower(search)) by c.id {
      row {
        text c.name
        space
        button "One for today" disabled=sending {
          do order(today(), [CakeCount { cake = c.id  count = 1 }]) { toast "Ordered" good }
        }
      }
    } else { text "No such cake" }
  }
}
```

```
// services.resource.bs : what somebody else has or does, as if it were the app's own: `do send_email(…)` in a flow, `flour()` in a route.
source mill at "https://mill.example/v1"
source sender at "https://mail.example/v1"

type Flour { kind: text  sacks: int }

resource mill_service {
  read flour() -> [Flour]                from mill.get "/flour"
  do   refill(kind: text, sacks: int)    from mill.post "/orders"
}
resource email_service {
  do   send_email(to: text, say: text)         from sender.post "/letters"
}
```

**To begin with components**: `bs add design` writes `design.html.bs` (`Button`, `Field`, `Card`, `Dialog`, `Toast`, …) and `design.style.bs`, to `import` and to change. **To run it**: `bs new bakery` makes an app, `bs run` in it builds and starts it; `bs check *.bs` holds these files to each other.

**Told from outside.** `config` is a value to whoever imports a `.config.bs`: `config.port`, `config.env == "production"`. What has no value there has to be set, or the app does not start. A `secret` has none, ever, and is
only for what lets the app in somewhere. A setting is a `text`, `url`, `int`, `number`, `bool`, `date` (`opens: date = date("2026-05-01")`), `secret`, one of a few texts, `[text]` or `[int]`. A page, a component and a rule are handed what they need of it, `-> Front sizes=config.sizes`.

**An API** that is somebody else's says itself what it takes: `source wire at "https://api.wire.example" { read rate(from: text) -> Rate? from get "/rates/{from}" }`. A `load` stands at the top, with a condition if it
has one, `load one = find(id) if current`, and is asked for again when what it is asked by changes, and after a `do` that sends something. `loaded one { … } else { … }` draws it, and is where it is there: anywhere else one thing is still `T?`, and a list is empty. An app whose pages wait for something says it before the first of them, `require who else { … }`: the block is the whole window until then, a form to sign in with, and in the pages `who` is there.
What stands after the `else` is said when there is none, or none in the list, and an `each` has one too, on a page as on a screen. The types come with the routes: a screen may import a `.rules.bs` of the server for its `fn`s, and a type that both know is one.

**In a `.ui.bs`** a word is a RaktUI component by its own name, then what it says, what it is about, and what it takes: `select "State" only placeholder="Any"`. A word of RaktUI's stands by itself, with no quotes, `badge "Late" critical` `theme lumen teal`, and
has its name before it where that tells what it is for, `icon=check`, or where it is worked out, `tone=(late ? critical : neutral)`. The smaller words under the first are `description=`, wherever there are any. A control changes what it is about in the `state`; a `button` says what it does. A component may have a `state` of its own, one for each place it is drawn in (with a `table` or a `board` about it, it is drawn in one place), draws its block at `slot`,
and is handed something to do as `drop: action`, `drop=do forget(it.id)`, done by `do drop`. `on fill { … }`, given nothing, is `do fill`. `dialog` `drawer` and `confirm` stand in the `app` or a `page`, never in a component, and are open while what they are about
is there, or `true`: in their title and their block it is there, with no `if` and no `?.` to ask it. Enter in a `form` does what its button does, the `primary` one where there are more, or that of the `dialog` it is in. In a button's `disabled=sending`, `sending` is true from a `do` that asks an API until it has answered.

| | |
|---|---|
| holds others | `row` `col` `card "Title"` `grid columns=3` `scroll height=200` `form` `form_columns columns=2`, each with its `{ … }`, `field "Label" { … }`, and `tabs "About" { tab "History" { … }  tab "People" { … } }` `accordion { part "Why?" { … } }` |
| typed | `text_field "Name" name required` `text_area "Notes" words rows=3` `number_input "How many" n min=0 max=10 framed` `money_field "Price" price`, the number as it stands, `password_input "Password" secret framed` `slider "Loud" n min=0 max=100` `rating "Stars" stars max=5` |
| a day, a time | `date_picker "Day" when clearable framed`, about a `date?`, and `time_input "Time" clock framed`, about a text |
| yes or no | `check_field "Keep me in" on` `switch_row "News" on description="Once a month."`. With a block, `switch_row "News" on { n = on ? 1 : 0 }`, that is done once it has changed, as after any of these: `select "Size" size { n = 1 }`, and after what is typed when Enter is pressed |
| one of a few texts | `segmented_control "Size" size` `select "Size" size framed`, either with `clearable` where it may be `none` `radio_group "Size" size`, with nothing more when `size` is of a `type` of a few texts |
| one of a list | `select "Who" who framed { each p in staff { item p.name = p.id } }`, and `combobox` for a long one. What is read stands first, and after the `=` what `who` becomes. Several: `multi_select` `checkbox_group` about a list. What is done once it is chosen stands after the items, in the same block |
| marks | `heading "A"` `text "b" muted sm` `eyebrow "C"` `badge "Late" critical` `avatar "Amina"` `person "Amina" description="Baker"` `callout "Saved" good description="…"` `empty_state "None" description="Add one." icon=package` |
| figures | `stat_card "Sold" 66 description="of 100" delta="8%" up` `meter 30 max=45 shown="30 of 45"` `progress_bar 3 5 label="Three of five"` `radial_gauge 72 max=100` `kpi_strip { item "Sold" = "66" }` |
| lists | `facts { item "Due" = "Friday" }` `item_list { item "Heron" description="City" meta="£5" { … } }`, whose block is what a press on it does, as an `item`'s is anywhere: nothing is drawn in it `activity_feed "Lately" { item "Amina" = "2 min ago" did="closed" target="J-1" }` `stepper "Order" step { item "Basket"  item "Pay" }` |
| a board | `board "Jobs" each j in jobs by j.id lane j.state { card j.name description=j.note  lane new "To do"  lane done good  open { who = j.id } }`, about a list in the `state` or a `load`: dragging one into a lane gives it that state. `open` is a press on a card; on one that can be dragged it is Enter alone, for now. What a `load` brought stays where it is, unless the board says what to send: `moved { do move(j.id, j.state) }` |
| a table | `table "Parts" each p in current.parts where p.left > 0 by p.id { column "Name" = p.name sortable  column "By" { person p.by sm }  open { part = p.id } } else { empty_state "None" }`, of any list that the `state` or a `load` leads to, or a `let` before it, or what its component is handed: `component Parts(job: Job) { table "Parts" each p in job.parts by p.id { … } }`, drawn in one place. A `column` is drawn by its block, and one that is `sortable` says what by after its `=`. Only what is in the `state` itself can be `editable`, or changed by its steps. with a `bulk` step rows can be ticked, and it is done for each of them; `choose_columns` lets the reader hide and move columns. In an `each` stands an `item_list`, and no table |
| charts | `bar_chart "Sold" each m in months at m.name height=160 { series "Cakes" = m.sold  series "Aim" = m.aim }`, `line_chart` `area_chart` `stacked_bar_chart` alike, and `donut_chart "By kind" { each s in sums { item s.name = s.sold } }` |
| does something | `button "Save" primary icon=check { … }`, or `secondary` `outline` `ghost` `danger`; `icon_button "Edit" pencil_simple ghost { … }` `dropdown_menu "More" { item "Remove" danger { … } }` |
| over the rest | `dialog "New" asking { … } footer { … }` `drawer "Order" current { … }` `confirm "Really? It cannot be had back." leaving danger ok="Take it off" { … }`, whose block is what is done after a yes, when it closes by itself, and `toast "Saved" good`, or `info` `warning` `error` |
| what is done | `n = n + 1` `it.done = true` `add todos { said = draft }` `update todos { done = true } where late` `delete todos where done` `do save(it.id)` `go orders` `load cakes` `do order(…) as id { … } catch why { … }`, by a name of your own for what it answered; without that last part a toast says why it was refused, `after 3s { … }` `toast "Saved" good` `if x { … } else { … }` `let y = …` `require when` |
| tones | `neutral` `info` `good` `warning` `critical` `accent`. One that is worked out is of a type: `type Tone = "good" | "critical"`, `fn tone(left: int) -> Tone = left > 3 ? "good" : "critical"` |
| palettes | `crimson` `safety` `amber` `moss` `fern` `emerald` `teal` `sky` `cobalt` `violet` `plum` `rose` `slate` `ink` `blood`, or a color, `palette="#2d4fd6"` |
| icons | these and no others: `address_book` `airplane` `ambulance` `archive` `arrow_circle_down` `arrow_circle_up` `arrow_clockwise` `arrow_counter_clockwise` `arrow_down` `arrow_down_right` `arrow_left` `arrow_right` `arrow_up` `arrow_up_right` `arrows_down_up` `arrows_in_line_vertical` `arrows_left_right` `arrows_out_line_vertical` `arrows_out_simple` `at` `baby` `bandaids` `bank` `barcode` `basket` `bed` `bell` `bicycle` `boat` `book_open` `bookmark_simple` `brackets_curly` `brain` `briefcase` `bug` `buildings` `bus` `calendar` `calendar_blank` `calendar_check` `camera` `car` `caret_down` `caret_left` `caret_right` `caret_up` `caret_up_down` `cell_signal_full` `cell_signal_high` `cell_signal_low` `cell_signal_medium` `certificate` `chalkboard_teacher` `chart_bar` `chart_line` `chart_pie` `chat_circle` `check` `check_circle` `circle_dashed` `clipboard_text` `clock` `cloud` `code` `coffee` `columns` `compass` `copy` `credit_card` `cube` `currency_dollar` `database` `device_mobile` `diamond` `dna` `dots_six_vertical` `dots_three` `download_simple` `drop` `envelope` `equals` `eye` `eye_slash` `eyedropper` `eyeglasses` `factory` `file` `file_code` `file_csv` `file_pdf` `file_sql` `file_text` `fingerprint` `fire` `first_aid_kit` `flag` `flask` `flip_horizontal` `folder` `fork_knife` `funnel_simple` `gauge` `gavel` `gear` `gift` `git_commit` `git_diff` `globe` `graduation_cap` `hammer` `hand_heart` `handshake` `hash` `headset` `heart` `heartbeat` `hospital` `hourglass` `house` `house_line` `identification_card` `image` `info` `kanban` `key` `keyboard` `laptop` `leaf` `lightbulb` `lightning` `link` `list` `list_checks` `lock` `lock_simple_open` `magnifying_glass` `magnifying_glass_plus` `map_pin` `megaphone` `microscope` `minus` `monitor` `note` `package` `palette` `paper_plane_tilt` `paperclip` `pencil_simple` `phone` `pill` `plant` `plug` `plus` `plus_circle` `printer` `prohibit` `push_pin` `qr_code` `question` `receipt` `scales` `scissors` `shield_check` `shopping_bag` `shopping_cart` `sidebar_simple` `skip_forward` `sliders` `smiley` `sparkle` `squares_four` `stack` `star` `stethoscope` `stop` `storefront` `student` `sun` `syringe` `table` `tag` `target` `terminal` `test_tube` `thermometer` `ticket` `toolbox` `tooth` `train` `trash` `tray` `trophy` `truck` `upload_simple` `user` `user_circle` `user_plus` `users` `users_three` `wallet` `warehouse` `warning` `wheelchair` `wrench` `x` `x_circle` |

**Names.** Files, columns, fields, queries, changes, rules and flows are `small_letters`; tables, types and components are `BigLetters`, with no `_`, and no two share a name. A type is not called `Vec` or `Option`, as
Blood has those, and a `source` is not called `get`, `post` or `delete`. What a component takes is not called `children`, which is what stands in its block.

**Values.** `text int number bool date time`, `[T]` a list, which no column of a table holds: what has several has a table for them, whose rows point back, `T?` one that may be missing, `"a" | "b"` one of a few, which `type State = "a" | "b"` names. What is missing is `none`: `update Bike { rider = none }`,
`where rider == none`, `late ? on : none`. `!x` asks whether `x` is missing (a `bool?` that is counts as false, so `!x` holds of both, and `x == none` of the one), `a ?? b ?? 0` stands in for it, `x?.name` reads on, `x?.by.name` as far as you like, and it is there after `if x`, as `$x` is in what stands in that block, which holds for a 0 and an empty text too, `require x`, `check a: x else …` or, in rules, the line `when !x -> …`.

| | |
|---|---|
| texts and lists | `len(x)`, how many characters a text has, `count(all)`, how many a list has, `contains(text, part)` `starts_with(x, "a")` `trim(x)` `lower(x)` `upper(x)` `join(all.name, ", ")` `split("a, b", ",")` `first(all)`. `all.name` is a list too, of what each has: `do state_text(all.name)` |
| numbers | `7 / 2` is 3.5, and `7 % 2` is 1. `round` `floor` `ceil` `min(a, b)` `max(a, b)` `fixed(n, 2)` for a text with two places |
| of a table | a query may end in `count()`, `sum(cost)`, `avg(cost)`, `max(cost)` or `min(cost)`; the last three are `-> number?` or `-> int?`, as there may be no row. What is missing adds nothing to a `sum`, `max`, `min` or `avg`, wherever it stands; and what `where` asks for is there: `sum(days(made, done) where done)` |
| of a list | `count(all where it.paid)` `sum(all.cost where it.paid)`, and `max(all.cost)` `min(all.cost)` `avg(all.cost)`, which may be missing: `max(all.cost) ?? 0`. Each of them is `it` after `where`, and any other name is what stands around: `first(all where it.month == month)`. **Some of a list are a list**, wherever a value stands: `let late = loans where it.due < today()`, `-> Desk late=(loans where it.due < today())`. What has a name goes by that, `each l in loans where l.late { … }`. A `query` writes it the same way, by columns, as everywhere in it: `let open = tasks where !done`, on one line, `let best = max(games.left where won && on < $day)` |
| of a group | after `group month = month_start(on)  who = by.name  kind`, as many as there are, which need not all be in the answer; and with every `let` after it: `count()` `count(where paid)` `sum(cost)` `sum(cost where paid)` `min(cost)` `max(cost)` `avg(days(made, done) where done)`, a number that is there, but `number?` with a `where` |
| days and times | `today()` `now()` `date(at)` `date(year, month, 1)`, in a query of a column as well, `date($year, month(since), 1)`, with a day up to 28 `due + 7d` `at - 30m` `days(from, to)` `minutes(from, to)` `hours(from, to)` `years(born, on)` `add_months(on, 1)` `month_start(on)` `month_end(on)` |
| parts of them, of a day or a time | `year(on)` `month(on)` `weekday(on)`, 1 for a Monday to 7, `hour(at)` `minute(at)` `format(on, "dddd D MMMM YYYY")`, of `YYYY` `MMMM` `MMM` `MM` `M` `DD` `D` `dddd` `ddd` `HH` `H` `mm` `ss` |
| only once each | `uuid()` for a code nobody can guess, `hash(password)` and `matches(password, person?.secret)` |

**Easily got wrong**

| | |
|---|---|
| a column, and what is passed in | where a row is asked for or written, a bare name is a column, and `$name` is what is passed in, a `let`, an `as` or the item of an `each`. That is in every `where`, and after every `=` of an `add` and an `update`: `where kind == $kind if $kind`, `update Cake { left = left - $by }`, `add Line { cake = $w.cake  count = $n  says = "{$n} in all" }`. A name with no `=` is short for its own: `add Order { on  note }` is `on = $on  note = $note`. What is asked of another query has it as well, `from cakes($kind)`. In an `if`, a `require`, a `let`, an `each` or a `do` of a change there is no row, so names go bare: `if free { … }` |
| the order of a query | `from`, `let` and `where`, `group`, `sort`, then `limit` and `skip`, or `count()`, `sum(x)`, `avg(x)`, `max(x)`, `min(x)`. A `let` is there by its name for the lines after it |
| one of several | `state in ["new", "paid"]`, `!in`, `id in $ids`, of any list, wherever a condition stands, and between two: `stars in 1..=5`, `on in $from..=$to`; `contains` is of a text |
| no two at the same time | ask first, in the same change: `require clash(room, from, to) == 0`. Of changes that ask how many there are, or which, one is done after another, so that still holds when it writes. What a row itself has to say is asked where it is changed: `update Cake { left = left - 1 } where id == $id && left > 0 else rollback` |
| `change … -> int` | the id of the first row it adds; of another where it says so last: `add Job as job { … }` and then `reply job`, as what comes after `as` is the id of the new row. With an `else rollback` or a `require` in it `-> int?`, or `-> bool` for whether anything was changed |
| `add … else rollback` | stops where there is one already of what is `unique`, by itself, `unique code`, or together, `unique order, cake` |
| an `update` that finds no row | changes nothing, and the change goes on: `else rollback` where that is not what is meant |
| so many times | `each n in 1..=seats { … }`: from 1 up to `seats`. Without the `=` what stands last is not in it: `today()..today() + 7d` is a week of days, and `count(1..5)` is 4. It is a list like any other: `-> Front days=today()..=config.last_day`, `count(from..=to where weekday(it) == 7)` |
| each of a few | `type Kind = "sweet" | "savoury"` goes by its name as a list too: `each k in Kind { … }`, `count(Kind)` |
| A `type` cannot hold a table's rows | say which columns: `type Buyer { name: text }`, and `by: Buyer`. The rows of one within another are in the order they were added. A query, or a component, may take the table itself, whose rows know of what they point at only which it is: `order.by.id`, and never `order.by.name` |
| `do` | before every change, in a route, a flow or another change, and every `use` that does something; a query or a rule has none |
| a `do` that may not be done | a change that answers `bool` or `T?` has to be asked whether it was: `check id: do pay(id) else "It is paid already."`, `require do pay(id)`, `if do pay(id) { … }`, or `do pay(id) else rollback` in a change; on a screen `do pay(id) as paid { if !paid { … } }`, unless the route has answered for it. Where it is all the same, `let done = do pay(id)` |
| `require x = order(id)` | not found when there is none; in a flow, nothing more is done, and in a change nothing at all. `require do add_order(id)` the same, where nothing was changed |
| `explain(discount(…))` | what `discount(…)` answers, with its reason: `.result` and `.reason`, a text, of a `sum` all of them one after another, and `check on: can_order(on)` with no `else` tells the reason by itself |
| what a call of an `api` answers | `-> cakes(kind)` on its line; with a block, `created id` for something new, which is a 201, or `reply total`, and `reply total status 202` for another. A call that only does something says nothing more, and is a 204: `-> do forget(id)` on its line, or a block with no `reply`. Its name on a screen takes what is in the address, and then what is in the brackets: `post "/orders/{id: int}/lines" (sku: text)` is `line(id, sku)` |
| one thing or another | `if x { … } else if y { … } else { … }`, and as a value `x ? "a" : "b"`, which holds less than `&&` and `\|\|`: `a && b ? 1 : 2`. A `let next = free ? "sure" : "waiting"` is one of those two wherever a state is wanted |
| for each of several cases | `when kind { "sweet" -> "Cake"  "savoury" -> "Pie" }`: a value anywhere, in a query as well, and steps where steps go, `"paid" -> do ship(id)` or `"new" -> { … }`. A case is `"a", "b"`, `1..10`, `< 5` or `none`, and `else -> …` is whatever is left: with none, and a few texts, each has to have its case. What is not about one thing asks by itself: `when { n > 9 -> "many"  n > 0 -> "some"  else -> "none" }` |
| the same with something changed | `it.apply { state = "paid"  n = it.n + 1 }`, of the type it was; `Line { ...it  kept = true }` of another, where all that has the same name is taken over |
| something done with what is told | `created do write(title) also { to topic "written" with it }`: `it` is what is answered, or whatever `also as id { … }` calls it |
| a price of several parts | `rules price(…) -> int sum { always 500  when late -> 100 }` adds up all that holds, and may end with `min 3000` or `max 9000`; without the `sum` the first that holds is all there is |
| a rule that is never reached | is refused, `else` as well: rules that hold for everything between them need none. `5..20` is up to 20 and not 20 itself, `5..=20` has it |
| an address | what changes in it is `{id}`, a text, or `{id: int}`; never `:id` |
| a flow that fails | is tried again from its start, with all it changed undone: `retry 5 after 1m` says how often, after a queue or a clock. What it was answered by a resource is kept, so nobody is charged twice; a `use` of your own is done again. After that its `catch why -> …` is done, which knows what the flow began with, and `why` as a text, and no `let` of a step |
| a function of your own Blood | `use rate(of: text) -> int from "money.rate" fails`, where `rate` is in `money.blood` beside these files; `fails` when it may. `bs check` says how that begins while it is not there. A letter needs none: it goes by a `resource`, over the API of whoever sends them for you |
| `today()` and `now()` | not in a page, a rule or a `fn`: pass the day in. A screen has `today()` anywhere, and no `now()` |
| who asks | `me` is the row of who signed in; where it is `public` it may be missing: `me?.id`, and `me != none` says whether somebody is |
| `values.x`, `errors.x` | are of what the form that shows the component asks for, and of what is in its address, `check id: …` and `errors.id`; a component with one button and nothing to fill in takes `errors: fields` alone. It is `x` and all: a name it does not ask for is refused, also where the component hands them on, `Told why=wrong` |
| what a form sends | a field left empty is `none` where it may be, `phone: text?`, and `option value="" { "Any" }` is that too. A box, `input type="checkbox" name="mends"`, is `true` when ticked and `false` when not |
| a photo or a file somebody sends | `form "/photos" "Photos" (photo: image) auth -> Send { let name = do store(photo, "photos")  … }`, where `name` is a text to keep, and `files "photos" at "/photos"` shows it. `file` is one that need be no picture, `[image]` many. The form is `form method="post" enctype="multipart/form-data"` with `input type="file" name="photo"`. `photo.name` and `photo.size` are there for a `check`. `resize(photo, 480)` is one no longer than that on any side, to `store` beside it. Where it was taken is never kept |
| the first of those who work there | whoever joins first: `do create_account(email, name, order_count() == 0, hash(password))`, with `query order_count() -> int { from Person  count() }`; or a form of its own, `public require order_count() == 0` |
| only for whose it is | `allow it.owner.id == me.id` tells others 403, and `require it.owner.id == me.id` that there is none; both stand on the line of a `page`, a `form`, a `post` or a call of an `api`: `page "/pets/{id: int}" "{it.name}" auth require it = pet(id) require it.owner.id == me.id -> Pet it=it` |
| a `check` that fails | undoes whatever was done before it in the same route. In a `form` the page comes back with it said beside the field; in a `post` of its own, or an `api`, whoever asked is told, with a 422 |
| several `.ui.bs` files | one has the `app`, and imports the others: their `state`, `load`s and components are there as its own |
| a value a page needs twice | `page "/year" "A year" (of: int?) allow staff let y = of ?? year(today()) -> Year y=y months=months(y)`. A `form` has that too, and what it finds is there for the page and for the checks: `form … let cost = price(size) -> OrderForm cost=cost { check … }` |
| a query, in a page or a rule | the route asks, and passes in what it answered |
| an API as others wrote it down | `api "/api" cors auth else "is missing" { post "/users" (email: text = "", tags: [text] = []) in user public { … } }`: `in user` when it all stands in `{"user": {…}}`, `cors` when pages of other sites ask, and what whoever has not signed in is told. `login id as token` answers with one instead of a cookie, `token()` is the one that was sent, and `sent.email` whether that was sent at all |
| a status of its own | `check email: !by_email(email) else "is taken" status 409`, from 400 to 499; with one, a `check` may be about any name |
| what goes with something | `table Comment { article: Article cascade }`: deleting the article deletes it. Without that word the article cannot be deleted |
| the names of its tags | `let tags = tags.name`, a `[text]`; and `let author.following = …` for a column of what `author` is answered with |
| how many in all, beside a page of them | a query with a `limit`, `articles(tag, limit)`, has `total(articles(tag))` by itself |
| what several have in common | an `api` stands in another; or `base v1 = "/api" auth` says it once, and any file that imports that has `api "/bikes" extends v1 { … }`. `type Full { ...OrderCard  note: text }`. `columns Stamps { made: time = now() }` and then `table Order { ...Stamps  … }`; a `type` takes them as well, and `add Order { ...$state_text  by = $who }` puts in all that `state_text` brings. `query late() -> [OrderCard] { from orders()  where due < $on }`: a base has `where`, `let` and `sort`, and no `limit`. `flow on_ordered(who: int) -> …` is a step, `-> do on_ordered(it.by)`, and `require` in it ends only that step |
| in larger apps | in a flow `-> batch 20 or 1d as ids`, many messages as one list, and `-> once by it.id for 90d`, for what may arrive twice; `resource orders of Full { … }` answers with rows of the type `Full`, and `serve orders at "/orders"` in an `api` is each of its calls as a route; `use … needs "post.Mailer"`, Blood that `main.blood` provides |
| several `.config.bs` files | one for each app that stands in the folder, as the server and its screens; each imports its own |
| `to queue` and `to topic` | a queue has one flow that takes from it, and a topic as many as like |
| two columns that point at one table | `table Said { by: Person  about: Person }`, and `heard: [Said] by about` in `Person` says which |
| `by`, `where`, `sort` | a row is reached by its column: `by.name`, `lines.cake.name`; there is no `join` |
| a `fn` | at the top of any file, and whoever imports that has it: `fn euros(cents: int) -> text = "{fixed(cents / 100, 2)} €"` |
| one line, two things | what takes `name=value`, as a `toast` or a `button`, ends its line: `n = 1` after it goes on the next |
| a limit | `limit 5 per 1h by email`: by whom it is counted, for this route alone. It is said beside that field, or the one after `on`. Without its `by` it counts everybody together: where a request comes from is not known. First in the route, in a `get` as well |
| who may | `public`, `auth` for whoever has signed in, or `allow staff \|\| baker`, on a line or a whole `api`: a name by itself is a `bool` column of theirs, or one of the texts their `role` may be, and anything else is written out, `allow it.by.id == me.id`. One in another adds to it, and `public` ends it |
| by the clock | `every 5m`, `every day at 7:30`, `every monday at 8:30`, `every month at 6:00`, on the first. All of it is in UTC, as are `today()`, `hour(at)` and a `time` |
| what a line may leave out | of a `page`, a `form` and a `post` whatever it has no need of, in this order: `"/at" "Title" (fields) who require … let … -> Component a=b`, which may go on over several lines. A `form` ends in a block, which is done when it is sent. One that only sends elsewhere is `page "/cakes" "Cakes" public redirect "/"`, or `redirect "/mine" if me != none -> Front` |
| the names of attributes | HTML's own: `colspan` `datetime` `tabindex` `maxlength` `for`, and `onClick` for something done where the page is |
| `option` | says what it sends: `option value="a" selected=(x == "a") { "A" }` |
