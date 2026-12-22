// Turns the shared TypeScript into plain browser modules. No bundler: site/ can be served as is.
import fs from "node:fs"; import { stripTypeScriptTypes } from "node:module";
const at = p => new URL(`../${p}`, import.meta.url);
for (const f of ["rng", "deck", "replay", "engine", "bot"]) {
  const js = stripTypeScriptTypes(fs.readFileSync(at(`src/${f}.ts`), "utf8")).replace(/(from "\.\/\w+)\.ts"/g, '$1.js"');
  fs.writeFileSync(at(`site/lib/${f}.js`), `// Built from src/${f}.ts by tools/build_site.mjs. Edit that file instead.\n` + js);
}
fs.writeFileSync(at("site/effects.json"), JSON.stringify(JSON.parse(fs.readFileSync(at("data/effects.json"), "utf8"))) + "\n");
console.log("site built");
