// What the guards need to know about Next.js. The rules are in guards/next/.
export default {
  name: "Next.js",
  dependency: "next",
  unknown(has) {
    if (!["app", "src/app"].some((dir) => has(dir)?.isDirectory())) return "it has no app/ folder, and the guards only know that one";
    if (!has("eslint.config.mjs")) return "it has no eslint.config.mjs, and the guards are built on ESLint";
  },
  files: [
    [".dependency-cruiser.mjs", "next/dependency-cruiser.mjs", "who may import whom"],
    ["eslint.guard.mjs", "next/eslint.guard.mjs", "your ESLint rules, and the ones that keep the order"],
    ["knip.json", "next/knip.json", "code that nobody uses"],
    [".jscpd.json", "next/jscpd.json", "code that is copied"],
  ],
  vitest: ["vitest.config.mts", "next/vitest.config.mts", "the tests"],
  scripts: {
    "guard:types": "next typegen && tsc --noEmit",
    "guard:imports": "depcruise . --config .dependency-cruiser.mjs --output-type err-long",
    "guard:code": "eslint --config eslint.guard.mjs",
    "guard:unused": "knip --config knip.json --no-config-hints",
    "guard:copies": "jscpd . --config .jscpd.json",
    "guard:instructions": "preflightrig check --strict --no-animation",
  },
  packages: "dependency-cruiser@18.9.1 knip@6.58.0 jscpd@5.4.4 preflightrig@0.5.1 server-only@0.0.1",
  // create-next-app asks for the types of Node 20, and Vitest does not install next to them.
  testPackages: "@types/node@22.20.8 vitest@5.1.2 @vitejs/plugin-react@6.4.0 jsdom@31.3.0 @testing-library/react@16.3.3 @testing-library/dom@10.4.2",
  lines: (build) => ({
    tests: `- Tests are files that end in \`.test.ts\` or \`.test.tsx\`. The build is apart: \`${build}\`.`,
    rules: "- The guards do not see who may do what. Check the user in every server action.",
  }),
  blind: "who may do what, data that nobody validates, or a key in the code",
};
