# Styles, `.style.bs`

CSS, checked. Its properties and their values are the ones you know. New are names for what is said more than once, blocks in blocks, and a compiler that knows
all of its words. What comes out is one small file of plain CSS, with nothing of this left in it.

```
// shop.style.bs
theme {
  blood = #b3122a
  panel = #171314
  gap   = 12px
}

body { margin: 0  background: panel  font: 16px/1.5 system-ui, sans-serif }

.bikes {
  display: grid
  gap: gap
  grid-template-columns: repeat(3, 1fr)

  li:hover { border-color: blood }
  .sold { opacity: 0.5 }
  on phone { grid-template-columns: 1fr }
}
```

```
// shop.html.bs
component Bikes(names: [text], sold: text) {
  ul class="bikes" { each name in names by name { li class="{name == sold ? "sold" : ""}" { = name } } }
}
```

```
// front.route.bs
import "shop.html.bs"

style "shop.style.bs"
page "/" "Bikes" -> Bikes names=["Gazelle", "Batavus"] sold="Batavus"
```

`style` in a file of [routes](route.md) is all it takes: every page of the app has the style, and there is no folder to serve. This is what a browser is sent, on lines of its own here:

```css
body{margin:0;background:#171314;font:16px/1.5 system-ui,sans-serif}
.bikes{display:grid;gap:12px;grid-template-columns:repeat(3,1fr)}
.bikes li:hover{border-color:#b3122a}
.bikes .sold{opacity:.5}
@media (width<40rem){.bikes{grid-template-columns:1fr}}
```

It has an address with what is in it, `/styles/shop-095a533b64.css`. A browser asks for that once and keeps it, and the first page after a change names another.

## What differs from CSS

| | |
|---|---|
| `gap: 12px` | a line ends it, and there is no `;`. Several may stand on a line, and a block after them if it starts with a mark, `.sold {` or `&:hover {` |
| `// why` | a comment, to the end of its line |
| `theme { gap = 12px }` | a name of your own. A value has it by that name, `padding: gap`, and in a sum, `calc(2 * gap)` |
| `.bikes { li { … } }` | `li` in a `.bikes`. `> li`, `+ li` and `~ li` as in CSS |
| `&:hover`, `&.sold`, `.dark &` | `&` is what the block round it is about: a `.bikes:hover`, one that is also `.sold`, one in a `.dark` |
| `on phone { … }` | what is so on a window of this width. It stands in a block, or has blocks in it |

**A class has its dot**, as in CSS: `.nav` is whatever has `class="nav"`, and `nav` is the element. So a name without a dot is held to the elements there are.

**A name of the theme is put in as what it is**, so a browser has nothing to look up. One may be made of those before it: `rule = 1px solid line`. It cannot be called as a colour is, and
where it would be a word of that very property as well, the compiler asks for another name. For what changes while a page is open there are CSS's own: `--tone: blood` and `var(--tone)`.

## Windows and paper

| | where a window is |
|---|---|
| `on phone` | less than `40rem` wide |
| `on tablet` | from `40rem`, and less than `64rem` |
| `on desk` | `64rem` or more |
| `on below 50rem`, `on above 50rem` | less than that; that or more. A name of the theme will do |
| `on print` | on paper |

The rest is written as in CSS: `@media (prefers-reduced-motion: reduce) { … }`, `@supports`, `@container`, `@layer`, `@font-face` and `@keyframes`.

```
// motion.style.bs
import "shop.style.bs"

@keyframes arrive {
  from { opacity: 0  translate: 0 gap }
  to { opacity: 1 }
}

.card {
  padding: gap calc(2 * gap)
  transition: border-color 0.2s
  animation: arrive 0.3s ease-out

  &:hover, &:focus-within { border-color: blood }
  > h2 { margin: 0 }
  @media (prefers-reduced-motion: reduce) { animation: none }
}
```

## Several files

`import "shop.style.bs"` brings its `theme` and all it says, which then goes before what is said here, once, however many files import it. An app has one `style`, so that is the file that
imports the others. A file with a `theme` and nothing else is a fine one to have beside them.

A whole one to begin with, with components that go by it, is had by [`bs add design`](design.md).

## In a component

How one component looks can be said in the component, beside what it draws:

