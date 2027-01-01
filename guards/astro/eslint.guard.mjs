/* eslint-disable -- the rules of this project are for its own code */
// The rules of the project, if it has them, and on top of them the ones that keep its order. "npm run guard" uses this file.
import { existsSync } from "node:fs";
import path from "node:path";
import astro from "eslint-plugin-astro";
import ts from "typescript-eslint";

const own = ["eslint.config.mjs", "eslint.config.js"].find((file) => existsSync(new URL(file, import.meta.url)));
const project = own ? [(await import(`./${own}`)).default].flat() : [];

// The plugin reads the scripts of a page as code, and leaves out JSON. These rules for the browser are JSON too.
const scripts = astro.processors["client-side-ts"];
const processor = { ...scripts, preprocess: (text, file) => [text, ...scripts.preprocess(text.replace(/(type=["'])speculationrules(?=["'])/g, "$1application/json"), file).slice(1)] };

const PAGES = path.join(import.meta.dirname, "src", "pages") + path.sep;
const noPages = {
  meta: { type: "problem", schema: [], messages: { pages: "Shared code does not know pages: many of them use it, so it cannot depend on one. Move what you need out of src/pages/, or pass it as a prop." } },
  create(context) {
    const look = ({ source, importKind, exportKind }) => {
      if (typeof source?.value !== "string" || importKind === "type" || exportKind === "type") return;
      const from = source.value;
      const to = from.startsWith(".") ? path.resolve(path.dirname(context.physicalFilename), from) : path.join(import.meta.dirname, from.replace(/^(@|~|\/src)\//, "src/").replace(/^[@~#]pages\//, "src/pages/"));
      if (to.startsWith(PAGES)) context.report({ node: source, messageId: "pages" });
    };
    return { ImportDeclaration: look, ExportNamedDeclaration: look, ExportAllDeclaration: look, ImportExpression: look };
  },
};

const guards = [
  // What a build makes, copies of the project where agents work, and the programs of the guards.
  { ignores: ["**/dist/**", ".astro/**", ".claude/**", "public/**", "{eslint,knip}.guard.mjs", "scripts/{guard,site}.mjs"] },
  ...project,
  ...astro.configs.base,
  { files: ["**/*.astro"], processor },
  // A comment in the code cannot turn a rule off: exceptions are written here, where a person sees them.
  { linterOptions: { noInlineConfig: true } },
  { files: ["**/*.{ts,tsx,mts}"], languageOptions: { parser: ts.parser } },
  {
    files: ["**/*.{astro,js,jsx,mjs,ts,tsx,mts}"],
    // Programs that people run by hand, and the settings of the tools, are not the site.
    ignores: ["*.config.*", "*.guard.mjs", "{scripts,e2e}/**"],
    plugins: { "@typescript-eslint": ts.plugin },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-expect-error": "allow-with-description" }],
      "no-restricted-syntax": ["error", { selector: "MemberExpression[property.name=/^PUBLIC_\\w*(SECRET|PRIVATE|PASSWORD|DATABASE|SERVICE_ROLE|ADMIN)/]", message: "PUBLIC_ sends this value to every browser. Take the prefix away, and read it only to ask for data. Source: Astro guide, environment variables." }],
    },
  },
  {
    files: ["**/*.astro"],
    // With eslint-plugin-jsx-a11y-x installed, the plugin for Astro has the rules for accessibility too.
    rules: { "astro/jsx-a11y/alt-text": "error" },
  },
  // A test may ask a page for its answer.
  { files: ["src/**"], ignores: ["src/pages/**", "**/*.{test,spec}.*"], plugins: { guard: { rules: { "no-pages": noPages } } }, rules: { "guard/no-pages": "error" } },
];

export default guards;
