import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { Game, type Mon, type P } from "../src/engine.ts";
const read = (f: string) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));
const db = read("../data/cards.json"), fx = read("../data/effects.json").effects, decks = read("./decks.json").decks;
const mon = (id: string, en: string[] = [], x: Partial<Mon> = {}): Mon => ({ id, under: [], dmg: 0, en, tool: null, st: [], since: 0, used: {}, fx: [], byAtk: false, ...x });
/** A game paused on a normal turn, with the board swapped for the one we want to test. */
function at(turn: number, me: Mon, op: Mon, x: { bench?: Mon[]; opBench?: Mon[]; hand?: string[]; deck?: any } = {}) {
  const d = x.deck ?? decks[0], g = new Game(db, fx, [d, d], "0123456789abcdef0123456789abcdef"); g.words = null;
  while (g.ask && !(g.ask.kind === "turn" && g.turn === turn)) g.answer(g.ask.opts.find(o => o.k === "ready" || o.k === "end")?.k ?? g.ask.opts[0].k);
  const p = g.who, o = (1 - p) as P, fill = (b: Mon[] = []) => [0, 1, 2].map(i => b[i] ?? null);
  g.side[p].act = me; g.side[p].bench = fill(x.bench); g.side[o].act = op; g.side[o].bench = fill(x.opBench); g.side[p].hand = x.hand ?? []; g.side[p].cur = null;
  g.ask!.opts = (g as any).turnOpts(p); return { g, p, o, has: (k: string) => g.ask!.opts.some(z => z.k === k) };
}
const dummy = () => mon("C2-079");   // Lugia ex, 150 HP, weak to lightning
const hits = (me: Mon, op: Mon, k: string, x = {}) => { const { g, o } = at(5, me, op, x); g.side[o].pts = 0; const e = g.events.length; g.answer(k); return g.events.slice(e).filter(z => z.t === "damage" && z.p === o + 1); };
test("weakness adds 20 on the Active Pokémon only", () => { assert.equal(db.cards["C2-079"].weakness, "lightning"); assert.equal(hits(mon("A1-105", ["lightning"]), dummy(), "attack:0")[0].amount, 40); });
test("boosts from Lucario and the Stadium stack, Bench damage isn't boosted", () => {
  const h = hits(mon("A4-102", ["fighting"]), dummy(), "attack:0", { bench: [mon("A2-092")], opBench: [mon("A1-105")] }); assert.deepEqual(h.map(z => [z.target, z.amount]), [["active", 40], ["bench0", 20]]);
});
test("Mega Lucario ex: extra Energy", () => { assert.equal(hits(mon("B3-081", ["fighting", "fighting"]), dummy(), "attack:0")[0].amount, 90); assert.equal(hits(mon("B3-081", ["fighting", "fighting", "fighting"]), dummy(), "attack:0")[0].amount, 140); });
test("Mega Altaria ex counts the Bench", () => assert.equal(hits(mon("B1-102", ["psychic", "psychic"]), dummy(), "attack:0", { bench: [mon("B1-196"), mon("B1-196")] })[0].amount, 100));
test("points: 1, 2 for ex, 3 for Mega ex", () => { for (const [id, n] of [["A1-105", 1], ["C2-079", 2], ["B3-081", 3]] as const) { const { g, p } = at(5, mon("C2-079", ["water", "water", "water", "water"]), mon(id, [], { dmg: 40 }), { opBench: [mon("A1-105")] }); g.side[p].pts = 0; g.answer("attack:1"); assert.equal(g.side[p].pts, n, id); assert.equal(g.winner, n === 3 ? p + 1 : null); } });
test("no Bench left means a loss", () => { const { g, p } = at(5, mon("C2-079", Array(4).fill("water")), mon("A1-105")); g.answer("attack:1"); assert.equal(g.winner, p + 1); });
test("first turn: no Energy; no evolving on either first turn", () => {
  const { g } = at(1, mon("B3-079"), dummy(), { hand: ["B3-081"] }); assert.ok(!g.ask!.opts.some(o => o.do === "energy" || o.do === "evolve"));
  const b = at(2, mon("B3-079"), dummy(), { hand: ["B3-081"] }); assert.ok(!b.has("evolve:B3-081:active")); const c = at(3, mon("B3-079"), dummy(), { hand: ["B3-081"] }); assert.ok(c.has("evolve:B3-081:active"));
  assert.ok(at(1, mon("B1-184"), dummy(), { hand: ["B3a-020"] }).has("evolve:B3a-020:active"), "Eevee may evolve early");
});
test("Rare Candy skips the middle stage", () => { const { g, p } = at(5, mon("B1a-017"), dummy(), { hand: ["A3-144", "C1-031"] }); g.answer("play:A3-144"); assert.equal(g.card(g.side[p].act!.id).name, "Blastoise"); assert.equal(at(5, mon("B1a-017"), dummy(), { hand: ["A3-144", "A1-089"] }).has("play:A3-144"), false); });
test("Flame Aura fires on each Fire Energy from the zone", () => { const { g, p, o } = at(5, mon("C1-018"), dummy()); g.side[p].cur = "fire"; g.ask!.opts = (g as any).turnOpts(p); g.answer("energy:active"); assert.equal(g.side[o].act!.dmg, 30); });
test("Suicune draws at the end of the turn, Igglybuff puts to sleep, asleep can't act", () => {
  const a = at(5, mon("A4a-020"), dummy()); const n = a.g.side[a.p].hand.length; a.g.answer("end"); assert.equal(a.g.side[a.p].hand.length, n + 1);
  assert.equal(at(5, mon("A4a-059", [], { st: ["asleep"] }), dummy(), { bench: [mon("A1-105")] }).g.ask!.opts.length, 1);
});
test("one Supporter a turn; Items can be locked", () => { const { g, has } = at(5, mon("A1-105"), dummy(), { hand: ["P-A-007", "A1-223", "P-A-005"] }); g.answer("play:A1-223"); assert.ok(!has("play:P-A-007")); assert.ok(has("play:P-A-005"));
  const b = at(5, mon("B1-109"), dummy()); b.g.answer("attack:0"); b.g.side[b.o].hand = ["P-A-005"]; assert.ok(!(b.g as any).turnOpts(b.o).some((z: any) => z.k === "play:P-A-005")); });
test("Giant Cape adds HP; Small Balloon only helps Basics", () => { const { g } = at(5, mon("A1-105", [], { tool: "A2-147" }), dummy()); assert.equal(g.maxHp(g.side[g.who].act!), 80); g.side[g.who].act = mon("B1a-024", [], { tool: "B3b-064" }); assert.equal(g.retreatCost(g.who), 0); g.side[g.who].act = mon("A1-098", [], { tool: "B3b-064" }); assert.equal(g.retreatCost(g.who), 2); });
test("the log shows real damage, and quiet abilities stay quiet", () => {
  const { g, o } = at(5, mon("A1-105", ["lightning"]), dummy(), { bench: [mon("A4a-020")] }), n = g.events.length; g.answer("attack:0"); const e = g.events.slice(n);
  assert.equal(e.find(z => z.t === "attack")!.damage, 40); assert.ok(!e.some(z => z.t === "ability" && z.p !== o + 1));
});
