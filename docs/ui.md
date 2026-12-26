# Screens, `.ui.bs`

A `.ui.bs` file is an app's screens, written over [RaktUI](https://raktui.dev) ([its repository](https://github.com/rbaljinder/RaktUI)), whose components are native in Blood. The same file is a window of
its own, or a canvas on a page. There is no HTML and no CSS in it. [`examples/ui/today.ui.bs`](../examples/ui/today.ui.bs):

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
component Row(drop: action) {
  state { sure: bool = false }
  row {
    slot
    space
    if sure { button "Really?" danger sm { do drop } }
    else { button "Remove" ghost sm { sure = true  after 3s { sure = false } } }
  }
}
```

## The components

**RaktUI's components are the words.** 112 of them, each by the name RaktUI has for it, with what it takes by the names it has there: `badge "Late" critical`,
`stat_card "Ready" 3 icon=check_circle good`, `date_picker "Ready by" due monday_first`. What a word takes, `bs check` says when it is given something else.
[`examples/ui/gallery.ui.bs`](../examples/ui/gallery.ui.bs) has every one. [`examples/ui/workshop.ui.bs`](../examples/ui/workshop.ui.bs) has the large ones at work, in a bike workshop, and [`examples/ui/hotel.ui.bs`](../examples/ui/hotel.ui.bs) in a hotel for vampires.

| | |
|---|---|
| words and marks | `heading` `text` `eyebrow` `code` `code_block` `kbd` `value` `badge` `status_dot` `avatar` `person` `callout` `empty_state` `progress_bar` `meter` `radial_gauge` and more |
| fields | `text_field` `input` `number_input` `password_input` `text_area` `date_picker` `time_input` `slider` `color_picker` `rating` `check_field` `switch_row` and more |
| one or several of a few | `segmented_control` `select` `radio_group` `combobox` `multi_select` `checkbox_group` `toggle_group` and more |
| that hold others | `row` `col` `card` `grid` `form` `form_columns` `tabs` `accordion` `carousel` `toolbar` `scroll` |
| lists | `facts` `stepper` `activity_feed` `item_list` `checklist` `breadcrumbs` `pagination` `kpi_strip` |
| charts | `line_chart` `area_chart` `bar_chart` `stacked_bar_chart` `donut_chart` `scatter_chart` `sparkline` `funnel_chart` |
| over the rest | `dialog` `drawer` `confirm`, open while what they are about is there, and `toast` |

## Tables and boards

A table that is sorted, searched, paged, ticked and edited, and a board whose cards are dragged, from [`examples/ui/workshop.ui.bs`](../examples/ui/workshop.ui.bs):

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

A table goes through any list that the state or a `load` leads to: `each p in opened.parts where p.left > 0`, a `let` before it, or what a component is handed that is drawn in one place. What is `editable`, and what a step changes in a row, has to be in
the `state` itself, as everything on a board does. Each remembers how it was sorted and what was ticked, so it stands in one place, and in no `each`.

A press on a card opens it, and a drag takes it to another lane.

## Pages with a way between them

An app with a `page` in it has RaktUI's shell around them, with the way between them at its side: `page jobs "Jobs" icon=wrench count="{count(jobs)}" { … }`, in a
`group` or not, and `go jobs` leads there.

## How it goes together

- **Components nest.** One may be written inside another, or inside a block, and sees what stands before it there. What stands in a component's block is drawn where it says `slot`.
- **A component may remember.** Its `state` is its own, one for each place it is drawn, and an item keeps it by its `by` when the list changes.
- **A control is about something in the `state`**, and changes it: `check_field it.said it.done`, `select "Stage" only`. What it keeps for itself, whether a list is open or which month a calendar shows, is kept for it. Of anything else, a block says what it does.
- **An `action`** is something to do that a component is given: `drop=do forget(it.id)`, and `do drop` does it.
- **A `form`** does on Enter what its button does, the `primary` one where there are more; one with none says it after itself, `form { … } send { … }`.
- **`today()`** is the day the window was opened on, in a `state` as well: `on: date = today()`.
- **What is done** is written as it is: `require name` ends it there, and after that `name` is there; `n = n + 1`, `it.done = true`, `add todos { … }`, `update todos { … } where …`, `delete todos where …`, `do keep(draft)`, `after 3s { … }`, `toast "Saved" good`. An item is not touched once its list was taken from: `bs check` says so.
- **`theme`** is one of RaktUI's looks and palettes, and may change while the app runs: `theme look=look teal dark=night`. A palette may be a color of one's own, `palette="#2d4fd6"`. `theme bloodscript clot` is a look of our own, [`looks/bloodscript.blood`](../looks/bloodscript.blood): a desktop of the nineties, after dark.

## Running one

```sh
export RAKTUI=~/RaktUI                    # git clone https://github.com/rbaljinder/RaktUI, tried with its commit d7a9545
node ui.mjs today.ui.bs --run             # a window
node ui.mjs today.ui.bs --canvas          # a page that any web server serves, in the folder it says
node ui.mjs today.ui.bs --picture a.png   # what it looks like, with no window
node ui.mjs today.ui.bs --say --do "press New task,type Milk,key enter,wait 500"
```

RaktUI is written for Blood 0.0.22, which `blood` fetches by itself the first time; everything else here is built with 0.0.23. The last one uses the app by the names of what is on it, and says what is there afterwards, in the words a screen reader is told: `test/ui.test.mjs` tests the examples that way, with no browser and no window.

## Over several files

An app is as many files as it likes. One that imports another has all of it, what it remembers, does and draws, as if it stood there itself:
`import "basket.ui.bs"`.

## Asking an API

This is from [`examples/bikes`](../examples/bikes), whose other end is a Bloodwork app in `examples/bikes/api`. The routes there are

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

**Not there yet**: copying to the clipboard, and RaktUI's trees, calendars, split views and command palette. All here was run on Linux and in Chromium only.

## When something is wrong

`bs check` says what is wrong, where, and often what you meant.

```
// wrong.ui.bs
state { name: text = ""  many: int = 1 }
app "Hello" {
  input "Name" nme
  buton "Send" primary
  badge "Late" critcal
  p { "Hello" }
}
```

```
4:16: there is no `nme` here; did you mean name?
5:3: `buton` is not a word here; did you mean button?
```

## Every word

This is what `bs language ui` prints, and what the language is read by: `[…]` may be left out, `|` is one or the other, and `{…}` is a block.

```
language ui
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

    // The window: what it is called, how large it is at first, and what is in it. One that has pages has the way between them at
    // its side.
    top app = title:text attrs:marks body:{node}

    // A page of the app, and pages under a heading. `actions` stand at the end of the page's own head.
    node page = name:name title:text attrs:marks body:{node} [actions acts:{node}]
    node group = title:text body:{node}
    // What the pages wait for, and what stands in the window until then: `require who else \{ card "Sign in" \{ … } }`.
    node require = value:expr else other:{node}

    // An API that is asked over HTTP, and what it is asked: `read find(like: text) -> [Bike] from get "/bikes"`. What the path has
    // no place for goes after a `?`, or in a body of JSON. `key` is what lets us in, and may be in the state. One of our own is
    // `of "api/shop.route.bs"`: the routes there say what is asked and answered, `read find from get "/bikes"`.
    // One of an app of Rakt's is `of "tick.app.bs"`, and what it offers has a name there: `read tasks from list tasks`,
    // `do complete from action complete`, `do add from add Task`.
    top source = name:name at at:expr [of of:text] [key secret:expr] body:{call}
    call read = name:name [params:params] ["->" result:type] from by:name path:expr
    call do = name:name [params:params] ["->" result:type] from by:name path:expr

    // What such a file says of itself, which is written out from its routes and never by hand.
    top answers = by:name path:expr params:params ["->" result:type] of file:text [in under:name] [way how:text]

    // A photo that a `source` has, in a field of its own type: `photo: picture`. It is asked for as soon as the row is there.
    // `picture "The front" car.photo height=200`, as wide as its place, or as a `width` says.
    node picture = says:expr of:expr attrs:marks

    // What is loaded, and asked for again whenever what it is asked by is another, or something was changed there. It is a value
    // in the state, empty until it is there: `load bikes = find(search)`, or `load mine = orders(token) if token != ""`.
    top load = name:name "=" what:expr [if test:expr]

    // What is remembered, and what each begins as.
    top state = body:{cell}
    cell _ = ":" of:type ["=" start:expr]

    // RaktUI's look and palette, and how close things stand: `theme lumen teal compact dark=night`.
    top theme = attrs:marks

    // A piece of what is drawn, and what it is given. One written inside another sees what stands before it there.
    top component = name:name [params:params] body:{node}
    node component = name:name [params:params] body:{node}

    // What is done, under a name, as more than one thing does it.
    top action = name:name [params:params] body:{step}

    // What a component remembers for itself, each time it is drawn on its own.
    node state = body:{cell}

    // Draws `then` when a condition holds or an optional value is there; inside, that value is no longer optional.
    node if = when:expr then:{node} [else other:{node}]

    // Draws its body for every item, or for those the `where` holds of, and what stands after `else` when there are none.
    // `by` is what tells one item from another.
    node each = item:name in list:expr [where test:expr] [by key:expr] body:{node} [else none:{node}]

    node let = name:name "=" value:expr

    // What a `load` asks for, once it is there: until then placeholders, and when it is refused why, with a button to ask again.
    // What stands after `else` is for one thing that there is none of.
    node loaded = what:expr attrs:marks body:{node} [else none:{node}]

    // Where a component draws the block it was given.
    node slot =

    // What holds others: beside each other, under each other, over each other. `tap` is what pressing it does.
    node row = attrs:marks body:{node} [tap done:{step}]
    node col = attrs:marks body:{node} [tap done:{step}]
    node stack = attrs:marks body:{node} [tap done:{step}]
    // The same as `col`, when there is more than there is room for.
    node scroll = attrs:marks body:{node}
    // Takes the room that is left.
    node space =
    node card = [says:expr] attrs:marks body:{node} [actions acts:{node}] [footer feet:{node}]
    // Enter in any of its fields does what its `primary` button does, or what stands after `send`.
    node form = body:{node} [send done:{step}]

    // One of what a block is made of, and what choosing or pressing it does: `item "Paid" = "paid"`, `item "Due" = "Friday"`.
    node item = says:expr ["=" of:expr] attrs:marks [body:{step}]
    // One of the things of a block that has a component for each: `part "History" { … }`.
    node part = says:expr [of:expr] attrs:marks body:{node}
    // The same, in a `tabs`.
    node tab = says:expr [of:expr] attrs:marks body:{node}

    // A row for each of a list in the state: `table "Jobs" each j in jobs by j.id { column "Ref" = j.ref } else \{ empty_state "No jobs" }`.
    node table = says:expr each item:name in list:expr [where test:expr] by key:expr attrs:marks body:{column} [else none:{node}]
    column column = says:expr ["=" value:expr] attrs:marks [body:{node}]
    // What pressing a row does, what its menu has, and what may be done with all that are ticked: that is done to each.
    column open = body:{step}
    column menu = body:{node}
    column bulk = says:expr attrs:marks body:{step}
    // What a row shows under itself, and what stands over the table.
    column detail = body:{node}
    column tools = body:{node}

    // A card for each of a list in the state, in the lane its field says; moving one changes that field.
    node board = says:expr each item:name in list:expr [where test:expr] by key:expr lane of:expr attrs:marks body:{lane}
    lane card = says:expr attrs:marks
    lane lane = of:expr [says:text] attrs:marks
    lane open = body:{step}
    lane moved = body:{step}

    // A chart over a list: `bar_chart "Sales" each m in months at m.name { series "Sold" = m.sold }`.
    node area_chart = says:expr each item:name in list:expr [where test:expr] at of:expr attrs:marks body:{series}
    node line_chart = says:expr each item:name in list:expr [where test:expr] at of:expr attrs:marks body:{series}
    node bar_chart = says:expr each item:name in list:expr [where test:expr] at of:expr attrs:marks body:{series}
    node stacked_bar_chart = says:expr each item:name in list:expr [where test:expr] at of:expr attrs:marks body:{series}
    series series = says:expr "=" value:expr attrs:marks
    series reference = says:expr "=" value:expr attrs:marks

    // Over all the rest while `open` holds, which closing it ends. The block of a `confirm` is what is done where it is said to be.
    node dialog = says:expr open:expr attrs:marks body:{node} [footer feet:{node}]
    node drawer = says:expr open:expr attrs:marks body:{node} [footer feet:{node}]
    node confirm = says:expr open:expr attrs:marks body:{step}

    // A component, by its name.
    node _ = attrs:attrs [body:{node}]
    node = value:expr

    // What something in the state becomes.
    step _ = "=" value:expr
    step let = name:name "=" value:expr
    step if = test:expr body:{step} [else other:{step}]
    // An action of the app, or what a `source` is asked: that goes on once it is answered, `do order(bike.id) as made { … } failed
    // why { … }`. With no `failed`, why not is said in the corner of the window.
    step do = what:expr [as got:name] [then:{step}] [catch why:name other:{step}]
    // Goes on only when this holds, or is there, as it then is for what follows: `require name != ""`, `require who = opened?.id`.
    step require = [name:name "="] value:expr
    // Ends what is done here: `if full { toast "Full"  stop }`.
    step stop =
    // Opens a page of the app.
    step go = name:name
    // Says so in the corner of the window: `toast "Saved" good`.
    step toast = says:expr attrs:marks
    // Asks again for what is loaded.
    step load = name:name
    // Later, and once: `after 3s { said = "" }`.
    step after = wait:expr body:{step}
    // A list in the state. An `id` that is left out is one more than the greatest there.
    step add = list:expr body:{set}
    step update = list:expr body:{set} where test:expr
    step delete = list:expr where test:expr
    set _ = ["=" value:expr]

    // What a control has to choose from, `item "All" = "all"`, or, where its type says that, what is done once one is chosen.
    choice item = says:expr ["=" of:expr] attrs:marks [body:{step}]
    choice if = when:expr then:{choice} [else other:{choice}]
    choice each = item:name in list:expr [where test:expr] [by key:expr] body:{choice} [else none:{choice}]
    choice _ = "=" value:expr
    choice let = name:name "=" value:expr
    choice do = what:expr [as got:name] [then:{step}] [catch why:name other:{step}]
    choice require = [name:name "="] value:expr
    choice stop =
    choice go = name:name
    choice toast = says:expr attrs:marks
    choice load = name:name
    choice after = wait:expr body:{step}
    choice add = list:expr body:{set}
    choice update = list:expr body:{set} where test:expr
    choice delete = list:expr where test:expr
