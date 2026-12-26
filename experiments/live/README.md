# A page that answers as you type: a trial

Not part of BloodScript, and its words are not settled. It asks one question: can a `.page.bs` view remember something, be drawn by the server first, and go on in
the browser as WebAssembly, with no JavaScript written by whoever makes the page?

```
view Shop(bikes: [Bike]) {
  state { search: text = "" }

  input type="search" value=search                 // both ways: what is typed is `search`
  ul { each b in bikes where contains(lower(it.name), lower(search)) by b.id { li { = b.name } } }
  button { "Clear" } on click { search = "" }
}
```

The whole page is [`shop.page.bs`](shop.page.bs). A view without a `state` stays what it was: HTML, and nothing sent with it.

```sh
node live.mjs                               # public/shop.wasm, from the same Blood that draws it on the server
bs run                                      # http://localhost:8080
node check.cjs http://localhost:8080        # uses it in a browser
```

## How it goes

1. The server draws the view as it is at first, and sends what it was given beside it, as JSON.
2. `live.js` loads the WebAssembly. What is typed and clicked until then is kept, and done once it is there.
3. When something is done, Blood draws the view up to where that stands, does it there, and draws the view again as it is then. So the item of an `each` need not be
   sent, and nothing in the HTML says what may be done.
4. `live.js` changes in the page what differs. What is the same is left alone, and so the cursor, the focus and the scrolling stay.

## What it costs

`node measure.cjs ADDRESS`, against the same page in React 19 and written by hand (`twins/`), Chromium, slowed down four times:

| | Blood | React | by hand |
|---|---|---|---|
| program, compressed | 53.6 KB | 60.2 KB | 0.7 KB |
| slow phone network: seen | 384 ms | 376 ms | 380 ms |
| slow phone network: answers | 1,087 ms | 1,073 ms | 470 ms |
| a key, 40 bikes | 3.0 ms | 2.6 ms | 1.6 ms |
| a key, 200 bikes | 6.7 ms | 5.1 ms | 3.7 ms |
| a key, 1,000 bikes | 27.7 ms | 19.9 ms | 14.8 ms |
| into the basket, 40 bikes | 3.7 ms | 3.4 ms | 3.4 ms |
| into the basket, 200 bikes | 10.6 ms | 5.5 ms | 4.1 ms |
| into the basket, 1,000 bikes | 32.3 ms | 15.6 ms | 4.2 ms |

## What it does not do

- One view of a page has a `state`, and what it draws with other views does nothing by itself.
- It asks nothing of the server after the page is there, except by a form.
- **All that a view is given is in the page's source**, also what it does not draw. For real, only what it uses may be sent.
- What can be typed is a text, an `int?` or a tick.
