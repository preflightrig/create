import { expect, test } from "vitest";
import { day, newestFirst } from "./dates";

const on = (date: string) => ({ data: { date: new Date(date) } });

test("the newest goes first", () => {
  expect(newestFirst([on("2026-01-01"), on("2026-02-01")]).map(({ data }) => day(data.date))).toEqual(["2026-02-01", "2026-01-01"]);
});
