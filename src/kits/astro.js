// What the guards need to know about Astro. The rules are in guards/astro/.
export default {
  name: "Astro",
  dependency: "astro",
  unknown(has) {
    if (!has("src/pages")?.isDirectory()) return "it has no src/pages/ folder, and the guards only know that one";
  },
  files: [["scripts/site.mjs", "astro/site.mjs", "builds the site apart, and looks at what would be published"]],
  vitest: ["vitest.config.ts", "astro/vitest.config.ts", "the tests"],
  scripts: {
    "guard:types": "astro check --minimumFailingSeverity error --minimumSeverity error",
    "guard:site": "node scripts/site.mjs",
    "guard:instructions": "preflightrig check --strict --no-animation",
  },
  // astro check does not work with TypeScript 7.
  packages: "@astrojs/check@0.9.12 typescript@6.0.3 preflightrig@0.5.1",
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
  blind: "how a page looks, who may do what, or a key that is written in the code",
};
