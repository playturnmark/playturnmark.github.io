import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { Game, type P } from "../src/engine.ts"; import { botPick } from "../src/bot.ts"; import { Rng } from "../src/rng.ts"; import { boardAt, toBattleLog, type Replay } from "../src/replay.ts"; import { checkDeck } from "../src/deck.ts";
const read = (f: string) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));
const db = read("../data/cards.json"), fx = read("../data/effects.json").effects, decks = read("./decks.json").decks;
const seed = (i: number) => (i * 2654435761 >>> 0).toString(16).padStart(8, "0").repeat(4);
function check(g: Game) {
  const b = boardAt(g.events, 999);
  for (const p of [0, 1] as P[]) {
    const s = g.side[p], v = b.sides[p], mons = g.inPlay(p).map(x => x[1]);
    const n = s.deck.length + s.hand.length + s.discard.length + mons.reduce((k, m) => k + 1 + m.under.length + (m.tool ? 1 : 0) + (m.tool2 ? 1 : 0), 0) + (g.stadium?.p === p ? 1 : 0);
    assert.equal(n, 20, "cards lost or copied"); assert.ok(s.hand.length <= 20);
    assert.deepEqual([...v.hand].sort(), [...s.hand].sort()); assert.deepEqual([...v.discard].sort(), [...s.discard].sort()); assert.equal(v.points, s.pts);
    [s.act, ...s.bench].forEach((m, i) => { const w = i ? v.bench[i - 1] : v.active; if (!m || !w) return assert.equal(!!m, !!w); assert.deepEqual([w.card, w.damage, w.hp, [...w.energy].sort(), w.tool ?? null, w.status], [m.id, m.dmg, g.maxHp(m), [...m.en].sort(), m.tool, m.st]); });
  }
}
test("preset decks are legal and every card in them is scripted", () => { for (const d of decks) { assert.deepEqual(checkDeck(d, db), [], d.name); const g = new Game(db, fx, [d, d], seed(1)); for (const [c] of d.cards) assert.ok(!g.missing(c), `${d.name}: ${c} ${g.card(c).name}`); } });
test("random play: nothing crashes, no cards vanish, the log rebuilds the board", () => {
  for (let i = 0; i < 400; i++) { const r = new Rng(seed(i + 7)), g = new Game(db, fx, [decks[i % decks.length], decks[(i * 3 + 1) % decks.length]], seed(i)); let n = 0; while (g.ask) { const o = g.ask.opts; g.answer(o[r.below(o.length)].k); assert.ok(++n < 3000); if (n % 7 === 0) check(g); } check(g); assert.notEqual(g.winner, null); }
});
test("same seed and answers give the same game", () => {
  const r = new Rng(seed(5)), g = new Game(db, fx, [decks[0], decks[1]], seed(9)); while (g.ask) g.answer(botPick(g, r));
  assert.deepEqual(Game.replay(db, fx, [decks[0], decks[1]], seed(9), g.answers).events, g.events); assert.ok(toBattleLog({ events: g.events } as Replay).includes('"attack"'));
});
