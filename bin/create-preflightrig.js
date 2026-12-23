#!/usr/bin/env node
import process from "node:process";
import { createInterface } from "node:readline/promises";
import { run } from "../src/cli.js";

const interactive = process.stdin.isTTY && process.stdout.isTTY;

async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
}

process.exitCode = await run(process.argv.slice(2), {
  cwd: process.cwd(),
  out: (s) => process.stdout.write(s),
  ask: interactive ? ask : null,
});