```
// row.html.bs
component Row(name: text, sold: bool) {
  li class=(sold ? "sold" : "") {
    b { = name }
    button { "Ride it" }
  }
  style {
    li { display: flex  gap: gap  align-items: center }
    b { flex: 1 }
    .sold { opacity: 0.5 }
    .sold b { text-decoration: line-through }
    button:hover { background: blood }
  }
}
```

It is the same CSS, and may use the `theme` of the app's `.style.bs`. It is about the elements that this component draws and about no others: `button` here is not the button of whoever
draws a `Row`, nor one in a component that `Row` itself draws. So names can be short, and two components may each have their own `.sold`. Each element is sent with whose it is,
`<button data-in="row.Row">`, and that is what the style asks for: `button:hover[data-in="row.Row"]{…}`.

- **One file for the whole app**: what the components say goes after the app's own style, in the same sheet at the same address. What no route imports is not in it.
- **What is of the whole app** stands in the `.style.bs`: a `theme`, `body`, `@keyframes`, `@font-face`, `@layer`.
- **The app's style counts here as well.** Its `button { … }` is about every button, and where both say something of one, the component's is what holds.
- **To place another component**, put an element round it, or give it something to go by: `Row wide=true`.
- A component has one `style`, as it has one `state`, beside what it draws and not in it. `style { """…""" }`, with a text, is still the element of HTML.

## With the pages

`bs check` holds the classes of the pages to those of the style, though neither names the other:

- **A class that is almost one of the style's** is a mistake: ``no style of this app has the class `biks`; did you mean bikes?``
- **A class that is like none of them, and one that no page has**, are told of and are no mistakes: a script may use either.
- **A class that a component speaks of in its own `style`** is known in that component, and nowhere else. It is told of an element there that the component does not draw.
- **What is only known once a page is drawn** is left alone. Of `class="badge {tone}"` it is `badge` that is looked at.

An app whose `style` is an address, `style "/assets/site.css"`, or whose pages have a `link` or a `style` of their own, is held to none of this.

## When something is wrong

`bs check` says what is wrong, where, and often what you meant.

```
// wrong.style.bs
theme { blood = #b3122a  gap = 12px }

.bikes {
  grpa: gap
  color: blod
  display: gird
  width: 12
  margin: 12pz
  background-color: gap
  li:hovr { color: blood }
  on fone { gap: 0 }
}
bikes { padding: gap }
.sold { animation: fade 1s }
```

```
5:3: there is no property `grpa`; did you mean gap?
6:10: `color` has no `blod`; did you mean blood?
7:12: `display` has no `gird`; did you mean grid?
8:10: say of what, as `12px`: `width` takes a length
9:11: nothing is measured in `pz`; did you mean px?
10:21: `background-color` takes no length, and `gap`, which is `12px`, is one: it takes a colour
11:5: there is no `:hovr`; did you mean hover?
12:6: nothing is called `fone` that a page is shown on; did you mean phone?
14:1: there is no element `bikes`: a class is written with a dot, `.bikes`
15:20: there is no `@keyframes fade` here or in a file this one imports
```

- **A property is said once in a block.** The later would win in silence. For what only some browsers have there is `@supports`.
- **`width: 12` is no length**, though `line-height: 1.5` and `margin: 0` are fine.
- **What a function takes is not looked at** beyond its words, names and units: `rgb(1, 2)` is let through.

## From Blood

`shop.style.CSS` is the text, for whoever serves it without a file of routes.

## Every word

This is what `bs language style` prints, and what the language is read by. The rest is CSS's own. Of the words that every language has, which stand first, it has `import` alone.

```
language style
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

// What is written is CSS, with these changes: a line ends a value, and nothing else has to; one block may stand in another,
// and is then about what is in that one, or with `&` about that one itself; a comment starts with `//`; and there are the words here.
verbatim

// Names for what is said in more than one place, `blood = #b3122a`, which a value then has in it by their name, `color: blood`.
top theme = body:{name}
name _ = name:name

// What is so where a window is this wide: `phone`, `tablet`, `desk`, `below 50rem` or `above 50rem`. And on paper: `print`.
top on = where:name body:{top}

// `.sold { … }`, `nav a:hover { … }`, `&:focus { … }`: what it is about, as CSS says it, with `gap: 12px` in it for each property.
// `@media`, `@supports`, `@container`, `@layer`, `@keyframes` and `@font-face` are CSS's own.
top _ = [body:{top}]
```
