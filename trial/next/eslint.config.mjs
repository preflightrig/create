import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const FOLDERS = "{app,components,hooks,i18n,lib,server,styles,test,types}";
const EXT = "{js,jsx,mjs,cjs,ts,tsx,mts,cts}";
const CODE = [`src/**/*.${EXT}`, `${FOLDERS}/**/*.${EXT}`, `{proxy,middleware}.${EXT}`];
const ENV = "Only server/ reads process.env. Add a function there that returns what you need. Source: Next.js guide, data-security.";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: CODE,
    // A comment in the code cannot turn a rule off: exceptions are written here, where a person sees them.
    linterOptions: { noInlineConfig: true },
    rules: {
      complexity: ["error", 30],
      "max-lines": ["error", { max: 500, skipBlankLines: true, skipComments: true }],
      "@typescript-eslint/no-unused-vars": "error",
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-expect-error": true }],
    },
  },
  {
    files: CODE,
    ignores: ["{src/,}server/**", "{src/,}instrumentation*.*"],
    rules: {
      "no-restricted-syntax": [
        "error",
        // NODE_ENV, NEXT_RUNTIME and NEXT_PUBLIC_* are not secrets, and Next.js replaces them when it builds.
        { selector: "MemberExpression[property.name!=/^(NODE_ENV|NEXT_RUNTIME|NEXT_PUBLIC_\\w+)$/] > MemberExpression.object[object.name='process'][property.name='env']", message: ENV },
        { selector: ":not(MemberExpression) > MemberExpression[object.name='process'][property.name='env']", message: ENV },
        { selector: "VariableDeclarator[init.name='process']", message: ENV },
        { selector: "MemberExpression[object.name='process'][computed=true]", message: ENV },
        { selector: "MemberExpression[object.name=/^(globalThis|global)$/][property.name='process']", message: ENV },
        { selector: "MemberExpression[property.name=/^NEXT_PUBLIC_\\w*(SECRET|PRIVATE|PASSWORD|DATABASE)/]", message: "NEXT_PUBLIC_ sends this value to every browser. Take the prefix away and read it in server/." },
      ],
      "no-restricted-imports": ["error", { paths: ["process", "node:process"].map((name) => ({ name, message: ENV })) }],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
