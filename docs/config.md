# Config, `.config.bs`

What differs between your desk and where the app runs: an address, a port, a key. This is
[`examples/store/store.config.bs`](../examples/store/store.config.bs):

```
config {
  port: int = 8080
  database: text = "app.db"

  payments_url: url = "http://localhost:9000/v1"
  payments_key: secret

  // Who runs it, made the first time it does. How is in "Start here".
  lead: text?
  password: secret?
}

for production { payments_url = "https://payments.example/v1" }
```

A file that imports it has all of it as one value, `config`, with a type for each: `at config.payments_url`, `if config.env == "production"`,
`to files config.letters`. In Blood it is `store.config.config()`, over a service that `main` provides:

```
let config = store.config.load()?
provide { store.config.With(config.clone()), sql.sqlite.Open(config.database, …) } { api.route.run(config.port.to_u16(), cores)? }
```

## What holds

- **Each is also a variable** of its own name, `PAYMENTS_KEY`, which goes before what the file has. `APP_ENV=production` says where the app runs, and it is `dev`
  when nobody says. There, and only there, a file `.env` with `NAME=value` on its lines is read as well.
- **An app that lacks anything does not start**, and says all of it at once: what is not set, and what cannot be read as what it is.
  ```
  this cannot start as `production`:
    PORT is `x`, and `port` is an int
    PAYMENTS_KEY is not set: `payments_key` is a secret, and has no value in store.config.bs
  ```
- **A `secret` is never in the file**: `bs check` refuses one that has a value there. Nor does it leave the app, in an answer, a page, a message or a log.
- **What a `secret` can be used for** is to be let in somewhere: the `key` of a [`source`](resource.md), or what `main.blood` gives to a service. No route or flow can read one or hold it to
  anything. An address with a password in it, as a database's often has, is a `secret` too. The first person's password is made in `main.blood`, [as here](start.md#the-first-person).
- **What is on your desk stays there.** A `url` that is `http://localhost` when nobody says otherwise is refused anywhere but in `dev`, unless the file says it for that place.
- **The types** are `text`, `url`, `int`, `number`, `bool`, `date`, `secret`, one of a few texts, `"quiet" | "loud"`, and a list of texts or whole numbers, `[text]` `[int]`, told with commas. One that may be missing
  is `url?`.
- **Some names are taken**: `home`, `path`, `user`, `shell`, `lang`, `editor` and a few like them are variables that most machines have already, so a setting is not called that.
- **`bs config store.config.bs .`** writes `.env.example`, with a line for each.
- **A test** says what it needs: `provide { store.config.With(store.config.of([("PAYMENTS_KEY", "k")])?) }`.

## When something is wrong

`bs check` says what is wrong, where, and often what you meant.

```
// wrong.config.bs
config {
  port: int = "8080"
  key: secret = "hunter2"
  home: text = "/srv"
}
```

```
3:16: expected int here, and this is text
4:18: a secret is not written in a file, which others read: leave `key: secret`, and set KEY where the app runs
```

## Every word

This is what `bs language config` prints, and what the language is read by: `[…]` may be left out, `|` is one or the other, and `{…}` is a block.

```
language config
start top

// What another file beside this one has: its types, and its functions.
top import = path:expr

// A shape of data. `from` names a struct Blood already has, and the shape says what of it is read. Or a name for a few
// texts, `type Role = "owner" | "vet"`. `...Card` in one is all that the type `Card` has.
top type = name:name [from path:expr] [fields:{field}] ["=" few:type]
field _ = ":" of:type
field "..." = of:name

// A function written in Blood, by its full name. One that reaches outside says by which of the app's own services:
// `needs "post.Mailer"`, which whoever runs the app provides, and a test provides another way. One that `fails` is
// called where that is seen to, by a flow or a route: it has their database, and fails with `bs.route.Failed`.
top use = name:name params:params ["->" result:type] from path:expr [needs service:expr] [fails:flag]

// A function of one expression.
top fn = name:name params:params "->" result:type "=" value:expr

// What the app is told from outside. Each has a type, `text`, `url`, `int`, `number`, `bool`, `date`, `secret`, one of a few texts or a
// list of texts, and what it is when nobody says: `port: int = 8080`. One with no value has to be set where the app
// runs, `bank_key` in `BANK_KEY`, and any may be. One that may be missing says so: `proxy: url?`.
top config = body:{setting}
setting _ = ":" of:type ["=" start:expr]

// What is another where the app runs as this, which `APP_ENV=production` says: `for production { workers = 16 }`.
top for = env:name body:{change}
change _ = "=" value:expr

// What is written here for words that other ways to say this have.
instead env, environment, profile, stage, when: "what is another in one place stands in `for production \{ … }`"
instead settings, default, defaults, vars: "what the app is told from outside stands in `config \{ port: int = 8080 }`"
instead secret, secrets: "a secret is a setting with that type, `bank_key: secret`, in the `config`"
```
