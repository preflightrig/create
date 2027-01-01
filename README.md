# create-preflightrig

Starts a project for AI coding agents with the good practices already in place, applied by programs where that is possible.

```bash
npm create preflightrig
```

## In a new Next.js or Astro project

Run it right after `create-next-app` or `npm create astro@latest`. It shows one plan and asks one question. The practices come from [Best practices for Claude Code](https://code.claude.com/docs/en/best-practices) and the guide of each framework.

| Practice | What it leaves | Who applies it |
|---|---|---|
| Tests from the first day | Vitest, `npm test` | `npm run guard` |
| One check that says pass or fail | `npm run guard`: types, tests, ESLint, imports, unused code (knip), copied code (jscpd), and whether `AGENTS.md` is true ([preflightrig](https://github.com/preflightrig/cli)) | you, the agent and GitHub |
| The agent does not finish without checking | A `Stop` hook. If the session changed nothing, it stays quiet | Claude Code |
| The same check before a merge | A workflow, with the build | GitHub, if you protect the branch |
| Secrets are not read | Deny rules for `.env*` | Claude Code |
| A push asks first | An ask rule | Claude Code |
| Someone else reviews | A `reviewer` agent that can only read | a model, so it is not certain |
| Agree before building | `specs/TEMPLATE.md` | you and the agent |
| Separate copies for each task | `.worktreeinclude` | Claude Code |
| Short instructions | A section in `AGENTS.md`, and a `CLAUDE.md` of one line that imports it | any agent |

### What it looks at in Next.js

The rules for the code are few: only `db.ts`, in `server/` or `lib/`, opens the database; pages ask a function for the data; files in `server/`, `lib/db.ts` and `lib/env.ts` must say that they are only for the server, so the build stops them in the browser; shared code does not depend on a page; no cycles; a number typed with a comma is not read without saying what a dot means, because `1.500` can be 1500. With or without `src/`.

It knows the `app/` folder and ESLint, and needs Node 22.22.2 or later for the tests.

### What it looks at in Astro

- **Types**, and content that does not keep its schema. Astro builds the site even if the types are wrong.
- **Two files that make the same page.** Astro only warns, and one of them is lost.
- **Links and images inside the site** that are not there. Links to other websites are not looked at.
- **Secrets in the pages.** It builds the site in a copy, with an invented value in place of each private variable, and looks for those values in what would be published. The build loads your `.env`, as any build of Astro does, but the check never prints it: it only looks for the invented values.
- **The code:** nobody uses it, it is copied, a cycle, `any`, an image without `alt`, a name with `PUBLIC_` that sounds like a secret, or shared code that depends on a page.

When it cannot look at something, it says "not checked". That is the case of links in a site with pages made on request, and of a site that needs the real key to be built. It does not see a secret that was changed before it was published, and it takes as broken an address that only a program of your server answers. It knows the `src/pages/` folder.

### In both

**One step is only yours:** protect the main branch on GitHub. Without it, all of this can be skipped.

**Green does not mean safe or well designed.** It may also stop a few things that are right. It does not see who may do what, data that nobody validates (of the numbers, it sees only that one mistake), a key written in the code, or a bad design that keeps every rule. The rules of Claude Code have limits too: a script can still open `.env`, a hook runs only after you trust the folder, and the agent may finish with a failure that it was told about and says is not its own.

**The rules are young.** They come from the guides of Next.js and Astro, from public projects and from [our own failures](https://github.com/preflightrig/cli/blob/main/docs/failures.md). Nobody who works with Next.js or Astro every day has reviewed them yet: if one bothers you, [tell us](https://github.com/preflightrig/create/issues/new/choose).

With npm and pnpm it also writes the workflow for GitHub. With yarn and bun it has not been tried, and the workflow is yours to write. It is made for new projects: one with history will have many things to correct. Each tool keeps its own standard configuration, so you can stay with the tools and leave us.

## In any other repository

If it has no instructions for agents, it offers a short `AGENTS.md` with the test, lint, type check and build commands that really exist, and `specs/TEMPLATE.md`, a template for agreeing on a change before writing it.

## When a decision changes

In both cases `AGENTS.md` says that the old decision leaves the file, and where it goes. It is advice: nothing stops an agent that forgets it.

If your instructions already have months of decisions that replace others, two lines are not enough: [tidy them once](docs/tidy.md). It works for any project, with code or without it.

## What it will not do

- Overwrite a file. In Next.js and Astro it adds scripts to `package.json` and a section to `AGENTS.md`, and says so first.
- Write without asking, unless you add `--yes`: `npm create preflightrig -- --yes`
- Use the network, run other programs, or install anything. It prints the command that installs the tools. It has no dependencies of its own.

Without a terminal, for example when an agent runs it, it shows the plan and writes nothing unless `--yes` is there.

## Then

[`npx preflightrig check`](https://github.com/preflightrig/cli) tells you whether what `AGENTS.md` says is true.

Needs Node 20 or later. MIT licence. Made by [Gala Calero](https://galacalero.com).

## Contributing

It is open source (MIT), and agents are welcome. The best contribution is small: a case that the guards get wrong. See [CONTRIBUTING.md](CONTRIBUTING.md).
