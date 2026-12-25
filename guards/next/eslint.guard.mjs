// The rules of the project, and on top of them the ones that keep its order. "npm run guard" uses this file.
import project from "./eslint.config.mjs";

const EXT = "{js,jsx,mjs,cjs,ts,tsx,mts,cts}";
const CODE = [`**/*.${EXT}`];
// Programs that people run by hand, and the settings of the tools, are not the application.
const NOT_THE_APP = [`*.config.${EXT}`, "*.guard.mjs", ".*", "{scripts,drizzle,prisma,migrations,e2e}/**"];
const ENV = "Only server/, lib/env.ts and lib/db.ts read process.env. Add a function there that returns what you need. Source: Next.js guide, data-security.";

const guards = [
  // Copies of the project where agents work, and code that a tool writes.
  { ignores: [".claude/**", "**/generated/**"] },
  ...project,
  {
    files: CODE,
    ignores: NOT_THE_APP,
    // A comment in the code cannot turn a rule off: exceptions are written here, where a person sees them.
    linterOptions: { noInlineConfig: true },
    rules: {
      complexity: ["error", 30],
      "max-lines": ["error", { max: 500, skipBlankLines: true, skipComments: true }],
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
      "@typescript-eslint/ban-ts-comment": ["error", { "ts-expect-error": true }],
    },
  },
  {
    files: CODE,
    ignores: [...NOT_THE_APP, "{src/,}server/**", "!**/server/**/{types,errors,schema}.ts", `{src/,}lib/{env,db}.${EXT}`, "{src/,}instrumentation*.*", "**/*.{test,spec}.*"],
    rules: {
      "no-restricted-syntax": [
        "error",
        // NODE_ENV, NEXT_RUNTIME and NEXT_PUBLIC_* are not secrets, and Next.js replaces them when it builds.
        { selector: "MemberExpression[property.name!=/^(NODE_ENV|NEXT_RUNTIME|NEXT_PUBLIC_\\w+)$/] > MemberExpression.object[object.name='process'][property.name='env']", message: ENV },
        { selector: ":not(MemberExpression) > MemberExpression[object.name='process'][property.name='env']", message: ENV },
        { selector: "VariableDeclarator[init.name='process']", message: ENV },
        { selector: "MemberExpression[object.name='process'][computed=true]", message: ENV },
        { selector: "MemberExpression[object.name=/^(globalThis|global)$/][property.name='process']", message: ENV },
        { selector: "MemberExpression[property.name=/^NEXT_PUBLIC_\\w*(SECRET|PRIVATE|PASSWORD|DATABASE|SERVICE_ROLE|ADMIN)/]", message: "NEXT_PUBLIC_ sends this value to every browser. Take the prefix away and read it in server/." },
      ],
      "no-restricted-imports": ["error", { paths: ["process", "node:process"].map((name) => ({ name, message: ENV })) }],
    },
  },
];

export default guards;
