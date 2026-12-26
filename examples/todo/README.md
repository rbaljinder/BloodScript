# Todo

A list that stays in the database, in one page that is never loaded anew, with no JavaScript written for it.

| | |
|---|---|
| [`todo.model.bs`](todo.model.bs) | the table, and what is asked and changed |
| [`todo.page.bs`](todo.page.bs) | the two components, each with what it remembers and how it looks |
| [`todo.style.bs`](todo.style.bs) | the names of the colours, and what goes for the whole page |
| [`front.route.bs`](front.route.bs) | the page, and what it sends to |

```sh
cd examples/todo
bs run          # on http://127.0.0.1:8080
```

- Tick one. It shows at once, and is put back if the server cannot do it: stop `bs run` and try.
- Choose *open*. The address becomes `/?show=open`, and the browser's way back leads to *all*.
- Add one with nothing in it. What the page says is what the `check` in `front.route.bs` does.

[How that goes](../../docs/page.md#sending-something).
