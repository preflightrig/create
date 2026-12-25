// Who may import whom. When one of these stops you, change the import, not this file.
const SRC = "^(src/)?";
const PAGES = `${SRC}(app|components|hooks)/`;
const DOOR = `${SRC}(server|lib)/db\\.[cm]?[jt]s$`;
const DRIVERS = "postgres|pg|mysql|mysql2|mssql|mongodb|mongoose|better-sqlite3|kysely|bun:sqlite|@prisma/client|@libsql/client|@neondatabase/serverless|@planetscale/database|@vercel/postgres";
// Programs that people run by hand, and the settings of the tools, are not the application.
const NOT_THE_APP = "^node_modules/|^(scripts|drizzle|prisma|migrations)/|^[^/]+\\.config\\.[cm]?[jt]s$";
const TESTS = "\\.(test|spec)\\.[jt]sx?$";
const GUIDE = "Source: Next.js guide, data-security.";

const rule = (name, comment, from, to) => ({ name, comment, severity: "error", from, to });

const guards = {
  forbidden: [
    rule(
      "shared-code-does-not-know-pages",
      "Many pages use this code, so it cannot depend on one of them. Move what you need out of app/, or pass it as a prop. An action that several places use goes in server/, with \"use server\" and then import \"server-only\".",
      { path: `${SRC}(components|hooks|lib|server|types)/` },
      { path: `${SRC}app/` },
    ),
    rule(
      "one-door-to-the-database",
      `Only db.ts, in server/ or lib/, opens the database. Import what it exports, or add a function next to it. ${GUIDE}`,
      { pathNot: `${NOT_THE_APP}|${DOOR}` },
      { path: `node_modules/(${DRIVERS})/|^(${DRIVERS})(/|$)|^(node:)?sqlite$` },
    ),
    rule(
      "queries-do-not-live-in-pages",
      `A page asks a function in server/ or lib/ for the data. The function returns only what the page needs. ${GUIDE}`,
      { path: PAGES },
      { path: `node_modules/drizzle-orm/|^drizzle-orm(/|$)|${DOOR}` },
    ),
    rule(
      "the-connection-is-not-passed-on",
      "Do not export the connection again. Export a function that returns only what the page needs.",
      { pathNot: NOT_THE_APP },
      { path: DOOR, dependencyTypes: ["export"] },
    ),
    rule(
      "server-only-is-a-real-import",
      'Write import "server-only", without "type": a type disappears in the build and protects nothing.',
      { pathNot: NOT_THE_APP },
      { path: "node_modules/server-only/", dependencyTypes: ["type-only"] },
    ),
    rule(
      "no-cycles",
      "Two files that need each other cannot be changed apart. Move what both use to a third file, or join them. Relations between Drizzle tables go together in one file.",
      { pathNot: NOT_THE_APP },
      { circular: true },
    ),
  ],
  required: [
    {
      name: "data-stays-on-the-server",
      comment: `Start the file with import "server-only", so that the build fails if the browser would get it. ${GUIDE}`,
      severity: "error",
      module: { path: `${SRC}server/|${DOOR}`, pathNot: `${TESTS}|/(types|errors|index)\\.ts$` },
      to: { path: "node_modules/server-only/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "^(\\.next|out|build|coverage)/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default", "types"] },
  },
};

export default guards;
