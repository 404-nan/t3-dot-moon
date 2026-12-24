// Adds our texts to T3 Code's translations. build.sh runs this after `gt generate`, which writes
// the English of every text in the source to en.json.
//   node app/i18n.mjs <checkout>
// app/i18n/<locale>.json has the English of each of our texts and its translation. This stops when
// one is missing or no longer used, and says which.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const checkout = process.argv[2];
const FOLDER = "apps/web/src/i18n/translations";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
/** Texts with a variable, a plural or a tag are arrays. */
const keyOf = (text) => (typeof text === "string" ? text : JSON.stringify(text));

const theirs = JSON.parse(
  execFileSync("git", ["show", `HEAD:${FOLDER}/en.json`], {
    cwd: checkout,
    encoding: "utf8",
    maxBuffer: 1 << 26,
  }),
);
const english = read(join(checkout, FOLDER, "en.json"));
const ours = Object.entries(english).filter(([hash]) => !(hash in theirs));

/** A build for yourself (OWN) keeps T3 Code's name, so our own notice is not in it. */
const unused = (table, used) =>
  process.env.OWN ? [] : Object.keys(table).filter((key) => !used.has(key));

const problems = [];
for (const file of readdirSync(join(checkout, FOLDER))) {
  if (file === "en.json") continue;
  const table = read(new URL(`i18n/${file}`, import.meta.url));
  const used = new Set(ours.map(([, text]) => keyOf(text)));
  problems.push(
    ...[...used].filter((key) => !(key in table)).map((key) => `${file} needs ${key}`),
    ...unused(table, used).map((key) => `${file} has unused ${key}`),
  );
  const path = join(checkout, FOLDER, file);
  const added = ours.map(([hash, text]) => [hash, table[keyOf(text)]]);
  writeFileSync(path, `${JSON.stringify({ ...read(path), ...Object.fromEntries(added) }, null, 2)}\n`);
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${ours.length} texts in ${readdirSync(join(checkout, FOLDER)).length - 1} languages`);
