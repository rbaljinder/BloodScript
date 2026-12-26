# Chart

A page in BloodScript with a chart in it from npm: [uPlot](https://github.com/leeoniya/uPlot), as it is.

| | |
|---|---|
| [`shop.html.bs`](shop.html.bs) | the page. `use component Chart(…) from "chart.js"` says what the chart is given, and what comes back |
| [`chart.js`](chart.js) | the chart: a function that is given an element, and answers with `update` and `remove` |
| [`lib/`](lib) | uPlot, as one file for a browser, with its style |
| [`shop.model.bs`](shop.model.bs), [`front.route.bs`](front.route.bs) | the bikes, and the page's address |

```sh
cd examples/chart
bs run          # on http://127.0.0.1:8080
```

- Choose *cargo*. The chart is told of other bikes, and moves on from where it was.
- Click a bar. The page looks for that bike.
- Look at the page's source. Of each bike the chart has its name and how many are left. That is all it asked for.

[How that goes](../../docs/html.md#a-component-in-javascript).

uPlot is © Leon Sorokin, under the [MIT licence](lib/uplot.LICENSE).
