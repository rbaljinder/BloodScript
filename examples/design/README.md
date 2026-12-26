# Design

A bike workshop's jobs, made of the components that `bs add design` puts in an app.

| | |
|---|---|
| [`design.html.bs`](design.html.bs), [`design.style.bs`](design.style.bs) | what `bs add design` wrote: the components, and how they look |
| [`shop.html.bs`](shop.html.bs) | the page of jobs, with a dialog, a table and one that asks |
| [`parts.html.bs`](parts.html.bs) | every component there is, on a page to try them, at `/parts` |
| [`shop.model.bs`](shop.model.bs), [`front.route.bs`](front.route.bs) | the jobs, and the pages' addresses |

```sh
cd examples/design
bs run          # on http://127.0.0.1:8080
```

- Press *New job*, then Escape. The page behind it waits, and has the focus again.
- Take one off. It asks, and is gone from the page before the server has answered.
- Put another `brand` in `design.style.bs`, and `bs run` again.

[What there is, and how it goes](../../docs/design.md).
