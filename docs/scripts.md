# Scripts, `.bs`

A `.bs` file with no kind in its name is ordinary Blood with its statements left loose. It is compiled the first time it runs
and started from a cache after that.

```
#!/usr/bin/env bs
// Greets whoever is named, or everyone.
struct Tally { greeted: u64 }

fn greet(name: str) { say("Hello, $name!") }

fn all(names: [str]) -> Tally {
    for name in names { greet(name) }
    Tally { greeted: names.len() }
}

let done = if args.is_empty() { all(["everyone"]) } else { all(args) }
say("${done.greeted} greeted on ${sh"uname -s".text()?}")
```

All of Blood is there, typed and checked as it always is, without `main`, `provide`, or a `needs` on each function. A
mistake is placed at its line in the script. Added to it:

| | |
|---|---|
| `args` | the script's arguments |
| `say(x)`, `input()?`, `read(path)?`, `write(path, text)?`, `env(name)` | output, what is piped in, files, the environment |
| `sh"git push $branch".run()?` | runs a command; the script stops unless it ends with 0 |
| `.text()?`, `.code()?` | what the command wrote, or how it ended |
| `stop("why")?`, `return 3` | ends the script, saying why, or with a status |
| `import "stock.blood"`, `import "listing.page.bs"` | Blood from another file, or a page |

No shell reads `sh"…"`: `$branch` is one argument whatever is in it. A pipe names its shell, `sh"sh -c 'ls | wc -l'"`.

A new script is ready in about 1.4 s once Blood has compiled one on the machine (the very first takes several seconds),
and starts in about 10 ms after that. Built scripts are kept in `~/.cache/bloodscript`, which can be deleted at any time.

[`examples/outline.bs`](../examples/outline.bs) makes a small DSL inside a script, from functions whose last argument is a
block. [`examples/stock.bs`](../examples/stock.bs) draws a page from a JSON file.
