/* eslint-disable -- the rules of this project are for its own code */
// Builds the site in a folder of its own, never in dist/, and looks at what would be published:
// two files for one page, links and images that are not there, and secrets. It does not read .env.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Addresses inside the site that something else makes after the build. Only a person adds one here.
const MADE_LATER = [/^\/pagefind\//];
// What Astro and the places that publish a site put there. None of them is a secret.
const NOT_SECRET = /^(PUBLIC_\w+|MODE|PROD|DEV|SSR|BASE_URL|SITE|ASSETS_PREFIX|NODE_ENV|CI|PATH|HOME|PWD|PORT|HOST|URL|BRANCH|CONTEXT|COMMIT_REF|DEPLOY_\w+|npm_\w+|(CF_PAGES|VERCEL|NETLIFY|GITHUB|RENDER)(_\w+)?)$/;

const OUT = "node_modules/.guard/site";
const FACTS = "node_modules/.guard/site.json";
const filesIn = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(dir, path.join(f.parentPath, f.name)).split(path.sep).join("/"));
const some = (list, show = 20) => `${list.slice(0, show).join("\n")}${list.length > show ? `\n  and ${list.length - show} more` : ""}`;

if (process.argv.includes("--build")) await build();
else look();

/** The build, in a process of its own. Astro itself says how the site is made and where it is. */
async function build() {
  const astro = await import("astro");
  const facts = {};
  const listen = {
    name: "guard",
    hooks: {
      "astro:config:done": ({ config, buildOutput }) => Object.assign(facts, { base: config.base, server: buildOutput === "server" }),
      "astro:build:done": ({ dir }) => writeFileSync(FACTS, JSON.stringify({ ...facts, dir: fileURLToPath(dir) })),
    },
  };
  await astro.build({ outDir: `./${OUT}`, integrations: [listen] });
}

