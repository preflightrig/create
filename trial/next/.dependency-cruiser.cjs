// Who may import whom. When one of these stops you, change the import, not this file.
const SRC = "^src/";
const FOLDERS = "app|components|hooks|lib|server|types";
const NEXT_FILES = "(proxy|middleware|instrumentation(-client)?|mdx-components)\\.tsx?$";
const DRIVERS = "postgres|pg|mysql2|mongodb|mongoose|@prisma/client|better-sqlite3|kysely|@libsql/client|@neondatabase/serverless";
module.exports = {
  forbidden: [
    {
      name: "shared-code-does-not-know-pages",
      comment: "components/, hooks/, lib/, server/ and types/ are used by many pages, so they cannot depend on one. Move what you need out of app/, or pass it as a prop.",
      severity: "error",
      from: { path: `${SRC}(components|hooks|lib|server|types)/` },
      to: { path: `${SRC}app/` },
    },
    {
      name: "one-door-to-the-database",
      comment: "Only src/server/db.ts opens the database. Add a function to src/server/ and call it. Source: Next.js guide, data-security.",
      severity: "error",
      from: { path: SRC, pathNot: `${SRC}server/db\\.ts$` },
      to: { path: `node_modules/(${DRIVERS})/|^(${DRIVERS})(/|$)|^(node:)?sqlite$` },
    },
    {
      // Its operators (eq, and, sql) are needed in every query, so the door is the folder and not the file.
      name: "queries-live-in-server",
      comment: "Queries are written in src/server/. Add a function there and call it. Source: Next.js guide, data-security.",
      severity: "error",
      from: { path: SRC, pathNot: `${SRC}server/` },
      to: { path: "node_modules/drizzle-orm/|^drizzle-orm(/|$)" },
    },
    {
      name: "only-server-reads-the-database",
      comment: "The connection is private to src/server/. Add a function there that returns only what the page needs. Source: Next.js guide, data-security.",
      severity: "error",
      from: { path: SRC, pathNot: `${SRC}server/` },
      to: { path: `${SRC}server/db\\.ts$` },
    },
    {
      name: "no-cycles",
      comment: "Two files that need each other cannot be changed apart. Move what both use to a third one.",
      severity: "error",
      from: { path: SRC },
      to: { circular: true },
    },
    {
      name: "only-declared-folders",
      comment: "src/ has app/, components/, server/, hooks/, lib/ and types/. Put the file in one of them. A new folder is a decision for a person: it is added here.",
      severity: "error",
      from: { path: `${SRC}(?!(${FOLDERS})/|${NEXT_FILES})` },
      to: {},
    },
    {
      name: "only-declared-folders-are-used",
      comment: "This file is in a folder of src/ that nobody declared. Move it to app/, components/, server/, hooks/, lib/ or types/. A new folder is a decision for a person: it is added here.",
      severity: "error",
      from: { path: SRC },
      to: { path: `${SRC}(?!(${FOLDERS})/|${NEXT_FILES})` },
    },
  ],
  required: [
    {
      name: "data-stays-on-the-server",
      comment: 'Start the file with import "server-only", so that the build fails if the browser would get it. Source: Next.js guide, data-security.',
      severity: "error",
      module: { path: `${SRC}server/` },
      to: { path: "server-only" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default", "types"] },
  },
};
