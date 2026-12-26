# The languages of BloodScript

**New here? [Start here](start.md)**: `bs new shop && cd shop && bs run` is an app that runs, and that page takes it from there to one where people sign in.

Each is a small language for one thing, in files of its own, and all of them share the same [values](values.md). They import each other, and are checked together.

| | For | A file |
|---|---|---|
| [**HTML**](html.md) | pages and components, with all of HTML, typed | `site.html.bs` |
| [**Styles**](style.md) | CSS that is checked, with names of your own | `site.style.bs` |
| [**Models**](model.md) | tables, and what is asked and changed, over SQLite or Postgres | `shop.model.bs` |
| [**Routes**](route.md) | pages, forms and APIs over the web, and who may use what: Bloodwork | `front.route.bs` |
| [**Flows**](flow.md) | what happens by itself: queues, files, clocks, Kafka, SQS | `night.flow.bs` |
| [**Rules**](rules.md) | decisions with their reasons, and decision tables | `price.rules.bs` |
| [**Resources**](resource.md) | data under one name, from your database or somebody else's API | `orders.resource.bs` |
| [**Config**](config.md) | what differs between your desk and where the app runs | `shop.config.bs` |
| [**Screens**](ui.md) | windows, and canvases on a page, drawn by RaktUI | `desk.ui.bs` |
| [**Apps in one file**](app.md) | a whole business app, served by Rakt, which is not open yet | `tick.app.bs` |

- [**Components to begin with**](design.md): `bs add design` has buttons, cards, dialogs and how they look in your app, as files of its own.
- [**A language of your own**](own.md): how a `.lang.bs` makes one.
- [**Values**](values.md): types, functions, `when`, days and times. The same everywhere.
- [**Scripts**](scripts.md): a `.bs` file by itself.
- [**The cheat sheet**](../CHEATSHEET.md): all of it on a page.


Every sample here that begins with the name of its file is checked by the compiler, and what the compiler says is what it said.
