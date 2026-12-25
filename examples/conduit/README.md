# Conduit

A place to write, and to read what others wrote. [RealWorld](https://github.com/realworld-apps/realworld) wrote its API down so that frameworks can be compared by building the same
app. This is that app in BloodScript, and more than was asked for.

| | |
|---|---|
| [`api/`](api) | the server: models, rules, routes, flows, and a few pages for whoever comes by a link |
| [`screens/`](screens) | what people use, over that API, drawn by [RaktUI](https://github.com/rbaljinder/RaktUI): a window of its own, or a canvas on a page |
| [`spec/`](spec) | RealWorld's own tests of the API, 13 files of [Hurl](https://hurl.dev), as they were published at `4248dbe`, with their licence |

## Running it

```sh
cd api
MAIL_KEY=none STAFF_EMAIL=me@conduit.example STAFF_PASSWORD=look-after-it bs run       # on http://127.0.0.1:8080
```

`MAIL_KEY` is that of whoever sends its letters, and has to be set. The two for staff make the first of those who look after it. `DATABASE=postgres://…` keeps it all in Postgres
rather than in a file. The rest is in [`conduit.config.bs`](api/conduit.config.bs).

Its screens, from the top of this repository, with a checkout of RaktUI beside it:

```sh
CONDUIT_URL=http://127.0.0.1:8080/api node ui.mjs examples/conduit/screens/conduit.ui.bs --run
```

## Its tests

`HURL=/where/hurl/is node --test test/conduit.test.mjs` runs all of these, on SQLite, and on Postgres when `BS_TEST_PG` names one:

- **RealWorld's**, unchanged: 13 files, 157 requests.
- **Ours**, for what is beyond them, for what happens by the clock, and for the screens, pressed and typed in against the server.

RealWorld has tests for a browser too. They look for the elements of its HTML, which these screens have none of, so they are not run.

## What it has beyond RealWorld's

- **For whoever writes**: drafts; articles that come out by themselves on a day; taking one back; every earlier version, any of which can be had back; an address that goes on
  working after the title was changed; how many like, keep and talk about each.
- **For whoever reads**: search, what is trending, what is like this one, articles to keep, how long one takes, comments that answer comments, news of what others did, a letter on Mondays with what those
  they follow wrote, and a [feed](https://jsonfeed.org) for other programs.
- **For whoever looks after it**: people report what should not be there. Three reports hide an article until staff has looked at it, unless many more like it, and staff can keep somebody out.
- **All along**: limits on how often one may sign in, write and comment.

## Where to look

- [`auth.route.bs`](api/auth.route.bs) and [`people.route.bs`](api/people.route.bs): what all of the API has in common, said once, and calls nested in it.
- [`people.route.bs`](api/people.route.bs): signing in with a token, the errors as RealWorld words them, and `sent.bio`, for what was left out and what was sent empty.
- [`articles.model.bs`](api/articles.model.bs): a query that five others go on from, columns that tables share, `total(…)`, which comes by itself, and `cascade`.
- [`background.flow.bs`](api/background.flow.bs): all that happens by itself.
- [`read.ui.bs`](screens/read.ui.bs): the reading screen.
