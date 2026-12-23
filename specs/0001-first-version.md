---
status: done
owner: "@gala1234"
date: 2026-12-23
approved: "@gala1234 2026-12-23"
---

# `npm create preflightrig`: a first AGENTS.md that is true

@gala1234 asked to reserve `create-preflightrig` with a small but useful version.

## Why

- The `preflightrig` roadmap is public and names this package, so anyone could take the name and publish their own code under it.
- An agent in a repository without instructions has to guess how to test a change. Generators often fill the file with text nobody checked. Claude Code's own guidance is to keep it short and leave out what an agent can find by reading the code.

## Success criteria

- [x] In a repository with no agent instructions, it offers an `AGENTS.md` that lists only commands it found: test, lint, type check and build, from `package.json` scripts, `Cargo.toml`, `go.mod` or a `Makefile`. Proof: `test/create.test.js`
- [x] The package manager is the one the repository uses. Proof: `test/create.test.js`
- [x] If a spec folder exists it is named; if none does, it offers `specs/TEMPLATE.md`. Proof: `test/create.test.js`
- [x] It shows the full content of each file and asks before writing it. The default answer is no. Proof: `test/create.test.js`
- [x] `--yes` writes without asking. Without a terminal and without `--yes`, it shows the plan and writes nothing. Proof: `test/create.test.js`
- [x] It never overwrites a file, never writes outside the folder (not even through a symlink), and does nothing if the repository already has instructions for any agent. Proof: `test/create.test.js`
- [x] No text from the repository ends up in what it writes, apart from its own fixed names for scripts and folders. Proof: `test/create.test.js`
- [x] No dependencies, no network and no subprocesses. Proof: `test/create.test.js`
- [x] `preflightrig check` finds no broken path or command in what it writes. Tried by hand on 2026-12-23: copies of six public repositories, and 0.1.0 installed from npm. No automated test yet.

## Out of scope

- A CI workflow. It waits for `preflightrig` 0.3.0, whose results change.
- Describing the project. Only its people know that, so it says what to add instead of leaving blanks.
- The route: states, worktrees and gates. It is being tried in `preflightrig/cli` first.

## Decisions

- **Small but useful, not a placeholder** — @gala1234, 2026-12-23.

Proposed by the agent that drafted this spec:

- **Its own repository.** `preflightrig` promises never to write. Keeping the writer apart keeps that promise easy to check.
- **No is the default.** A tool that writes files has to be told to.
