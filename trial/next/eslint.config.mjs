import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const ENV = "Only src/server/ reads process.env. Add a function there that returns what you need. Source: Next.js guide, data-security.";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    // A comment in the code cannot turn a rule off: exceptions are written here, where a person sees them.
    linterOptions: { noInlineConfig: true },
    rules: { complexity: ["error", 20], "max-depth": ["error", 4], "@typescript-eslint/ban-ts-comment": ["error", { "ts-expect-error": true }] },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/server/**", "src/instrumentation*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        // NODE_ENV and NEXT_PUBLIC_* are not secrets, and Next.js replaces them when it builds.
        { selector: "MemberExpression[property.name!=/^(NODE_ENV|NEXT_RUNTIME|NEXT_PUBLIC_\\w+)$/] > MemberExpression.object[object.name='process'][property.name='env']", message: ENV },
        { selector: ":not(MemberExpression) > MemberExpression[object.name='process'][property.name='env']", message: ENV },
        { selector: "VariableDeclarator[init.name='process']", message: ENV },
      ],
      "no-restricted-imports": ["error", { paths: ["process", "node:process"].map((name) => ({ name, message: ENV })) }],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
