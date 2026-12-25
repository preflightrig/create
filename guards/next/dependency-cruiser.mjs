// Who may import whom. When one of these stops you, change the import, not this file.
const SRC = "^(src/)?";
const PAGES = `${SRC}(app|components|hooks)/`;
const DOOR = `${SRC}(server|lib)/db\\.[cm]?[jt]s$`;
const DRIVERS = "postgres|pg|mysql|mysql2|mssql|mongodb|mongoose|better-sqlite3|kysely|bun:sqlite|@prisma/client|@libsql/client|@neondatabase/serverless|@planetscale/database|@vercel/postgres|@prisma/orm-[^/]+";
// The part of Drizzle that opens a connection. The rest of it only describes tables.
const OPENS = "drizzle-orm/(postgres-js|node-postgres|neon-http|neon-serverless|vercel-postgres|better-sqlite3|libsql|mysql2|planetscale-serverless|pglite|bun-sql|bun-sqlite|sql-js|d1|aws-data-api|tidb-serverless|singlestore)";
// Prisma writes its client here. Nobody edits it.
const GENERATED = "(^|/)generated/";
const PRISMA = "(^|/)generated/prisma/(client|index)\\.";
// Programs that people run by hand, and the settings of the tools, are not the application.
const NOT_THE_APP = "^node_modules/|^(scripts|drizzle|prisma|migrations|e2e)/|^[^/]+\\.config\\.[cm]?[jt]s$";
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
    // One rule for each kind: dependency-cruiser does not take expressions that are too long.
    ...[
      ["", `node_modules/(${DRIVERS})/|^(${DRIVERS})(/|$)|^(node:)?sqlite$`],
      ["-drizzle", `(^|/)${OPENS}(/|$)`],
      ["-prisma", PRISMA],
    ].map(([kind, path]) =>
      rule(
        `one-door-to-the-database${kind}`,
        `Only db.ts, in server/ or lib/, opens the database. Import what it exports, or add a function next to it. ${GUIDE}`,
        { pathNot: `${NOT_THE_APP}|${DOOR}|${GENERATED}` },
        { path, dependencyTypesNot: ["type-only"] },
      ),
    ),
    rule(
      "the-app-does-not-use-scripts",
      "What people run by hand is not part of the application. Move what you need to server/ or lib/, and import it from both.",
      { pathNot: `${NOT_THE_APP}|${TESTS}` },
      { path: "^(scripts|drizzle|prisma|migrations)/", pathNot: `${GENERATED}|schema` },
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
      { pathNot: `${NOT_THE_APP}|${GENERATED}` },
      { circular: true },
    ),
  ],
  required: [
    {
      name: "data-stays-on-the-server",
      comment: `Start the file with import "server-only", so that the build fails if the browser would get it. ${GUIDE}`,
      severity: "error",
      // The tools of Drizzle read schema.ts outside Next.js, where that import fails.
      module: { path: `${SRC}server/|${DOOR}|${SRC}lib/env\\.[cm]?[jt]s$`, pathNot: `${TESTS}|${GENERATED}|/(types|errors|schema)\\.ts$|/schema/` },
      to: { path: "node_modules/server-only/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "^(\\.next|\\.claude|out|build|coverage)/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default", "types"] },
  },
};

export default guards;