node text = says:expr attrs:marks
node heading = says:expr attrs:marks
node eyebrow = says:expr attrs:marks
node code = says:expr attrs:marks
node kbd = says:expr attrs:marks
node value = says:expr attrs:marks
node code_block = says:expr attrs:marks
node highlight_match = says:expr attrs:marks
node badge = says:expr attrs:marks
node hero_badge = says:expr attrs:marks
node ai_badge = says:expr attrs:marks
node status_dot = says:expr attrs:marks
node tone_mark = says:expr attrs:marks
node counted_label = says:expr of:expr attrs:marks
node avatar = says:expr attrs:marks
node avatar_group = says:expr attrs:marks
node person = says:expr attrs:marks
node person_card = says:expr attrs:marks
node person_link = says:expr attrs:marks body:{step}
node callout = says:expr attrs:marks [dismiss dismiss:{step}]
node empty_state = says:expr attrs:marks [body:{node}]
node figure = says:expr attrs:marks
node media_card = says:expr attrs:marks
node artwork = says:expr attrs:marks
node diff_count = says:expr of:expr attrs:marks
node meter = says:expr attrs:marks
node progress_bar = says:expr of:expr attrs:marks
node radial_gauge = says:expr attrs:marks
node strength_meter = says:expr attrs:marks
node stat_card = says:expr of:expr attrs:marks
node separator = attrs:marks
node separator_tall = attrs:marks
node separator_label = says:expr attrs:marks
node skeleton = attrs:marks
node skeleton_text = attrs:marks
node skeleton_card = attrs:marks
node waiting = says:expr attrs:marks
node shortcut_key = says:expr attrs:marks
node button = says:expr attrs:marks body:{step}
node icon_button = says:expr of:expr attrs:marks body:{step}
node chip = says:expr attrs:marks body:{step}
node ghost_trigger = says:expr attrs:marks body:{step}
node stat_action = says:expr of:expr attrs:marks body:{step}
node media_link = says:expr attrs:marks body:{step}
node switch = says:expr of:expr attrs:marks [body:{step}]
node switch_row = says:expr of:expr attrs:marks [body:{step}]
node toggle = says:expr of:expr attrs:marks [body:{step}]
node icon_toggle = says:expr of:expr attrs:marks [body:{step}]
node checkbox = says:expr of:expr attrs:marks [body:{step}]
node check_field = says:expr of:expr attrs:marks [body:{step}]
node consent = says:expr of:expr attrs:marks [body:{step}]
node input = says:expr of:expr attrs:marks [body:{step}]
node text_field = says:expr of:expr attrs:marks [body:{step}]
node money_field = says:expr of:expr attrs:marks [body:{step}]
node number_input = says:expr of:expr attrs:marks [body:{step}]
node otp_input = says:expr of:expr attrs:marks [body:{step}]
node password_input = says:expr of:expr attrs:marks [body:{step}]
node text_area = says:expr of:expr attrs:marks
node color_picker = says:expr of:expr attrs:marks [body:{step}]
node slider = says:expr of:expr attrs:marks [body:{step}]
node rating = says:expr of:expr attrs:marks [body:{step}]
node date_picker = says:expr of:expr attrs:marks [body:{step}]
node date_field = says:expr of:expr attrs:marks [body:{step}]
node time_input = says:expr of:expr attrs:marks [body:{step}]
node yes_no = says:expr of:expr attrs:marks [body:{step}]
node pagination = says:expr of:expr attrs:marks [body:{step}]
node collapsible = says:expr [of:expr] attrs:marks body:{node}
node segmented_control = says:expr of:expr attrs:marks [body:{choice}]
node tab_list = says:expr of:expr attrs:marks [body:{choice}]
node select = says:expr of:expr attrs:marks [body:{choice}]
node listbox = says:expr of:expr attrs:marks [body:{choice}]
node combobox = says:expr of:expr attrs:marks [body:{choice}]
node entity_picker = says:expr of:expr attrs:marks [body:{choice}]
node radio_group = says:expr of:expr attrs:marks [body:{choice}]
node choice_cards = says:expr of:expr attrs:marks [body:{choice}]
node multi_select = says:expr of:expr attrs:marks [body:{choice}]
node combobox_multi = says:expr of:expr attrs:marks [body:{choice}]
node listbox_multi = says:expr of:expr attrs:marks [body:{choice}]
node checkbox_group = says:expr of:expr attrs:marks [body:{choice}]
node check_cards = says:expr attrs:marks [body:{node}]
node toggle_group = says:expr of:expr attrs:marks [body:{choice}]
node kpi_strip = attrs:marks [body:{node}]
node facts = attrs:marks [body:{node}]
node stepper = says:expr of:expr attrs:marks [body:{node}]
node breakdown_list = says:expr attrs:marks [body:{node}]
node breadcrumbs = attrs:marks [body:{node}]
node activity_feed = says:expr attrs:marks [body:{node}]
node item_list = attrs:marks [body:{node}]
node icon_rows = attrs:marks [body:{node}]
node dropdown_menu = says:expr attrs:marks [body:{node}]
node mini_bars = says:expr attrs:marks [body:{node}]
node sparkline = says:expr of:expr attrs:marks
node funnel_chart = says:expr attrs:marks [body:{node}]
node donut_chart = says:expr attrs:marks [body:{node}]
node scatter_chart = says:expr attrs:marks [body:{node}]
node checklist = says:expr attrs:marks [body:{node}]
node tabs = says:expr [of:expr] attrs:marks [body:{node}]
node accordion = attrs:marks [body:{node}]
node carousel = says:expr [of:expr] attrs:marks body:{node}
node plate = attrs:marks body:{node}
node container = attrs:marks body:{node}
node toolbar = says:expr attrs:marks body:{node}
node toolbar_group = attrs:marks body:{node}
node field = says:expr attrs:marks body:{node}
node form_section = [says:expr] attrs:marks body:{node}
node form_actions = attrs:marks body:{node}
node why_not = says:expr attrs:marks body:{node}
node bulk_action_bar = says:expr attrs:marks body:{node} [clear clear:{step}]
node navigation_group = says:expr attrs:marks body:{node}
node grid = attrs:marks body:{node}
node flow = attrs:marks body:{node}
node form_columns = attrs:marks body:{node}
instead div, box, vstack, section, panel: "what stands under each other is a `col`, and beside each other a `row`"
instead hstack: "what stands beside each other is a `row`, and under each other a `col`"
instead view, fn: "a piece of what is drawn is a `component`: `component Row(it: Todo) \{ … }`"
instead for, foreach, map, list: "write `each it in todos by it.id \{ … }`"
instead span, p, label: "write `text \"…\"`"
instead title, h1, h2, h3: "write `heading \"…\"`"
instead textbox, textfield, field_text: "write `text_field \"New task\" draft`, where `draft` is in the `state`"
instead search: "write `input \"Search\" looking leading=magnifying_glass clearable`"
instead check: "write `check_field \"Done\" done`, or `switch_row \"Done\" done`"
instead segments, choose: "write `segmented_control \"Shown\" shown`, where `shown` is one of a few texts: `type Shown = \"all\" | \"open\"`"
instead radio: "write `radio_group \"Size\" size`, where `size` is one of a few texts"
instead modal, popup: "write `dialog \"Sure?\" asking \{ … }`, where `asking` is in the `state`"
instead sheet: "write `drawer \"Job\" opened \{ … }`, where `opened` is in the `state`"
instead alert: "write `callout \"Nothing was sent\" critical`, or `confirm \"Sure?\" asking \{ … }` for one that asks"
instead spacer: "write `space`"
instead line, divider, hr: "write `separator`"
instead progress: "write `progress_bar \"Done\" done all`, or `meter 0.4`"
instead data_table, datagrid, grid_table: "write `table \"Jobs\" each j in jobs by j.id \{ column \"Ref\" = j.ref }`"
instead kanban_board, kanban: "write `board \"Jobs\" each j in jobs by j.id lane j.stage \{ card j.ref }`"
instead chart: "one is a `bar_chart`, `line_chart`, `area_chart` or `stacked_bar_chart`: `bar_chart \"Sales\" each m in months at m.name \{ series \"Sold\" = m.sold }`"
instead window, screen: "the window is the `app`: `app \"Today\" width=420 \{ … }`"
instead app_shell, sidebar, nav: "an app with a `page` in it has the way between its pages at its side: `page jobs \"Jobs\" icon=wrench \{ … }`"
instead const, var, val, store, model: "what is remembered is `state \{ draft: text = \"\" }`, and what is worked out a `let`"
instead push, append, insert: "write `add todos \{ said = draft }`"
instead remove, filter: "write `delete todos where done`"
instead set: "write `draft = \"\"`"
instead navigate, goto, open_page: "write `go jobs`"
instead notify: "write `toast \"Saved\" good`"
instead fetch, request, call: "what a source is asked is said once: `source shop at \"http://…\" \{ read find(like: text) -> [Bike] from get \"/bikes\" }`, and then `load bikes = find(search)` at the top, or `do order(…)` where something is pressed"
instead send, submit_to: "write `do order(…)`, which goes on once it is answered: `do order(…) as made \{ … } catch why \{ … }`"
instead on, handler: "what is done under a name is an `action`: `action pay \{ … }`"
instead none, empty: "what is said where there are no rows stands after the table: `table … \{ … } else \{ empty_state \"No orders\" }`"
instead api, server: "what is asked over HTTP is a `source`: `source shop at \"http://…\" \{ … }`"
instead reload, refresh: "write `load bikes`, by the name of what is loaded"
instead wait, timeout, delay: "write `after 3s \{ … }`"
instead onclick, click, press: "what a `button` does stands in the block after it, and what a `row` or a `col` does after `tap`"
instead stat, metric, kpi: "write `stat_card \"Sold\" 66`, or several beside each other as a `kpi_strip`"
instead timeline, feed, history: "write `activity_feed \"What happened\" \{ item \"Amina\" = \"2 min ago\" did=\"closed\" }`"
instead date_input, datepicker, date, calendar_field: "write `date_picker \"Day\" when`, where `when` is a `day?` in the `state`"
instead number_field, spinner, quantity: "write `number_input \"How many\" amount min=0 max=10`"
instead dropdown, picker: "write `select \"Size\" size`, where `size` is one of a few texts, or `select \"Who\" who \{ each p in staff \{ item p.name = p.id } }`"
instead submit: "write `button \"Send\" primary \{ … }` in the `form`"
instead return, exit: "write `stop`, which ends what is done here"
instead image, img, photo: "write `picture \"The front\" car.photo height=200`, where `photo: picture` is of what a `source` answers, or `artwork \"Otter\" height=90` for one that is drawn"
instead link, a: "write `button \"Open\" ghost \{ go jobs }`"
instead option: "write `item \"Paid\" = \"paid\"`"
```
