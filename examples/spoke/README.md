# Spoke

A bike workshop, small enough to read in one go, in which every language here has a file. Somebody brings a bike in on a page, is told by a letter when to come, and the bench has a
window of its own with what is on the stands.

| | |
|---|---|
| [`shop.model.bs`](shop.model.bs) | what is kept: people, bikes, parts, and what is asked and done with them |
| [`price.rules.bs`](price.rules.bs) | how long it takes, whether a day will do, and what it costs, each with its reason |
| [`front.route.bs`](front.route.bs) | the pages and forms of whoever has a bike, over [`shop.html.bs`](shop.html.bs), their HTML, and [`shop.style.bs`](shop.style.bs), what that looks like |
| [`api.route.bs`](api.route.bs) | the calls of the bench, and of other programs. [`auth.route.bs`](auth.route.bs) says who anybody is |
| [`background.flow.bs`](background.flow.bs) | what happens by itself, once something arrives or by the clock |
| [`services.resource.bs`](services.resource.bs) | what others have or do: who sends the letters, and who makes the bikes |
| [`shop.config.bs`](shop.config.bs) | what is another where it runs |
| [`letter.lang.bs`](letter.lang.bs) | a language of its own, twelve lines, that writes a flow. [`ready.letter.bs`](ready.letter.bs) is in it |
| [`bench/bench.ui.bs`](bench/bench.ui.bs) | the bench: a board, the parts and a drawer for a bike, drawn by [RaktUI](https://github.com/rbaljinder/RaktUI) |

## Running it

```sh
cd examples/spoke
MAIL_KEY=none bs run          # on http://127.0.0.1:8080
```

Whoever joins first owns the shop. An owner makes somebody a mechanic, and puts parts on the shelf, with a call: `post /api/people` and `post /api/parts`.
The letters go to `MAIL_URL`. While nobody answers there each is tried five times, and that of a booking is then in `look-at-these/`, with why.

The bench asks the API with a key, which `post /keys` makes for whoever has signed in. From the top of this repository, with a checkout of RaktUI beside it:

```sh
API_URL=http://127.0.0.1:8080/api API_KEY=key_… node ui.mjs examples/spoke/bench/bench.ui.bs --run
```

`node --test test/spoke.test.mjs` does all of this: a bike from booked to collected, the letters, and the bench pressed against the server.
