# Taking part

BloodScript is new and changes often, so a word about something that went wrong or read oddly is worth as much as code.

**A mistake, or a message that did not help.** Open an issue with the `.bs` file, or the few lines of it that are enough, what you ran, what it
said, and what you thought it would do. A program that compiles and does the wrong thing is the most useful kind.

**Something about security.** Please do not open an issue. Use "Report a vulnerability" under this repository's Security tab, which only its
maintainers see.

**A change.** For more than a small one, open an issue first, so that nobody writes what is about to be written over. Then:

```sh
npm ci
npm test                # builds `bs`, then every suite; those that want a service or another checkout are skipped
npm run format && npm run lint
```

- A change to a language comes with a test that fails without it, and with its line in the [README](README.md) and the [cheat sheet](CHEATSHEET.md).
- Words are the ones people know from elsewhere. There is one way to say a thing, and no old spelling is kept beside a new one.
- The engine names no language, and no language knows of another but Bloodwork, which puts them together. [DESIGN.md](DESIGN.md) says why.

What you send in is under the [MIT licence](LICENSE), as the rest is.
