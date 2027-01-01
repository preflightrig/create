/* eslint-disable -- the rules of this project are for its own code */
// What counts as used, for "npm run guard:unused". knip reads the imports of the code. Here are two uses that it does not see.
import { existsSync, readdirSync, readFileSync } from "node:fs";

const packages = JSON.parse(readFileSync("package.json", "utf8"));
const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const code = readdirSync("src", { recursive: true })
  .filter((file) => /\.(astro|css|scss|html|mdx?|[jt]sx?|mjs|json|ya?ml|svelte|vue)$/.test(file))
  .map((file) => read(`src/${file}`))
  .concat(["js", "mjs", "ts", "mts"].map((end) => read(`astro.config.${end}`)))
  .join("\n");

const isUsed = (name) => {
  // A style sheet imports it: @import "@fontsource/inter/400.css".
  if (new RegExp(`@(import|plugin|config|reference)\\s+(url\\()?["']?${name}["'/)]`).test(code)) return true;
  // An icon is asked for by its name: "mdi:home", or "mdi" in the settings.
  const icons = name.match(/^@iconify-json\/(.+)$/)?.[1];
  return icons !== undefined && new RegExp(`\\b${icons}["'\`:/]`).test(code);
};

export default {
  entry: ["{scripts,e2e}/**/*.{js,mjs,ts,mts}"],
  include: ["files", "dependencies", "unlisted", "unresolved", "exports", "duplicates", "cycles"],
  ignore: [".claude/**"],
  ignoreDependencies: Object.keys({ ...packages.dependencies, ...packages.devDependencies }).filter(isUsed),
  rules: { cycles: "error" },
};
