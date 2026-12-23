# create-preflightrig

Gives a repository its first `AGENTS.md`: short, and with commands that really exist.

```bash
npm create preflightrig
```

Run it in the root of a repository that has no instructions for AI coding agents yet. It offers two files, shows you each one and asks before writing it:

- **`AGENTS.md`** with the test, lint, type check and build commands it finds in `package.json`, `Cargo.toml`, `go.mod` or a `Makefile`, where your specs live, and three working rules.
- **`specs/TEMPLATE.md`**, a short template for agreeing on a change before writing it. Skipped if you already have a folder for specs or decisions.

It leaves out what an agent can find by reading your code, and tells you what only your team can add.

## What it will not do

- Overwrite a file, or write anything if there are already instructions for an agent.
- Write without asking, unless you add `--yes`: `npm create preflightrig -- --yes`
- Copy text from your repository into the files it writes, other than the fixed names of commands and folders.
- Use the network, run other programs, or install dependencies. It has none.

Without a terminal, for example when an agent runs it, it shows the plan and writes nothing unless `--yes` is there.

## Then

[`npx preflightrig check`](https://github.com/preflightrig/cli) tells you whether what `AGENTS.md` says is true.

Needs Node 20 or later. MIT licence. Made by [Gala Calero](https://galacalero.com).
