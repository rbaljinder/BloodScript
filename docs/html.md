# HTML, `.html.bs`

Typed, and with components. A page is made of them, and a component is a function from what it is given to HTML. All of HTML is there: every element of the standard with its
attributes, and SVG and MathML with it.

```
// garage.html.bs
type Car { id: int  name: text  price: int  sold: bool  note: text? }

component Cars(cars: [Car]) {
  h1 { "{count(cars)} cars" }
  ul {
    each car in cars by car.id {
      li class=(car.sold ? "sold" : "here") {
        a href="/cars/{car.id}" { = car.name }
        if car.note { p { = car.note } }
      }
    } else {
      li { "Nothing on the lot today." }
    }
  }
}
```

In an app, a [route](route.md) puts it at an address:

```
page "/cars" "Cars" -> Cars cars=cars()
```

An element is its name, its attributes, and a block with what stands in it. There are no closing tags and no commas.

## Text and values

```
// words.html.bs
component Words(name: text, count: int, price: number, on: date) {
  p { "Just text" }
  p { "Hello {name}, you have {count}." }        // a text with values in it
  p { = name }                                   // a value by itself
  p { "It is " b { = fixed(price, 2) } " now." } // an element among text
  p { = format(on, "D MMMM YYYY") }
}
```

**What is drawn is always escaped.** `<b>` in somebody's name comes out as those three letters, and there is no way to draw a value as HTML.

A text over several lines stands between `"""`. Nothing in it is read as anything else, so a `{` in it is just that:

```
// poem.html.bs
component Poem {
  pre { """
    Roses are red,
      this line is set in by two.
  """ }
}
```