/** The variables that the code reads, by their names. */
function secretNames() {
  const code = ["src", ...readdirSync(".").filter((f) => /^astro\.config\./.test(f))]
    .flatMap((f) => (f === "src" ? filesIn(f).map((g) => `${f}/${g}`) : [f]))
    .filter((f) => /\.(astro|[cm]?[jt]sx?|svelte|vue|mdx)$/.test(f) && !/\.(test|spec)\./.test(f))
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const names = [
    ...[...code.matchAll(/\b(?:import\.meta|process)\.env(?:\.(\w+)|\[["'](\w+)["']\])/g)].map((m) => m[1] ?? m[2]),
    ...[...code.matchAll(/\{([^{}]*)\}\s*=\s*(?:import\.meta|process)\.env\b/g)].flatMap((m) => m[1].split(",").map((part) => part.trim().match(/^\w+/)?.[0])),
    ...[...code.matchAll(/(\w+)\s*:\s*envField\.string\(\{([^{}]*)\}/g)].filter((m) => /["']secret["']/.test(m[2])).map((m) => m[1]),
  ];
  return [...new Set(names)].filter((name) => name && !NOT_SECRET.test(name));
}

function look() {
  const problems = [];
  const run = (env) => {
    rmSync(OUT, { recursive: true, force: true });
    rmSync(FACTS, { force: true });
    const { status, stdout, stderr } = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--build"], { encoding: "utf8", maxBuffer: 2 ** 28, env: { ...process.env, NODE_ENV: "production", ...env } });
    return { ok: status === 0 && existsSync(FACTS), said: `${stdout}${stderr}` };
  };

  // Each variable gets an invented value. If one of them is in the site, the real one would be there too.
  const mark = (i) => `guard${process.pid}x${i}x`;
  const names = secretNames();
  let secrets = names;
  let result = run(Object.fromEntries(names.map((name, i) => [name, /(URL|URI|HOST|ENDPOINT)$/.test(name) ? `https://${mark(i)}.invalid` : mark(i)])));
  if (!result.ok && names.length > 0) {
    result = run({});
    if (result.ok) console.log(`Not checked: whether a secret is published. The site does not build with an invented value in ${names.join(", ")}.`);
    secrets = [];
  }
  if (!result.ok) {
    console.error(`The site does not build:\n${result.said.trim().split("\n").slice(-25).join("\n")}`);
    process.exitCode = 1;
    return;
  }

  // Astro only warns, in two ways: one for files and one for dynamic routes.
  const twice = result.said.split("\n").filter((line) => /is defined in both|conflicts with higher priority route/.test(line)).map((line) => line.replace(/^.*?\] /, "  "));
  if (twice.length > 0) problems.push(`Two files make the same page, and only one is published. Delete one, or leave it out of getStaticPaths:\n${some([...new Set(twice)])}`);

  const { base, server, dir } = JSON.parse(readFileSync(FACTS, "utf8"));
  const files = filesIn(dir);
  const text = (file) => readFileSync(path.join(dir, file), "latin1");

  const shown = secrets.flatMap((name, i) => files.filter((f) => text(f).includes(mark(i))).slice(0, 3).map((f) => `  ${name} is in ${f}`));
  if (shown.length > 0) problems.push(`The value of a private variable would be published, where anyone can read it. Use it only to ask for data, and never write it in a page. If it is not a secret, its name has to start with PUBLIC_:\n${some(shown)}`);

  if (server) console.log("Not checked: links inside the site. Some pages are made when somebody asks for them, so their addresses are not in the build.");
  else {
    const { seen, broken } = links(files, text, base);
    if (broken.size > 0) problems.push(`These addresses inside the site are not there. Correct the link, or add the page or the file:\n${some([...broken].map(([to, from]) => `  ${to} in ${from.slice(0, 3).join(", ")}${from.length > 3 ? ` and ${from.length - 3} more` : ""}`))}`);
    if (seen === 0) problems.push("No link inside the site was found in any page, so nothing was checked. A site has at least the address of its icon or of its styles.");
  }
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exitCode = 1;
}

/** Every address in the pages that belongs to this site, and the ones that lead nowhere. */
function links(files, text, base) {
  const there = new Set(files);
  // The hosts read this file: what it sends to another place is not broken.
  const moved = there.has("_redirects") ? text("_redirects").split("\n").map((line) => line.trim().split(/\s+/)[0]).filter((from) => from.startsWith("/")) : [];
  const isMoved = (address) => moved.some((from) => new RegExp(`^${from.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*").replace(/:\w+/g, "[^/]+")}/?$`).test(address));
  const prefix = `/${base.replace(/^\/|\/$/g, "")}`.replace(/\/$/, "");
  const exists = (address) => {
    if (address !== prefix && !address.startsWith(`${prefix}/`)) return false;
    const file = address.slice(prefix.length).replace(/^\/|\/$/g, "");
    return there.has(file) || there.has(`${file}.html`) || there.has(file === "" ? "index.html" : `${file}/index.html`);
  };
  const plain = (value) => value.replace(/&#(?:38|x26);|&amp;/gi, "&").replace(/&#(?:39|x27);/gi, "'").replace(/&quot;|&#34;/gi, '"').trim();
  const broken = new Map();
  let seen = 0;
  for (const page of files.filter((f) => f.endsWith(".html"))) {
    const html = Buffer.from(text(page), "latin1").toString().replace(/<!--[^]*?-->/g, "").replace(/(<(script|style)\b(?:"[^"]*"|'[^']*'|[^"'>])*>)[^]*?<\/\2\s*>/gi, "$1");
    // A page can be opened with a slash at the end or without it, and a relative address changes with that.
    const at = `${prefix}/${page.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "")}`;
    for (const [tag] of html.matchAll(/<[a-z](?:"[^"]*"|'[^']*'|[^"'>])*>/gi)) {
      if (/^<base\b/i.test(tag)) continue;
      for (const [, name, , double, single, bare] of tag.matchAll(/\s(href|src|poster|srcset)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
        const value = plain(double ?? single ?? bare);
        for (const to of name.toLowerCase() === "srcset" ? value.split(/,\s+/).map((part) => part.trim().split(/\s+/)[0]) : [value]) {
          if (to === "" || to.startsWith("#") || to.startsWith("//") || /^[a-z][a-z\d+.-]*:/i.test(to)) continue;
          seen++;
          const places = [at, at.replace(/\/?$/, "/"), at.replace(/(.)\/$/, "$1")].map((from) => {
            const { pathname } = new URL(to, `http://site${from}`);
            try {
              return decodeURIComponent(pathname);
            } catch {
              return pathname;
            }
          });
          if (places.some((place) => exists(place) || isMoved(place) || MADE_LATER.some((made) => made.test(place.slice(prefix.length))))) continue;
          const from = broken.get(to) ?? [];
          if (!from.includes(page)) broken.set(to, [...from, page]);
        }
      }
    }
  }
  return { seen, broken };
}
