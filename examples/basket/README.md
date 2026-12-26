# Basket

A bike shop whose page answers as somebody types and clicks, with no JavaScript written for it and no API beside it.

| | |
|---|---|
| [`shop.model.bs`](shop.model.bs) | the bikes, and what is asked of them. What the shop paid, and whom, is in the same table |
| [`shop.page.bs`](shop.page.bs) | the page: a search that asks the server, a basket, and a row for each bike that opens, each with its own `style` |
| [`shop.style.bs`](shop.style.bs) | what the whole shop looks like, and the names for it. How each component looks stands in that component |
| [`front.route.bs`](front.route.bs) | the one address it has |

```sh
cd examples/basket
bs run          # on http://127.0.0.1:8080
```

- Look for `heron`. The address becomes `/?search=heron`, and the bikes come from the database. What was in the basket stays there.
- Open one of them with *More*, and empty the search: it stays open while the others come back around it.
- Look at the page's source. The bikes are there, as the browser draws them again, and `paid` and `supplier` are empty: no component uses them.
- Turn JavaScript off. The page is the same, and `/?search=heron` still answers.

[How that goes](../../docs/page.md#components-that-go-on-in-the-browser).
