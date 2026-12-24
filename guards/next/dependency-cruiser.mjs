// Who may import whom. When one of these stops you, change the import, not this file.
import { existsSync } from "node:fs";

const SRC = existsSync("src/app") ? "^src/" : "^";
const FOLDERS = "app|components|hooks|i18n|lib|server|styles|test|types";
const NEXT_FILES = "(proxy|middleware|instrumentation(-client|-node|-edge)?|mdx-components)\\.[jt]sx?$";
const DRIVERS = "postgres|pg|mysql|mysql2|mssql|mongodb|mongoose|better-sqlite3|kysely|bun:sqlite|@prisma/client|@libsql/client|@neondatabase/serverless|@planetscale/database|@vercel/postgres";
const TESTS = "\\.(test|spec)\\.[jt]sx?$";
const APP = `${SRC}(${FOLDERS})/|${SRC}${NEXT_FILES}`;
const GUIDE = "Source: Next.js guide, data-security.";

const rule = (name, comment, from, to) => ({ name, comment, severity: "error", from, to });

const guards = {
  forbidden: [
    rule(
      "shared-code-does-not-know-pages",
      "Many pages use components/, hooks/, lib/, server/ and types/, so these cannot depend on one page. Move what you need out of app/, or pass it as a prop. An action that several places use goes in server/, with \"use server\" and then import \"server-only\".",
      { path: `${SRC}(components|hooks|lib|server|types)/` },
      { path: `${SRC}app/` },
    ),
    rule(
      "pages-do-not-share-insides",
      "A route does not use the files of another route. Move what both need to components/, lib/ or server/.",
      { path: `${SRC}app/([a-z0-9][^/]*)/` },
      { path: `${SRC}app/[a-z0-9][^/]*/`, pathNot: `${SRC}app/$1/` },
    ),
    rule(
      "lib-is-the-bottom",
      "Everything uses lib/ and types/, so they use nothing above them, except types. Move this file to the folder it serves.",
      { path: `${SRC}(lib|types)/`, pathNot: TESTS },
      { path: `${SRC}(components|hooks|server)/`, dependencyTypesNot: ["type-only"] },
    ),
    rule(
      "server-does-not-draw",
      "server/ returns data. It does not use components/ or hooks/.",
      { path: `${SRC}server/` },
      { path: `${SRC}(components|hooks)/` },
    ),
    rule(
      "one-door-to-the-database",
      `Only server/db.ts opens the database. Add a function to server/ and call it. ${GUIDE}`,
      { path: APP, pathNot: `${SRC}server/db\\.ts$` },
      { path: `node_modules/(${DRIVERS})/|^(${DRIVERS})(/|$)|^(node:)?sqlite$` },
    ),
    rule(
      "queries-live-in-server",
      `The connection and the queries stay in server/. Add a function there that returns only what the page needs. ${GUIDE}`,
      { path: APP, pathNot: `${SRC}server/` },
      { path: `node_modules/drizzle-orm/|^drizzle-orm(/|$)|${SRC}server/db\\.ts$` },
    ),
    rule(
      "the-connection-is-not-passed-on",
      "Do not export the connection again. Export a function that returns only what the page needs.",
      { path: APP },
      { path: `${SRC}server/db\\.ts$`, dependencyTypes: ["export"] },
    ),
    rule(
      "server-only-is-a-real-import",
      'Write import "server-only", without "type": a type disappears in the build and protects nothing.',
      { path: `${SRC}server/` },
      { path: "node_modules/server-only/", dependencyTypes: ["type-only"] },
    ),
    rule(
      "no-cycles",
      "Two files that need each other cannot be changed apart. Move what both use to a third file, or join them. Relations between Drizzle tables go together in one file.",
      { path: APP },
      { circular: true },
    ),
    rule(
      "only-declared-folders",
      `Code lives in ${FOLDERS.replaceAll("|", "/, ")}/. Put this file in one of them: settings from the environment go in server/env.ts, and helpers in lib/. A new folder is a decision for a person, who adds it to FOLDERS here.`,
      { path: APP },
      { path: "\\.[cm]?[jt]sx?$", pathNot: `${APP}|node_modules/` },
    ),
  ],
  required: [
    {
      name: "data-stays-on-the-server",
      comment: `Start the file with import "server-only", so that the build fails if the browser would get it. ${GUIDE}`,
      severity: "error",
      module: { path: `${SRC}server/`, pathNot: `${TESTS}|/(types|errors|index)\\.ts$` },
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