Lines and spaces stay as they are in a `pre`, and there alone. The [functions](values.md#functions) there are, such as `count`, `join`, `upper` and `format`, are the same in every language.

## Attributes

They go by HTML's own names: `for`, `class`, `colspan`, `tabindex`, `datetime`.

```
// attributes.html.bs
component Attributes(id: int, open: bool, hint: text?, shade: text) {
  input name="email" type="email" required        // there or not: a name by itself
  button disabled=(!open) { "Send" }              // or by a condition
  p title=hint { "x" }                            // left out when there is no hint
  p data-id=id aria-hidden=open { "x" }           // `data-…` and `aria-…` are yours
  p style.background-color=shade { "x" }          // one property of a style
}
```

## Some of it, one of several, and each of a list

```
// states.html.bs
type State = "new" | "paid" | "sent"
type Order { id: int  state: State  note: text?  lines: [Line] }
type Line { what: text  count: int }

component States(order: Order, staff: bool) {
  if order.note { p { = order.note } }           // in here the note is there, and no longer a `text?`
  if staff && order.state == "new" {
    p { "To be paid." }
  } else if order.state == "paid" {
    p { "To be sent." }
  }

  when order.state {                             // a new state is a mistake here until it has a case
    "new", "paid" -> { p { "We are on it." } }
    "sent" -> { p { "On its way." } }
  }

  each line, i in order.lines where line.count > 0 {
    p { "{i + 1}. {line.count} × {line.what}" }
  }
  each n in 1..4 { span { = n } }                // 1, 2 and 3
}
```

- `by line.id` after the list says what tells one item from another. Without it that is the place in the list.
- `else { … }` after an `each` is for when there is none.
- `let first = order.lines.what` gives a name to something for what follows it in the block.

## Components in components

A component is used as an element is, by its name. What stands in its block is drawn where it says `slot`.

```
// panels.html.bs
component Panel(title: text, wide: bool = false) {
  section class=(wide ? "wide" : "narrow") {
    h2 { = title }
    slot
  }
}

component Desk(name: text) {
  Panel title="Today" { p { "Good morning, {name}." } }
  Panel title="Later" wide=true { p { "Nothing yet." } }
}
```

Components of another file are there once it is imported: `import "panels.html.bs"`.

How a component looks may stand in it. It is about what this component draws, and no other, and [may use the names](style.md#in-a-component) of the app's style:

```
// note.html.bs
component Note(said: text) {
  aside {
    p { = said }
  }
  style {
    aside { padding: 1rem  border-left: 4px solid crimson }
    p { margin: 0 }
  }
}
```

## A whole page

Most pages of an app are a component with what goes in the `body`. The rest is put round it, with the title and `style` that the routes say. When you want the head to be
your own, a component may be all of it, and other components stand in that one:

```
// site.html.bs
component Site(title: text, about: text) {
  html lang="en" {
    head {
      meta charset="utf-8"
      meta name="viewport" content="width=device-width"
      title { = title }
      meta name="description" content=about
      link rel="icon" href="/favicon.svg"
      style { """
        body { margin: 0 }
        main { max-width: 60rem; margin: auto }
      """ }
    }
    body { main { slot } }
  }
}

component Shop(name: text) {
  Site title=name about="Bikes, and who mends them" {
    h1 { = name }
    p { "Open until six." }
  }
}
```

It is sent as it is, from `<!DOCTYPE html>` on. If it says no title it gets the one of its address, and it gets the `style` of the routes too.

## Forms

```
// form.html.bs
component Booking(action: text, bikes: [Bike], values: fields, errors: fields) {
  form method="post" action=action {
    label { "Your name" input name="name" value=values.name required }
    if errors.name { p class="wrong" { = errors.name } }

    label { "Which bike" select name="bike" value=values.bike {
      each b in bikes by b.id { option value=b.id { = b.name } }
    } }
    label { "What is wrong with it" textarea name="fault" rows=4 { = values.fault ?? "" } }
    button { "Book" }
  }
}
type Bike { id: int  name: text }
```

- **What a `select` or a `textarea` holds** is its `value`. Several of a `select multiple` are a list: `value=chosen`. Or an option says it: `option value="2" selected=(many == 2)`.
- **`values` and `errors`** are what was typed and what is wrong with it, by name, when the page is that of a [`form` route](route.md#forms). To change something that is there, say what was typed, or else what is
  kept: `value=(values.name ?? bike.name)`.
- **What a form sends is held to what its route asks for**, so a misspelled `name` is found by `bs check`.
- **Files** need `method="post" enctype="multipart/form-data"` and an `input type="file"`; [the route](route.md#files-that-are-sent) does the rest.

## Styles and scripts

What pages look like is a file of its own, [`site.style.bs`](style.md), and `style "site.style.bs"` in the routes gives it to all of them. A component says how it alone looks [in a `style { … }`](style.md#in-a-component) of its own. A page can also have a sheet and scripts by itself:

```
// scripts.html.bs
component Scripts(start: text, amount: int) {
  link rel="stylesheet" href="/assets/site.css"
  script src="/assets/chart.js" defer
  div id="chart" data-amount=amount
  script type="application/json" id="start" { = start }   // a text that is JSON already
  script { """
    const amount = Number(document.querySelector('#chart').dataset.amount);
  """ }
  button onclick="this.nextElementSibling.showModal()" { "Ask" }
}
```

**What runs is always written out in the file.** A value in a `script`, a `style` or an `onclick="…"` is a mistake, so nobody's text can ever be run. A value goes in a `data-…`,
or in a `script type="application/json"`, and the script reads it there. What you give that has to be a text with JSON in it: a list or a record is not made into JSON for you.

**What search engines read**, `application/ld+json`, is the same. Mostly it can be written out:

```
// found.html.bs
component Found {
  script type="application/ld+json" { """
    {"@context": "https://schema.org", "@type": "BikeStore", "name": "The bike shop"}
  """ }
}
```

## The newer parts of HTML

These need no script at all:

```
// newer.html.bs
component Newer {
  button commandfor="ask" command="show-modal" { "When are you open?" }
  dialog id="ask" closedby="any" { p { "Until six." } }

  button popovertarget="more" { "More" }
  div id="more" popover="auto" { p { "And on Saturdays." } }

  details name="faq" { summary { "Do you mend boats?" } p { "No." } }
}
```

## SVG, MathML, and elements of your own

```
// drawn.html.bs
component Drawn(share: number, price: int) {
  svg viewBox="0 0 100 10" role="img" aria-label="How far it is" {
    rect width="100" height="10" fill="#37101a"
    rect width=(share * 100) height="10" fill="#e4243a"
  }
  math { mfrac { mn { "1" } mn { "2" } } }

  price-tag amount=price { = price }             // a custom element: a name with a dash in it
  user-card {
    template shadowrootmode="open" { b { slot name="who" } slot }
    span slot="who" { "Igor" }
  }
}
```

A `slot` in a `template`, or one with a name, is HTML's own. Anywhere else it is where a component draws its block.

## Components that go on in the browser

A page is HTML, and most need no more. Give a component a `state` and it goes on in the browser: what somebody types or clicks changes the state, and the component is drawn
again from it. Nothing else has to be installed or written.

```
// basket.html.bs
type Bike { id: int  name: text  cents: int  left: int }
type Line { bike: int  name: text  count: int }

component Shop(bikes: [Bike]) {
  state {
    search: text = ""
    basket: [Line]                                  // begins empty
  }
  load bikes by search                              // another search asks the server for its bikes

  input type="search" value=search                  // both ways: typing changes `search`
  ul {
    each b in bikes by b.id {
      li {
        = b.name
        button { "Add" } on click {
          if count(basket where it.bike == b.id) > 0 { update basket { count = count + 1 } where bike == $b.id }
          else { add basket { bike = b.id  name = b.name  count = 1 } }
        }
      }
    }
  }
  p { "{sum(basket.count)} in the basket" }
}
```

- **It is drawn on the server first**, as every page is, so it is there at once, without JavaScript and for a search engine. Then the same component goes on in the browser.
- **`value=search`** on an `input`, a `textarea` or a `select`, and `checked=open` on a checkbox, go both ways. A number or a date somebody types may be none, so what holds it is an `int?`, a `number?` or a `date?`.
- **`on click { … }`** after an element says what is done. There may be several, for `click`, `dblclick`, `input`, `change`, `submit`, `keydown`, `keyup`, `focus`, `blur`, `close`, `pointerdown`, `pointerup` and [`visible`](#more-of-it).
- **What is done is written as in a model**: `n = n + 1`, `add`, `update … where`, `delete … where`, `if`, `let`, and `require`, which goes on only where that holds. Only what is in the `state` changes.
- **Give a list a `by`**, so that a row stays the same row while others come and go.

- **`dialog aria-modal="true" open=asking { … } on close { asking = false }`** is open while that is so, over a page that waits, and `on close` is when whoever reads it closes it, with Escape too. `aria-modal`
  is a promise in HTML, and here it is kept. [`bs add design`](design.md) has a `Dialog` made of it, and much else.
- **A `role="menu"` in a `popover`** is put away once a `menuitem` in it was chosen, and the arrows go through it, as they do through the `tab`s of a `tablist`.

### Data from the server

**`load bikes by search`** asks the page's own address again, as `/?search=stone`, once somebody stops typing. So the route has to ask for `search`, and hands it to the component, which begins with it:

```
page "/" "The bike shop" (search: text = "") -> Shop bikes=bikes(search) search=search
```

There is no second API to write. Whoever may see the page may ask, and nobody else. The address bar follows, so a search can be sent to somebody. While it waits the component has `aria-busy="true"`.

**Only what a component uses is sent.** The browser needs its data to draw again, and gets the fields the component and those in it name. The others are blank before they leave the server:
that a bike has a `supplier` does not put it in the page. Two things to know:

- A field that is only asked about, `if bike.paid > 100 { … }`, is used, and is sent.
- What is given whole to a function of another file, or compared whole, is sent whole. A `secret` never is: that is a mistake `bs check` tells.

**`keep 5m`** after it, `load bikes by search keep 5m`, has what was loaded once shown again without asking for that long, as when somebody goes back to the search before.

Whoever comes back to the page after a while, or is online again, gets it as it is by then.

### Sending something

`send` asks a `post` of the same app, and the page stays where it is:

```
// todo.html.bs
type Todo { id: int  title: text  done: bool }

component Todos(todos: [Todo]) {
  state { title: text = ""  wrong: text = "" }
  load todos                                            // asked for again after each `send`

  form {
    input name="title" value=title
    button disabled=sending { "Add" }
  } on submit {
    send "/todos" { title }
    then { title = ""  wrong = "" }
    catch why { wrong = why }                           // what the server says is wrong
  }
  if wrong != "" { p role="alert" { = wrong } }
  each t in todos by t.id {
    label {
      input type="checkbox" checked=t.done on change {
        update todos { done = !done } where id == $t.id // shown at once
        send "/todos/{t.id}/mark" { done = !t.done }
      }
      = t.title
    }
  }
}
```

The other end is a `post` like any other, for a form as for this:

```
post "/todos" (title: text) {
  check title: len(trim(title)) > 0 else "Say what needs doing."
  do add_todo(trim(title))
  redirect "/"
}
```

- **What goes along** stands in braces, by the names the `post` asks for. `{ title }` is `{ title = title }`. An address that nothing answers at, a name it does not ask for, one that is missing, or a text for a number: `bs check` tells.
- **`then { … }`** is done once the server has done it, and **`catch why { … }`** where it has not: `why` is what its `check` says, or that it cannot be reached. Both may be left out.
- **What is loaded is asked for again** once it is answered. Only that can be shown as another before: `add`, `update` and `delete` on it show at once, and are taken back when the server says no.
- **A form with `on submit`** is seen to by the component, and is sent nowhere else.

### Waiting, and failing

A component that has a `load` or a `send` may ask three things about itself: whether it is `loading`, `sending`, or the last of it `failed`.

```
if loading { p { "Looking…" } }
if failed { p { "That did not come through." } button { "Try again" } on click { load bikes } }
```

What was there stays in the page meanwhile. `load bikes`, as something to do, asks once more.

### In the address

What `load` goes by is in the address of the page. So is whatever says `in address`, as a tab that somebody may send to somebody else:

```
state {
  search: text = ""
  tab: "all" | "sold" = "all" in address push
}
load bikes by search
```

Then `/?search=stone&tab=sold` opens as it was, and the route asks for `tab` as it does for `search`. What is as it begins is left out. With `push` the browser's way back goes through it: another tab, and back is the
one before. Without, the address is only changed. The rest of the `state` stays on the way back, so a basket is not lost.

### More of it

`on visible { … }` is done when somebody has nearly scrolled there:

```
state { many: int = 20 }
load bikes by many
…
if count(bikes) == many { p { "There are more." } on visible { many = many + 20 } }
```

### Components in components

Each component with a `state` keeps its own. One that wants something done outside itself takes an `action`, and whoever draws it says what that is:

```
// rows.html.bs
type Bike { id: int  name: text  about: text }

component Shop(bikes: [Bike]) {
  state { picked: text = "" }
  p { "{count(bikes)} bikes. {picked}" }
  each b in bikes by b.id {
    Row bike=b on pick { picked = b.name }
  }
}

component Row(bike: Bike, pick: action) {
  state { open: bool = false }
  div {
    button aria-expanded=open { = bike.name } on click { open = !open }
    if open { p { = bike.about } button { "This one" } on click { do pick } }
  }
}
```

What comes with an `action` is said where it is taken, and given a name where it is seen to:

```
// counted.html.bs
type Bike { id: int  name: text }

component Shop(bikes: [Bike]) {
  state { basket: int = 0 }
  p { "{basket} in the basket" }
  each b in bikes by b.id { Row bike=b on add(id, count) { basket = basket + count } }
}

component Row(bike: Bike, add: action(id: int, count: int)) {
  each n in [1, 5] by n { button { "{n} × {bike.name}" } on click { do add(bike.id, n) } }
}
```

A component without a `state` may take an `action` too, and hand it on: `Press go=pick`.

### A component in JavaScript

A chart, a map, an editor: where there is a library for it, a component may be written in JavaScript, in a file of the app.

```
// left.html.bs
// What the chart is given of a bike, and all that is sent to it.
type Bar { name: text  left: int }

use component Chart(bikes: [Bar], pick: action(name: text)) from "chart.js"

component Shop(bikes: [Bar]) {
  state { picked: text = "" }
  Chart bikes=bikes { p { "Drawing the chart…" } } on pick(name) { picked = name }
  if picked != "" { p { "You chose {picked}." } }
}
```

```js
// chart.js
export function Chart(element, props, does) {
  const draw = ({ bikes }) =>
    element.replaceChildren(
      ...bikes.map((bike) => {
        const bar = document.createElement('button');
        bar.textContent = `${bike.name} ${'▮'.repeat(bike.left)}`;
        bar.onclick = () => does.pick(bike.name);
        return bar;
      }),
    );
  draw(props);
  return { update: draw, remove() {} };
}
```

- **`element`** is the component's own. Whatever is in it is left alone when the page is drawn again.
- **`props`** is what it is given. `update(props)` is called when that is something else, and `remove()` when the component goes. Either may be left out: without `update` it begins anew.
- **`does.pick(name)`** does the action. What is given is held to its type, so a number for a `text` is an error in the console.
- **The block** is what the server draws until the script is there, and what stays where it does not work.
- **It gets what it asks for.** `[Bar]` may be given a list of bikes that have more to them: the name and the count are sent, and nothing else. A `secret` is a mistake, as anywhere.
- **A date or a time** is a text there, `2026-12-23`, and what may be missing is `null`.
- **A page without a `state`** may have one as well. Nothing answers its actions there.

`bs check` says when there is no such file, or it exports no `Chart`. `bs build` puts the script into the app with what it imports by a path, `./lib/uplot.js`, and what it names beside itself, `new URL("./lib/uplot.css", import.meta.url)`.
Nothing is fetched from anybody else's server.

**A package of npm** is brought along as one file for a browser. Many have one, called `esm` or `module` in their `dist`. For the others:

```sh
npm install chart.js        # anywhere: the app does not need it
npx esbuild chart.js/auto --bundle --minify --format=esm --outfile=lib/chart.js
```

[`examples/chart`](../examples/chart) does it with uPlot.

### What goes to the browser

All live components of an app are one small WebAssembly program that `bs run` and `bs build` make, for which they need Clang 19 or newer with its `wasm-ld`. It goes into the app itself, compressed, and a browser asks for it once.
A page with no `state` in it is sent none of that. [`examples/todo`](../examples/todo) is a small app and [`examples/basket`](../examples/basket) one with more to it.

For screens that are drawn natively there is [`.ui.bs`](ui.md). This is HTML, and stays that.

## Types and functions of your own

```
// stock.html.bs
type Size from "stock.Size" { width: int  name: text }     // a struct that Blood has: only what is read here
use money(cents: int) -> text from "shop.money"            // a function in Blood
fn label(size: Size) -> text = "{size.name}, {size.width} cm"

component Stock(size: Size, cents: int) {
  p { = label(size) }
  p { = money(cents) }
}
```

A page may also import the types of a model, the functions of a rule, and so on: `import "shop.model.bs"`.

## Where it is drawn

**In an app** a route draws it, and a browser is sent HTML and nothing else, but for [components with a `state`](#components-that-go-on-in-the-browser). Between two texts that stand side by side there is a `<!-- -->`, as React puts it there too.

**From Blood** it is a call: `garage.html.CarsProps { cars }.html()`.

**As a program by itself**, that reads JSON and writes HTML:

```sh
node bs.mjs build examples/listing.html.bs --with examples/shop.blood --native
dist/listing/listing Listing < examples/listing.json
```

**On a host in JavaScript** it is WebAssembly, and `host.mjs` loads it. A React twin is written beside it that takes the HTML over in the browser, which is what `action` is for:
`component Save(saved: bool, onSave: action?) { button onClick=onSave { "Save" } }`. The two draw the same, character for character, and [a test](../test/parity.test.mjs) draws thousands
of made-up pages both ways to hold them to it. A component with a head, a script, a template or an element of your own is drawn by the server alone, and one with a `state` is for an app.

[mistri](https://github.com/rbaljinder/mistri) is such a host. [`integrations/mistri/room.html.bs`](../integrations/mistri/room.html.bs) is its public room, every list and record that a signed-out visitor
is sent, and the same byte for byte:

| Forecourt, median | React | BloodScript |
|---|---|---|
| drawing a vehicle | 0.21 ms | 0.05 ms |
| drawing the list | 1.05 ms | 0.38 ms |
| the whole request, a vehicle | 50.7 ms | 51.8 ms |
| the whole request, the list | 43.1 ms | 42.1 ms |

Drawing is under 3% of what a visitor waits for there, so what is gained is lost in the rest.

## When something is wrong

A browser lets most mistakes be: an attribute that is not one, an element where it cannot stand. Here they are told, and that a component draws a `dialog` where it is used in a `p` is told as well.

```
// wrong.html.bs
type Car { price: int  note: text? }

component Card(car: Car) {
  img scr="/car.png"
  p { ul { } }
  p hidden="yes"
  p { = car.prise }
  p { = len(car.note) }
  script { = car.note }
}
```

```
5:7: `img` has no `scr`; did you mean src?
6:7: a `p` ends where a `ul` begins, so a browser draws it after: have it in a `div`
7:13: `hidden` takes a bool, and this is text
8:13: Car has no `prise`; did you mean price?
```

## Every word

This is what `bs language html` prints, and what the language is read by: `[…]` may be left out, `|` is one or the other, and `{…}` is a block.

```
language html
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

// A piece of page and the props it takes.
top component = name:name [params:params] body:{node}

// A component that is written in JavaScript, in a file of the app's: `export function Chart(element, props, does)`. What it is given is
// sent along with the page. What stands in its block is there until it is.
top "use component" = name:name [params:params] from path:expr

// Draws `then` when a condition holds or an optional value is there; inside, that value is no longer optional.
node if = when:expr then:{node} [else other:{node}]

// Draws its body once for every item. `by` is what tells one item from another; without it, the position.
node each = item:name [, index:name] in list:expr [where test:expr] [by key:expr] body:{node} [else none:{node}]

// What is worked out, or reached, under a name of its own for what stands after it in the same block.
node let = name:name "=" value:expr

// Where a component draws the block it was given.
// Inside a `template`, or with a name or a block of its own, it is HTML's `slot`.
node slot = attrs:attrs [body:{node}]

// An element, or another component by its name. After it stands what is done when something happens to it, in a component with a
// `state`: `on click { … }`, and `on` with the name of an `action` that a component takes, with a name for each thing that comes with it:
// `on pick(month) { … }`.
node _ = attrs:attrs [body:{node}] deeds:*{deed}
deed on = what:name ["(" with:marks ")"] body:{step}
node = value:expr

// How this component looks, and no other: CSS, as a `.style.bs` has it, whose theme it may use. It stands in the component itself.
node style = look:written

// What HTML has as there or not: `input name="email" required`, or `disabled=(left == 0)`.
bare: "allowfullscreen async autofocus autoplay checked controls default defer disabled formnovalidate hidden inert itemscope loop multiple muted nomodule novalidate open playsinline readonly required reversed selected alpha shadowrootclonable shadowrootdelegatesfocus shadowrootserializable"

// What is written here for marks that other ways to write a page have.
instead view, function, template, partial: "write `component Card(title: text) \{ … }`"
instead "<": "an element is its name and a block: `li \{ = plan.name }`"
// What a component remembers while somebody has the page open, and what each begins as.
node state = body:{cell}
// One that is `in address` is there for whoever is sent the page, or loads it anew: `?tab=sold`. With `push` the way back is what it was before.
cell _ = ":" of:type ["=" start:expr] ["in" address:flag [push:flag]]

// What it is given is asked for again whenever one of these in the `state` is another: `load bikes by search, only`. The address of
// the page has them, `?search=stone`, so whoever draws the component gives them too. With no `by` it is asked for after a `send`, and by `load`.
// What was loaded once is had without asking for as long as `keep` says: `load bikes by search keep 5m`.
node load = name:name [by names:marks] [keep for:expr]

// What something in the state becomes.
step _ = "=" value:expr
step let = name:name "=" value:expr
step if = test:expr body:{step} [else other:{step}]
// Goes on only when this holds, or is there, as it then is for what follows.
step require = value:expr
// A list in the state.
step add = list:expr body:{set}
step update = list:expr body:{set} where test:expr
step delete = list:expr where test:expr
set _ = ["=" value:expr]
// Does an `action` this component was given, which is up to whoever draws it: `do pick(bike.id)`.
step do = what:expr
// Sends this to a `post` of the app: `send "/bikes/{b.id}/sell" { count = 2 }`. What is loaded is asked for again after it, and shown as it
// was where that went wrong. What stands after `then` is done once the server has done it, and after `catch` where it has not, with what it said.
step send = to:text [with:{set}] [then done:{step}] [catch [why:name] lost:{step}]
// Asks for what is loaded once more, `load bikes`, as after it `failed`.
step load = name:name
```
