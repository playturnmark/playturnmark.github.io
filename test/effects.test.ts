import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { Game, type P } from "../src/engine.ts"; import { botPick } from "../src/bot.ts"; import { Rng } from "../src/rng.ts"; import { boardAt } from "../src/replay.ts";
const read = (f: string) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8")), db = read("../data/cards.json"), fx = read("../data/effects.json").effects;
const seed = (i: number) => (i * 2654435761 >>> 0).toString(16).padStart(8, "0").repeat(4), C = db.cards as Record<string, any>, ids = Object.keys(C), by: Record<string, string[]> = {}; for (const i of ids) (by[C[i].name] ??= []).push(i);
const pre = (id: string, r: Rng): string[] => { const c = C[id]; if (!c.evolvesFrom) return [id]; const o = by[c.evolvesFrom]; return o ? [...pre(o[r.below(o.length)], r), id] : [id]; };
const trainers = ids.filter(i => C[i].kind !== "pokemon" && (fx[i] || C[i].trainer === "fossil")), mons = ids.filter(i => C[i].kind === "pokemon");
function check(g: Game, why: string) {
  const b = boardAt(g.events, 999);
  for (const p of [0, 1] as P[]) { const s = g.side[p], v = b.sides[p], ms = g.inPlay(p).map(x => x[1]);
    assert.equal(s.deck.length + s.hand.length + s.discard.length + ms.reduce((k, m) => k + 1 + m.under.length + (m.tool ? 1 : 0), 0) + (g.stadium?.p === p ? 1 : 0), 20, `${why}: cards lost or copied`);
    assert.deepEqual([...v.hand].sort(), [...s.hand].sort(), why); assert.deepEqual([...v.discard].sort(), [...s.discard].sort(), why); assert.equal(v.points, s.pts, why);
    [s.act, ...s.bench].forEach((m, i) => { const w = i ? v.bench[i - 1] : v.active; if (!m || !w) return assert.equal(!!m, !!w, why); assert.deepEqual([w.card, w.damage, w.hp, [...w.energy].sort(), w.tool ?? null, w.status], [m.id, m.dmg, g.maxHp(m), [...m.en].sort(), m.tool, m.st], why); }); }
}
test("every card gets played in random decks: no crash, no lost card, and the replay matches", () => {
  const used = new Set<string>(); let i = 0;
  const deck = (r: Rng, at: number): any => { for (;;) { const cards: string[] = [...pre(mons[at % mons.length], r), ...pre(mons[at % mons.length], r)]; const el = new Set<string>(cards.flatMap(c => (C[c].attacks ?? []).flatMap((a: any) => a.cost)).filter((t: string) => !["colorless", "dragon"].includes(t)));
      while (cards.length < 13) { const l = pre(mons[r.below(mons.length)], r); if (cards.length + l.length < 15) cards.push(...l); } while (cards.length < 20) cards.push(trainers[(at * 7 + cards.length * 13 + r.below(trainers.length)) % trainers.length]);
      if (!cards.some(c => C[c].stage === "basic")) continue; const n = new Map<string, number>(); for (const c of cards) n.set(c, (n.get(c) ?? 0) + 1); return { name: "x", cards: [...n], energy: el.size ? [...el].slice(0, 3) : ["fire"] }; } };
  for (; i < mons.length; i++) { const r = new Rng(seed(i + 3)), d: any = [deck(r, i), deck(r, i + 911)], g = new Game(db, fx, d, seed(i)), why = `game ${i}`; let n = 0;
    try { while (g.ask) { g.answer(r.below(4) ? botPick(g, r) : g.ask.opts[r.below(g.ask.opts.length)].k); if (++n > 4000) throw new Error("endless"); } check(g, why); assert.deepEqual(Game.replay(db, fx, d, seed(i), g.answers).events.length, g.events.length); } catch (e: any) { const l = g.events.slice(-6).map(e => JSON.stringify(e)).join("\n"); throw new Error(`${why}: ${e.message}\n${e.stack?.split("\n")[1]}\n${l}`); } for (const e of g.events) if (e.t === "attack" || e.t === "ability") used.add(e.card + e.name); else if (e.card) used.add(e.card); }
  if (process.env.SHOW) console.log(used.size);
});
/** A game stopped at Player 1's or 2's turn, with chosen Pokémon placed straight on the field. */
function setup(me: string[], foe: string[], hand: string[] = []) {
  const b = by["Bulbasaur"][0], d: any = { name: "x", cards: [[b, 20]], energy: ["fire"] }, g = new Game(db, fx, [d, d], seed(77)); while (g.ask!.kind !== "turn") g.answer(g.ask!.opts.at(-1)!.k); while (g.turn < 3) g.answer("end");
  const p = g.who, mk = (id: string) => ({ id, under: [], dmg: 0, en: Array(4).fill(0).flatMap(() => ["grass", "fire", "water", "lightning", "psychic", "fighting", "darkness", "metal"]), tool: null, st: [], since: 1, used: {}, fx: [], byAtk: false } as any);
  const put = (q: number, l: string[]) => { g.side[q].act = mk(l[0]); g.side[q].bench = [1, 2, 3].map(i => l[i] ? mk(l[i]) : null); }; put(p, me); put(1 - p, foe); g.side[p].hand = [...hand]; return { g, p, foe: g.side[1 - p], me: g.side[p] };
}
/** Re-offers the turn's options after the field was changed by hand. */
const refresh = (g: any) => { g.ask.opts = g.turnOpts(g.who); }, go = (g: Game, k: string) => { refresh(g); const o = g.ask!.opts.find(o => o.k.startsWith(k)); assert.ok(o, `${k} not offered: ${g.ask!.opts.map(x => x.k)}`); g.answer(o!.k); };
const attack = (g: Game, id: string, name: string) => go(g, `attack:${C[id].attacks.findIndex((a: any) => a.name === name)}`), rest = (g: Game) => { const p = g.who; let n = 0; while (g.ask && g.who === p && n++ < 60) g.answer(g.ask.opts[0].k); };
test("every attack and Ability runs when it's forced", () => {
  const foes = ids.filter(i => C[i].kind === "pokemon" && C[i].hp >= 150);
  for (const id of mons) { const c = C[id]; c.attacks.forEach((a: any, i: number) => { const { g } = setup([id, foes[1], "A1-001", "A1-033"], [foes[(i + 5) % foes.length], "A1-053", "A1-094"]); refresh(g); const o = g.ask!.opts.find(o => o.k === `attack:${i}`); if (!o) return; try { g.answer(o.k); rest(g); } catch (e: any) { throw new Error(`${id} ${c.name} ${a.name}: ${e.message} ${e.stack.split("\n")[1]}`); } });
    if (c.abilities.length) for (const w of ["active", "bench0"]) { const { g } = setup(w === "active" ? [id, foes[1]] : [foes[1], id], [foes[7], "A1-053"]); g.side[g.who].act!.dmg = 20; refresh(g); const o = g.ask!.opts.find(o => o.k === `ability:${w}`); if (o) try { g.answer(o.k); while (g.ask && g.ask.kind !== "turn") g.answer(g.ask.opts[0].k); g.ask && g.answer("end"); } catch (e: any) { throw new Error(`${id} ${c.name} ability: ${e.message} ${e.stack.split("\n")[1]}`); } } }
  for (const id of trainers) { const { g } = setup(["A1-036", "A1-053", "A1-094"], ["A1-129", "A1-053", "A1-094"], [id, "A1-001", "A1-001", "A1-033"]); g.side[g.who].act!.dmg = 30; refresh(g); const o = g.ask!.opts.find(o => o.card === id); if (o) try { g.answer(o.k); while (g.ask && g.ask.kind !== "turn") g.answer(g.ask.opts[0].k); } catch (e: any) { throw new Error(`${id} ${C[id].name}: ${e.message}`); } }
});
const find = (name: string, text: RegExp) => ids.find(i => C[i].name === name && [...(C[i].attacks ?? []), ...(C[i].abilities ?? [])].some((z: any) => text.test(z.text ?? "")))!;
const byText = (re: RegExp, plain = true) => { for (const i of mons) for (const a of C[i].attacks) if (re.test(a.text) && (!plain || !C[i].abilities.length)) return [i, a] as [string, any]; throw new Error(`no card: ${re}`); };
const wall = ids.find(i => C[i].kind === "pokemon" && C[i].hp >= 180 && !C[i].abilities.length && C[i].type === "darkness")!;
test("text checks: healing, self damage, extra damage, protection, locks", () => {
  { const [id, a] = byText(/^This Pokémon also does \d+ damage to itself\.$/), s = setup([id, wall], [wall, wall]); attack(s.g, id, a.name); const m = s.g.side[s.p].act; assert.equal(m ? m.dmg : 0, m ? +/\d+/.exec(a.text)![0] : 0); }
  { const [id, a] = byText(/^Heal \d+ damage from this Pokémon\.$/), s = setup([id, wall], [wall, wall]); s.me.act!.dmg = 40; attack(s.g, id, a.name); assert.equal(s.me.act!.dmg, Math.max(0, 40 - +/\d+/.exec(a.text)![0])); }
  { const [id, a] = byText(/^This attack does \d+ more damage for each of your opponent's Benched Pokémon\.$/), s = setup([id, wall], [wall, "A1-001", "A1-001"]); attack(s.g, id, a.name); const e = s.g.events.filter(e => e.t === "attack").at(-1)!; assert.equal(e.damage, parseInt(a.damage) + 2 * +/\d+/.exec(a.text)![0] + (C[wall].weakness === C[id].type ? 20 : 0)); }
  { const [id, a] = byText(/^During your opponent's next turn, this Pokémon takes -\d+ damage from attacks\.$/), cut = +/-(\d+)/.exec(a.text)![1], [h, b] = [mons.find(i => C[i].attacks[0]?.damage === "50" && !C[i].attacks[0].text && !C[i].abilities.length && C[i].type !== C[id].weakness)!, 0], s = setup([id, wall], [h, wall]); attack(s.g, id, a.name); s.foe.act = s.foe.act ?? null; assert.equal(s.g.who, 1 - s.p); const before = s.me.act!.dmg; attack(s.g, h, C[h].attacks[b].name); assert.equal(s.me.act!.dmg - before, 50 - cut); }
  { const [id, a] = byText(/^During your opponent's next turn, the Defending Pokémon can't retreat\.$/), s = setup([id, wall], [wall, wall]); attack(s.g, id, a.name); refresh(s.g); assert.ok(!s.g.ask!.opts.some(o => o.k === "retreat")); go(s.g, "end"); go(s.g, "end"); refresh(s.g); assert.ok(s.g.ask!.opts.some(o => o.k === "retreat"), "wears off"); }
  { const [id, a] = byText(/^During your next turn, this Pokémon can't attack\.$/), s = setup([id, wall], [wall, wall]); attack(s.g, id, a.name); go(s.g, "end"); refresh(s.g); assert.equal(s.g.who, s.p); assert.ok(!s.g.ask!.opts.some(o => o.k.startsWith("attack"))); go(s.g, "end"); go(s.g, "end"); refresh(s.g); assert.ok(s.g.ask!.opts.some(o => o.k.startsWith("attack")), "wears off"); }
  { const [id, a] = byText(/^Your opponent can't use any Supporter cards/), s = setup([id, wall], [wall, wall]); attack(s.g, id, a.name); s.foe.hand = ["A1a-067", "P-A-004"]; refresh(s.g); assert.deepEqual(s.g.ask!.opts.filter(o => o.k.startsWith("play")).map(o => o.k), ["play:P-A-004"]); }
});
test("text checks: Trainers", () => {
  { const s = setup([wall, wall], [wall, wall], ["A1a-067"]); go(s.g, "play:A1a-067"); go(s.g, "end"); const i = C[wall].attacks.findIndex((a: any) => !a.text && a.damage); if (i >= 0) { go(s.g, `attack:${i}`); assert.equal(s.g.events.filter(e => e.t === "attack").at(-1)!.damage, parseInt(C[wall].attacks[i].damage) - 10 + (C[wall].weakness === C[wall].type ? 20 : 0)); } }
  { const s = setup([wall, wall], [wall, wall], ["A2-148"]); go(s.g, "tool:A2-148:active"); go(s.g, "end"); const i = C[wall].attacks.findIndex((a: any) => !a.text && a.damage); if (i >= 0) { go(s.g, `attack:${i}`); assert.equal(s.foe.act!.dmg, 20); } }
  { const s = setup(["A1-001", wall], [wall, wall], ["B2-154"]), h = C["A1-001"].hp; go(s.g, "play:B2-154"); assert.equal(s.g.maxHp(s.me.act!), h + 20); }
  { const s = setup([wall, wall], [wall, wall], ["P-A-006"]); go(s.g, "play:P-A-006"); assert.equal(s.foe.hand.length, 3); }
  { const s = setup([wall, wall], [wall, wall], ["A1-216"]); go(s.g, "bench:A1-216"); assert.equal(s.g.maxHp(s.me.bench[1]!), 40); go(s.g, "fossil:bench1"); assert.equal(s.me.bench[1], null); assert.ok(s.me.discard.includes("A1-216")); assert.equal(s.foe.pts, 0); }
});
