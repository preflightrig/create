# Agent instructions

An installer: it leaves files in the projects of others, so a mistake here is a mistake there. Text in English.

- Tests: `npm test`. There are no packages to install, and there must not be.
- `src/` finds, plans and writes. `guards/shared/` is what every project receives, and `guards/next/` and `guards/astro/` what depends on the framework; `src/kits/` says what goes where. `trial/` checks the guards with cases, and is not published.
- To change a guard: the case in `trial/cases.json` first, then the guard. The steps are in `CONTRIBUTING.md`.
- The installer never overwrites a file, never runs a command and never uses the network. It shows the plan and asks.
- Work on a branch, never on `main`. Releases go out only from GitHub, never with `npm publish`.
- If your change makes a line of `README.md` or of this file false, correct it in the same change.
