import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";
import { checkDeck } from "../src/deck.ts"; import { Game } from "../src/engine.ts"; import { botPick } from "../src/bot.ts"; import { Rng } from "../src/rng.ts";
const read = (f: string) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8")), db = read("../data/cards.json"), fx = read("../data/effects.json").effects, top = read("../site/presets.json").decks;
test("every top deck is legal, has a different name and plays to the end", () => {
  assert.equal(new Set(top.map((d: any) => d.name)).size, top.length); assert.ok(top.length >= 11);
  top.forEach((d: any, i: number) => { assert.deepEqual(checkDeck(d, db), [], d.name); for (let n = 0; n < 6; n++) { const g = new Game(db, fx, [d, top[(i + n + 1) % top.length]], (i * 97 + n + 1).toString(16).padStart(32, "0")), r = new Rng("ab".repeat(16)); let k = 0; while (g.ask) { g.answer(botPick(g, r)); assert.ok(++k < 4000, d.name); } } });
});
test("the daily refresh ranks decks, keeps the best legal list and skips bad ones", () => {
  const py = `
import sys, json; sys.path.insert(0, 'tools'); import build_decks as b
top = json.load(open('test/decks.json', encoding='utf8'))['decks']
api = lambda d: {'pokemon': [dict(count=n, set=p.rsplit('-', 1)[0], number=str(int(p.rsplit('-', 1)[1])), name='x') for p, n in d['cards'][:4]], 'trainer': [dict(count=n, set=p.rsplit('-', 1)[0], number=str(int(p.rsplit('-', 1)[1])), name='x') for p, n in d['cards'][4:]]}
row = lambda d, name, place, w, l: dict(placing=place, record=dict(wins=w, losses=l, ties=0), deck=dict(id=name, name=name), decklist=api(d))
short = dict(top[0], cards=top[0]['cards'][:-1])
ev = [dict(name='Big', date='2026-12-20T00:00:00Z', players=90, standings=[row(top[1], 'Hydreigon Mega Absol ex', 9, 4, 4), row(top[0], 'Suicune ex Blastoise', 2, 6, 2), row(short, 'Suicune ex Blastoise', 1, 8, 0)]), dict(name='Tiny', date='2026-12-21T00:00:00Z', players=8, standings=[row(top[1], 'Blastoise Suicune ex', 1, 3, 0)])]
print(json.dumps(b.pick(ev)))`;
  const [decks, total] = JSON.parse(execFileSync("python3", ["-B", "-c", py], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" }));
  assert.equal(total, 4); assert.deepEqual(decks.map((d: any) => [d.name, d.played, d.source, d.energy[0]]), [["Suicune ex + Blastoise", 3, "2nd of 90, Big", "water"], ["Hydreigon + Mega Absol ex", 1, "9th of 90, Big", "darkness"]]); assert.equal(decks[0].win, 89.47);
});
