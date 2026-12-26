# Components to begin with

Buttons, cards, dialogs, tabs: `bs add design` puts them in your app, as two files that are yours from then on.

```sh
bs add design
```

| | |
|---|---|
| `design.html.bs` | the components, by the names that [RaktUI](https://raktui.dev) has for them |
| `design.style.bs` | how all of it looks: the colours by day and by night, the shapes, the type |

They are written in the languages you write in, [`html`](html.md) and [`style`](style.md), with nothing hidden and nothing to update: change what you like, and take out what you do not use.

```
// jobs.html.bs
import "design.html.bs"

component Jobs(names: [text]) {
  state { asking: bool = false  said: text = "" }

  AppShell name="Spoke & Sons" links=[Link { name = "Jobs"  to = "/" }] now="/" {
    PageHeader title="Jobs" { Button kind="primary" { "Close up" } on click { asking = true } }
    Card title="On the stand" {
      each n in names by n { Row between=true { = n Badge tone="info" { "in repair" } } }
    }
    Confirm title="Close up?" yes="Close up" open=asking on sure { asking = false  said = "Good night." } on close { asking = false }
    Toast open=(said != "") tone="good" { = said } on close { said = "" }
  }
}
```

```
// front.route.bs
import "jobs.html.bs"

style "design.style.bs"
page "/" "Jobs" -> Jobs names=["Gazelle", "Brompton"]
```

[`examples/design`](../examples/design) is an app made of them, with every one on a page of its own.

## What there is

| | |
|---|---|
| to press | `Button` `SegmentedControl` `Tabs` `Pagination` `Menu` with `MenuItem` |
| to fill in | `Field` round any field, `CheckField` round a box or a switch |
| to hold others | `AppShell` `PageHeader` `Card` `Row` `Col` `Grid` `Accordion` `Table` |
| to tell something | `Badge` `Callout` `EmptyState` `StatCard` `Facts` `Breadcrumbs` `ProgressBar` `Skeleton` |
| over the rest | `Dialog` `Drawer` `Confirm` `Toast` |

What each takes stands in its first line, in `design.html.bs`, and `bs check` holds you to it. A `kind` and a `tone` are one of a few words, so `tone="god"` is a mistake that is told.

- **`Button`** does something, `on click { … }`, goes somewhere, `to="/jobs"`, or sends the form it is in, `submit=true`.
- **A field is an element of HTML**, `Field label="Bike" error=wrong { input name="bike" value=bike }`, so all that an `input` can do, it can do here.
- **`Dialog`, `Drawer` and `Confirm`** are open while what they go by is so, `open=adding`, and say when they are to go: `on close { adding = false }`. The page behind one waits, Escape and a press beside it close it, and the focus goes back to where it was.
- **`Menu`** has a `name`, its own on the page. The arrows go through it, and it is put away once something in it is chosen.
- **`Toast`** stays until it is closed, or until what it goes by is no longer so.

What needs a `state` to work, whatever has an `on` that does something, is for a [page that goes on in the browser](html.md#components-that-go-on-in-the-browser). The others may stand in any page, and nothing is sent with them.

## How it looks

`design.style.bs` begins with its `theme`. Another brand is one line, and so are rounder corners:

```
theme {
  brand = light-dark(#1f5a96, #2f7fd0)
  round = 1rem
```

A colour is said for the day and for the night, `light-dark(#fff, #1e1819)`, and a page goes by what the reader's machine is set to. `html { color-scheme: dark }` keeps it night. Every name in the `theme` may
be used in a `style` of your own components, so those look as if they belong.

## The same names on a canvas

[`.ui.bs`](ui.md) is RaktUI itself, drawn by the GPU in a window or on a canvas, with 112 components. These are plain HTML and CSS, for pages. What a thing is called is the same in both, `Card` and `card`,
`Toast` and `toast`, so what you know of one helps you in the other. They are no more alike than that: these are fewer, simpler, and made of what a browser has.
