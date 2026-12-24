# The trial of the guards

`next/` is a small shop on top of `create-next-app` 16.5.3, in order, without the guards. `cases.json` changes one thing at a time and says what `npm run guard` must answer: 41 ways to break the order and 12 changes that are fine.

`run.mjs` checks every case, for projects with and without `src/`. It needs a copy of `next/` with its packages installed and the guards that `create` leaves. It is not a test of this package yet, and this folder is not published.

Not seen by any guard, among others: who may do what (a server action without a check of the user), data that nobody validates, a whole database row sent to the browser, a key written in the code, a short function copied under another name, and a bad design that keeps every rule.
