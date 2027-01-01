// What the guards need to know about Astro. The rules are in guards/astro/.
export default {
  name: "Astro",
  dependency: "astro",
  unknown(has) {
    if (!has("src/pages")?.isDirectory()) return "it has no src/pages/ folder, and the guards only know that one";
  },
  files: [
    ["eslint.guard.mjs", "astro/eslint.guard.mjs", "your ESLint rules, if you have them, and the ones that keep the order"],
    ["knip.guard.mjs", "astro/knip.guard.mjs", "code that nobody uses"],
    [".jscpd.json", "astro/jscpd.json", "code that is copied"],
    ["scripts/site.mjs", "astro/site.mjs", "builds the site apart, and looks at what would be published"],
  ],
  // With one of these, two lists would say what is used.
  rivals: ["knip.json", "knip.jsonc", ".knip.json", "knip.js", "knip.ts", "knip.config.js", "knip.config.ts"],
  vitest: ["vitest.config.ts", "astro/vitest.config.ts", "the tests"],
  scripts: {
    "guard:types": "astro check --minimumFailingSeverity error --minimumSeverity error",
    "guard:site": "node scripts/site.mjs",
    "guard:code": "eslint --config eslint.guard.mjs",
    "guard:unused": "knip --config knip.guard.mjs --no-config-hints",
    "guard:copies": "jscpd . --config .jscpd.json",
    "guard:instructions": "preflightrig check --strict --no-animation",
  },
  // astro check does not work with TypeScript 7.
  packages: "@astrojs/check@0.9.12 typescript@6.0.3 eslint@10.17.0 eslint-plugin-astro@3.2.3 eslint-plugin-jsx-a11y-x@0.2.1 typescript-eslint@8.79.0 knip@6.58.0 jscpd@5.4.4 preflightrig@0.5.1",
  testPackages: "vitest@5.1.2",
  adapt: {
    "shared/guard.yml": [
      ["'*next.config*'", "'*astro.config*' scripts/site.mjs"],
      ["'*.ts' '*.tsx'", "'*.ts' '*.tsx' '*.astro'"],
    ],
    "shared/reviewer.md": [["trusts data that nobody validated.", "trusts data that nobody validated. HTML that `set:html` writes and that did not come from this project."]],
  },
  lines: () => ({
    tests: "- Tests are files that end in `.test.ts`. They go next to the code, but never in `src/pages/`: Astro makes a page of each file there.",
    rules: "- The guards build the site, and do not see how it looks. Open the page that you changed before you say that it is done.",
  }),
  docs: "If you want your agent to ask the documentation of Astro, its makers have a server for that:\n  https://mcp.docs.astro.build/mcp\nIt is on the network, so adding it is your choice.",
  blind: "how a page looks, who may do what, or a key that is written in the code",
};
