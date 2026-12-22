// Turns the shared TypeScript into plain browser modules. No bundler: site/ can be served as is.
import fs from "node:fs"; import { stripTypeScriptTypes } from "node:module";
for (const f of ["rng", "deck"]) {
  const ts = fs.readFileSync(new URL(`../src/${f}.ts`, import.meta.url), "utf8");
  fs.writeFileSync(new URL(`../site/lib/${f}.js`, import.meta.url), `// Built from src/${f}.ts by tools/build_site.mjs. Edit that file instead.\n` + stripTypeScriptTypes(ts));
}
console.log("site/lib built");
