/* eslint-disable -- the rules of this project are for its own code */
// Builds the site in a copy outside the project, and looks at what would be published:
// two files for one page, links and images that are not there, and secrets.
// The copy is there so that nothing of this reaches your own build or its cache.
import { spawnSync } from "node:child_process";
import { constants, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Addresses inside the site that the host answers, or that something makes after the build. Only a person adds one here.
const MADE_LATER = [/^\/(pagefind|\.netlify|_vercel|cdn-cgi)\//];
// What Astro, Node and the places that publish a site put there. None of them is a secret, unless its name says so.
const KNOWN = /^(PUBLIC|NODE|ASTRO|npm|DEPLOY|CF_PAGES|VERCEL|NETLIFY|GITHUB|RENDER)(_\w+)?$|^(MODE|PROD|DEV|SSR|BASE_URL|SITE|ASSETS_PREFIX|CI|PATH|HOME|PWD|PORT|HOST|URL|BRANCH|CONTEXT|COMMIT_REF)$/;
const SOUNDS_SECRET = /TOKEN|KEY|SECRET|PASS/;
const isPrivate = (name) => !name.startsWith("PUBLIC_") && (!KNOWN.test(name) || SOUNDS_SECRET.test(name));

const KEPT = path.resolve("node_modules/.guard");
const filesIn = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(dir, path.join(f.parentPath, f.name)).split(path.sep).join("/"));
const some = (list, show = 20) => `${list.slice(0, show).join("\n")}${list.length > show ? `\n  and ${list.length - show} more` : ""}`;

if (process.argv[2] === "--build") await build(process.argv[3]);
else {
  const copy = realpathSync.native(mkdtempSync(path.join(tmpdir(), "guard-site-")));
  try {
    fill(copy);
    look(copy);
  } finally {
    // It takes away the link to node_modules, and not what is in it.
    rmSync(copy, { recursive: true, force: true });
  }
}

/** The build, in a process of its own and inside the copy. Astro itself says how the site is made and where it is. */
async function build(cacheDir) {
  const astro = await import("astro");
  const facts = {};
  const listen = {
    name: "guard",
    hooks: {
      "astro:config:done": ({ config }) => Object.assign(facts, { base: config.base, redirects: Object.keys(config.redirects ?? {}) }),
      "astro:routes:resolved": ({ routes }) => {
        facts.onDemand = routes.some(({ origin, isPrerendered, type }) => origin === "project" && !isPrerendered && type !== "redirect");
      },
      "astro:build:done": ({ dir }) => writeFileSync("guard-facts.json", JSON.stringify({ ...facts, dir: fileURLToPath(dir) })),
    },
  };
  await astro.build({ outDir: "./dist", cacheDir, integrations: [listen] });
}

/** The project as git sees it, with links to the packages and to the local settings. */
function fill(copy) {
  const { status, stdout } = spawnSync("git", ["ls-files", "-coz", "--exclude-standard"], { encoding: "utf8", maxBuffer: 2 ** 28 });
  const skip = /^(node_modules|dist|\.astro|\.git|\.claude)$/;
  const list = status === 0 ? stdout.split("\0").filter((f) => f && !f.startsWith(".claude/") && existsSync(f)) : readdirSync(".").filter((f) => !skip.test(f));
  for (const file of new Set(list)) {
    const to = path.join(copy, file);
    mkdirSync(path.dirname(to), { recursive: true });
    if (statSync(file).isDirectory()) cpSync(file, to, { recursive: true });
    else copyFileSync(file, to, constants.COPYFILE_FICLONE);
  }
  symlinkSync(path.resolve("node_modules"), path.join(copy, "node_modules"), "junction");
  for (const file of readdirSync(".").filter((f) => /^\.env(\.|$)/.test(f) && !existsSync(path.join(copy, f)))) symlinkSync(path.resolve(file), path.join(copy, file));
}

/** The variables that the code may read, by their names. One too many does no harm. */
function secretNames() {
  const read = (files) => files.filter((f) => /\.(astro|[cm]?[jt]sx?|svelte|vue|mdx)$/.test(f) && !/\.(test|spec)\./.test(f)).map((f) => readFileSync(f, "utf8")).filter((text) => /\benv\b/.test(text)).join("\n");
  const named = (code) => [
    ...(code.match(/\b[A-Z][A-Z\d]*(?:_[A-Z\d]+)+\b/g) ?? []),
    ...[...code.matchAll(/\benv\??(?:\.(\w+)|(?:\?\.)?\[["'`](\w+)["'`]\])/g)].map((m) => m[1] ?? m[2]),
    ...[...code.matchAll(/\{([^{}]*)\}\s*=\s*(?:import\.meta|process)\.env\b/g)].flatMap((m) => m[1].split(",").map((part) => part.trim().match(/^\w+/)?.[0] ?? "")),
  ];
  // The configuration reads variables to say where the site is: only the ones that sound like a secret count there.
  const config = named(read(readdirSync(".").filter((f) => /^astro\.config\./.test(f)))).filter((name) => SOUNDS_SECRET.test(name));
  return [...new Set([...named(read(filesIn("src").map((f) => `src/${f}`))), ...config])].filter((name) => /^[A-Z]\w*$/.test(name) && isPrivate(name));
}

function look(copy) {
  const problems = [];
  mkdirSync(KEPT, { recursive: true });
  const digest = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);
  // Each variable gets an invented value, always the same. If one of them is in the site, the real one would be there too.
  const mark = (name) => `guard${digest(name)}`;
  const run = (names) => {
    for (const left of ["dist", "guard-facts.json"]) rmSync(path.join(copy, left), { recursive: true, force: true });
    // What was made with other values is not used again.
    const cache = path.join(KEPT, `cache-${digest(names.join())}`);
    const env = Object.fromEntries(names.map((name) => [name, /(URL|URI|HOST|ENDPOINT)$/.test(name) ? `https://${mark(name)}.invalid` : mark(name)]));
    const { status, stdout, stderr } = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--build", cache], { cwd: copy, encoding: "utf8", maxBuffer: 2 ** 28, env: { ...process.env, NODE_ENV: "production", ...env } });
    return { ok: status === 0 && existsSync(path.join(copy, "guard-facts.json")), cache, said: `${stdout}${stderr}`.replaceAll(copy + path.sep, "") };
  };

  let secrets = secretNames();
  const all = secrets;
  let result = run(secrets);
  // A variable that asks for a shape, or a key that is really used: without it, the others can still be looked at.
  for (let again = 0; !result.ok && secrets.length > 0 && again < 2; again++) {
    const named = secrets.filter((name) => new RegExp(`\\b${name}\\b`).test(result.said));
    secrets = named.length > 0 && again === 0 ? secrets.filter((name) => !named.includes(name)) : [];
    result = run(secrets);
  }
  if (!result.ok) {
    console.error(`The site does not build:\n${result.said.trim().split("\n").slice(-25).join("\n")}`);
    process.exitCode = 1;
    return;
  }
  for (const old of readdirSync(KEPT).filter((f) => f.startsWith("cache-") && path.join(KEPT, f) !== result.cache)) rmSync(path.join(KEPT, old), { recursive: true, force: true });
  const left = all.filter((name) => !secrets.includes(name));
  if (left.length > 0) console.log(`Not checked: whether these are published: ${left.join(", ")}. The site does not build with an invented value in them.`);

  const { base, redirects, onDemand, dir } = JSON.parse(readFileSync(path.join(copy, "guard-facts.json"), "utf8"));
  // Astro only warns, in three ways, and says nothing when a redirect hides a page.
  const same = (address) => address.replace(/(.)\/$/, "$1");
  const pages = filesIn("src/pages").filter((f) => /\.(astro|mdx?|html)$/.test(f) && !/(^|\/)_/.test(f)).map((f) => `/${f.replace(/\.\w+$/, "").replace(/(^|\/)index$/, "")}`);
  const twice = [
    ...result.said.split("\n").filter((line) => /is defined in both|conflicts with higher priority route|same name exists in the public folder/.test(line)).map((line) => line.replace(/^.*?\] /, "  ")),
    ...redirects.filter((from) => pages.includes(same(from))).map((from) => `  ${from} is a page and also a redirect of the configuration`),
  ];
  if (twice.length > 0) problems.push(`Two files make the same page, and only one is published. Delete one, or leave it out of getStaticPaths:\n${some([...new Set(twice)])}`);

  const files = filesIn(dir);
  const text = (file) => readFileSync(path.join(dir, file), "latin1");

  const shown = secrets.flatMap((name) => files.filter((f) => text(f).includes(mark(name))).slice(0, 3).map((f) => `  ${name} is in ${f}`));
  if (shown.length > 0) problems.push(`The value of a private variable would be published, where anyone can read it. If it is a key, a token or a password, use it only to ask for data, never write it in a page, and do not change its name. If everybody may read it, say so: a name that starts with PUBLIC_, or access: "public" in astro:env:\n${some(shown)}`);

  if (onDemand) console.log("Not checked: links inside the site, and secrets in the pages that are made when somebody asks for them. Those pages are not in the build.");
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
  // The functions of Cloudflare Pages answer at the address of their file: functions/media/[[path]].js
  const answered = (existsSync("functions") ? filesIn("functions") : []).filter((f) => /\.[cm]?[jt]s$/.test(f) && !f.endsWith("_middleware.js") && !f.endsWith("_middleware.ts"))
    .map((f) => new RegExp(`^/${f.replace(/(\/?index)?\.\w+$/, "").split("/").map((part) => (/^\[\[/.test(part) ? ".*" : /^\[/.test(part) ? "[^/]+" : part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))).join("/")}/?$`));
  const isMoved = (address) => answered.some((a) => a.test(address)) || moved.some((from) => new RegExp(`^${from.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*").replace(/:\w+/g, "[^/]+")}/?$`).test(address));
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
      // Every attribute is read, and not only these: another one can have code inside, with links that are only text.
      for (const [, name, double, single, bare] of tag.matchAll(/([^\s"'>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
        if (!/^(href|src|poster|srcset)$/i.test(name)) continue;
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
