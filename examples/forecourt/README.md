# Forecourt

A place to sell used cars: six dealers, sixty cars, and everything between somebody's first question and a sale. Buyers have pages of plain HTML. The desk has a window
of its own, or a canvas on a page, drawn by [RaktUI](https://github.com/rbaljinder/RaktUI).

| | |
|---|---|
| [`cars.model.bs`](cars.model.bs) [`leads.model.bs`](leads.model.bs) [`people.model.bs`](people.model.bs) | what is kept, what is asked of it, and what is done with it |
| [`money.rules.bs`](money.rules.bs) [`desk.rules.bs`](desk.rules.bs) | what a loan costs, what an offer is worth, when a car can be driven, which question is hot, each with its reason |
| [`site.route.bs`](site.route.bs) [`buyer.route.bs`](buyer.route.bs) | the pages, and the forms to ask, to drive and to offer. Nobody has to join for those |
| [`photos.route.bs`](photos.route.bs) | the photographs of a car, sent by who works here: `/cars/FC-1003/photos` once signed in. They are kept in `photos/` |
| [`cars.route.bs`](cars.route.bs) [`leads.route.bs`](leads.route.bs) | the calls of the desk and of other programs. [`auth.route.bs`](auth.route.bs) says who anybody is |
| `look` `home` `cars` `car` `buyer` `who` `.page.bs` | the HTML, with [`site.css`](public/site.css) |
| [`background.flow.bs`](background.flow.bs) | letters, whoever keeps a car hears when it gets cheaper, a hold ends after two days and whoever asked is told, a note on what nobody has answered, the month's figures |
| [`services.resource.bs`](services.resource.bs) | what others do: who sends the letters, and who knows what cars go for |
| [`forecourt.config.bs`](forecourt.config.bs) | what is another where it runs |
| [`finance.blood`](finance.blood) | the arithmetic of a loan, in Blood |
| [`desk/`](desk) | the desk: a file for each screen, and [`desk.ui.bs`](desk/desk.ui.bs) that has them all |

## Running it

```sh
cd examples/forecourt
MAIL_KEY=none bs run              # on http://127.0.0.1:8080
node fill.mjs                     # sixty cars, eight questions, and a key for the desk
```

`fill.mjs` goes in by the same forms and calls as everybody else, and says who can sign in. From the top of this repository, with a checkout of RaktUI beside it:

```sh
API_URL=http://127.0.0.1:8080/api API_KEY=key_… node ui.mjs examples/forecourt/desk/desk.ui.bs --run
```

The letters go to `MAIL_URL`, and what cars go for comes from `GUIDE_URL`: without them a letter is tried five times and kept in `not-sent/`, and a car has no such line.

`node --test test/dealership.test.mjs` does all of this: a lot is filled, asked about and sold from, on pages, by calls and in the window.

The dealers, the cars and their prices are made up. Where the photographs are from is in [`public/photos/CREDITS.md`](public/photos/CREDITS.md).
