/** The newest first. */
export const newestFirst = <T extends { data: { date: Date } }>(entries: T[]): T[] =>
  entries.toSorted((a, b) => b.data.date.valueOf() - a.data.date.valueOf());

export const day = (date: Date): string => date.toISOString().slice(0, 10);
