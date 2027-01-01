# The trial of the guards

`next/` is a small shop on top of `create-next-app` 16.5.3, in order, without the guards. `cases.json` changes one thing at a time and says what `npm run guard` must answer: 48 ways to break a rule and 28 changes that are fine.

```bash
node trial/prepare.mjs /tmp/shop src     # the shop, with the guards of this copy
node trial/run.mjs /tmp/shop src         # every case
node trial/run.mjs /tmp/shop src cycle   # only the cases with that name
```

`root` instead of `src` tries projects without that folder. `astro` tries the guards for Astro, which are not complete yet, on the small site in `astro/` with `cases-astro.json`. GitHub runs the three for each pull request. `prepare.mjs` installs packages, so it needs the network. This folder is not published.

Not seen by any guard, among others: who may do what (a server action without a check of the user), data that nobody validates, a whole database row sent to the browser, a key written in the code, a short function copied under another name, and a bad design that keeps every rule.
