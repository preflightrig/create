# If you work with Next.js, please try to prove us wrong

`create-preflightrig` leaves working practices for AI agents in a **new** Next.js project. Its rules were written and tried with the help of agents, and nobody who works with Next.js every day has reviewed them yet. That is what we ask you for. It should take about half an hour.

## 1. Try it (10 minutes)

Until it is on npm, run it from a copy of this repository:

```bash
git clone https://github.com/preflightrig/create.git
npx create-next-app@latest try-it --yes
cd try-it
node ../create/bin/create-preflightrig.js
```

It shows the plan and asks before it writes. Then it prints the command that installs the tools. After that, write a page the way you normally do and run `npm run guard`.

## 2. The rules (10 minutes)

For each one: is it right, is it too strict, or would you turn it off on the first day?

1. Only `db.ts`, in `server/` or `lib/`, opens the database.
2. A page does not run queries. It calls a function in `server/` or `lib/` that returns only what the page needs.
3. Files in `server/`, `lib/db.ts` and `lib/env.ts` import `server-only`.
4. Only those files read `process.env`. `NODE_ENV` and `NEXT_PUBLIC_*` are free.
5. `components/`, `hooks/`, `lib/` and `server/` do not import from `app/`.
6. The application does not import from `scripts/` or `prisma/`, except schemas and generated code.
7. No cycles, no unused files, exports or packages, and no copied code of 50 tokens and 5 lines or more.
8. A file has at most 500 lines, and a function a complexity of at most 30.
9. A comment in the code cannot turn a rule off.
10. A comma is not turned into a dot to read a number in a file that never says what a dot already there means (`1.500`).

They live in [`guards/next/`](../guards/next), and the program that runs them in [`guards/shared/`](../guards/shared).

## 3. Three questions (10 minutes)

- What correct code of yours would this stop?
- What mistake do you see most often in Next.js that this does not catch?
- Would you leave it on in a project of your own? If not, what is the reason?

Send the answers in [an issue](https://github.com/preflightrig/create/issues/new). "I would not use it, because..." is the most useful answer of all.
