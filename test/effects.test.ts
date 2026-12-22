import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { Game, type P } from "../src/engine.ts"; import { botPick } from "../src/bot.ts"; import { Rng } from "../src/rng.ts"; import { boardAt } from "../src/replay.ts";
const read = (f: string) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8")), db = read("../data/cards.json"), fx = read("../data/effects.json").effects;
const seed = (i: number) => (i * 2654435761 >>> 0).toString(16).padStart(8, "0").repeat(4), C = db.cards as Record<string, any>, ids = Object.keys(C), by: Record<string, string[]> = {}; for (const i of ids) (by[C[i].name] ??= []).push(i);
const pre = (id: string, r: Rng): string[] => { const c = C[id]; if (!c.evolvesFrom) return [id]; const o = by[c.evolvesFrom]; return o ? [...pre(o[r.below(o.length)], r), id] : [id]; };
const trainers = ids.filter(i => C[i].kind !== "pokemon" && (fx[i] || C[i].trainer === "fossil")), mons = ids.filter(i => C[i].kind === "pokemon");
function check(g: Game, why: string) {
  const b = boardAt(g.events, 999); let all = 0;
  for (const p of [0, 1] as P[]) { const s = g.side[p], v = b.sides[p], ms = g.inPlay(p).map(x => x[1]);
all += s.deck.length + s.hand.length + s.discard.length + ms.reduce((k, m) => k + 1 + m.under.length + (m.tool ? 1 : 0) + (m.tool2 ? 1 : 0), 0) + (g.stadium?.p === p ? 1 : 0);
    assert.deepEqual([...v.hand].sort(), [...s.hand].sort(), why); assert.deepEqual([...v.discard].sort(), [...s.discard].sort(), why); assert.equal(v.points, s.pts, why);
    [s.act, ...s.bench].forEach((m, i) => { const w = i ? v.bench[i - 1] : v.active; if (!m || !w) return assert.equal(!!m, !!w, why); assert.deepEqual([w.card, w.damage, w.hp, [...w.energy].sort(), w.tool ?? null, w.status], [m.id, m.dmg, g.maxHp(m), [...m.en].sort(), m.tool, m.st], why); }); }
  assert.equal(all, 40 + g.made, `${why}: cards lost or copied`);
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
  g.words = null; const p = g.who, mk = (id: string) => ({ id, under: [], dmg: 0, en: Array(4).fill(0).flatMap(() => ["grass", "fire", "water", "lightning", "psychic", "fighting", "darkness", "metal"]), tool: null, st: [], since: 1, used: {}, fx: [], byAtk: false } as any);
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
  { const s = setup([wall, wall], [wall, wall], ["A1a-067"]); go(s.g, "play:A1a-067"); go(s.g, "end"); s.foe.act!.id = fist; go(s.g, "attack:0"); assert.equal(s.g.events.filter(e => e.t === "attack").at(-1)!.damage, punch - 10 + (C[wall].weakness === C[fist].type ? 20 : 0)); }
  { const s = setup([wall, wall], [wall, wall], ["A2-148"]); go(s.g, "tool:A2-148:active"); go(s.g, "end"); s.foe.act!.id = fist; go(s.g, "attack:0"); assert.equal(s.foe.act!.dmg, 20); }
  { const s = setup(["A1-001", wall], [wall, wall], ["B2-154"]), h = C["A1-001"].hp; go(s.g, "play:B2-154"); assert.equal(s.g.maxHp(s.me.act!), h + 20); }
  { const s = setup([wall, wall], [wall, wall], ["P-A-006"]); go(s.g, "play:P-A-006"); assert.equal(s.foe.hand.length, 3); }
  { const s = setup([wall, wall], [wall, wall], ["A1-216"]); go(s.g, "bench:A1-216"); assert.equal(s.g.maxHp(s.me.bench[1]!), 40); go(s.g, "fossil:bench1"); assert.equal(s.me.bench[1], null); assert.ok(s.me.discard.includes("A1-216")); assert.equal(s.foe.pts, 0); }
});
const fist = mons.find(i => C[i].stage === "basic" && C[i].hp >= 100 && !C[i].abilities.length && C[i].attacks.length === 1 && !C[i].attacks[0].text && +C[i].attacks[0].damage >= 50 && C[i].type !== C["A4-084"].weakness)!, punch = +C[fist].attacks[0].damage;
const pick = (g: Game, re: RegExp) => { const o = g.ask!.opts.find(o => re.test(o.k) || re.test(o.label)); assert.ok(o, `${re} not in ${g.ask!.opts.map(x => x.k + "/" + x.label)}`); g.answer(o!.k); };
const hits = (g: Game) => g.events.filter(e => e.t === "attack").at(-1)!.damage, B = "A1-001", big = wall, weakAdd = (id: string) => C[big].weakness === C[id].type ? 20 : 0;
const has = (g: Game, re: RegExp) => { refresh(g); return g.ask!.opts.some(o => re.test(o.k)); };
test("the last cards: Abilities", () => {
  { const s = setup(["A1a-006", B], [big]); s.me.act!.en = ["grass"]; assert.deepEqual(s.g.power(s.me.act!), ["grass", "grass"]); s.me.act!.en = ["grass", "grass"]; assert.ok(has(s.g, /^attack/)); s.me.act = { ...s.me.act!, id: big }; assert.equal(s.g.power(s.me.act!).length, 2); }
  { const s = setup(["A1a-046", B], [B, B]), ivy = by["Ivysaur"][0]; go(s.g, "end"); s.foe.hand = [ivy]; assert.ok(!has(s.g, new RegExp(`evolve:${ivy}:active`))); assert.ok(has(s.g, new RegExp(`evolve:${ivy}:bench0`))); }
  { const s = setup([big, "A2-072", B], [big]); s.me.act!.dmg = 50; go(s.g, "ability:bench0"); assert.equal(s.me.act!.dmg, 0); assert.equal(s.me.bench[0]!.dmg, 50); }
  { const s = setup(["A4-084", "A4-085", big], [big]), i = s.g.attacksOf(s.me.act!).findIndex(z => z[1].name === "Hidden Power"); go(s.g, `attack:${i}`); assert.equal(hits(s.g), 30 + weakAdd("A4-084")); s.me.act!.dmg = -200; s.foe.act!.id = fist; go(s.g, "attack:0"); assert.equal(s.me.act!.dmg + 200, punch - 10); }
  { const s = setup([big], ["B1-081", B], []); s.me.cur = "fire"; go(s.g, "energy:active"); assert.equal(s.me.act!.dmg, 20); }
  { const s = setup([big, "B1-120"], [big]); s.foe.act!.tool = "A2-148"; go(s.g, "ability:bench0"); assert.equal(s.foe.act!.tool, null); assert.equal(s.me.bench[0], null); assert.equal(s.foe.pts, 0); }
  { const s = setup(["P-B-079", big], [big]); s.me.act!.id = "A1-002"; s.me.act!.under = ["A1-001"]; s.me.bench[0]!.id = "P-B-079"; assert.equal(s.g.attacksOf(s.me.act!).length, C["A1-002"].attacks.length + C["A1-001"].attacks.length); go(s.g, `attack:${C["A1-002"].attacks.length}`); assert.equal(s.g.events.filter(e => e.t === "attack").at(-1)!.name, C["A1-001"].attacks[0].name); }
  { const s = setup(["B3-051", B], ["B3-051", B]); assert.deepEqual(new Set(s.g.types(s.me.act!)), new Set(["water", "fighting"])); }
  { const s = setup([big, "B3-073"], [big]); s.me.act!.dmg = 50; go(s.g, "ability:bench0"); assert.equal(s.me.act!.dmg, 20); assert.equal(s.me.bench[0]!.dmg, 30); }
  { const s = setup(["B4-115", B], [big], ["A2-148", "A2-147"]); go(s.g, "tool:A2-148:active"); go(s.g, "tool:A2-147:active"); assert.deepEqual([s.me.act!.tool, s.me.act!.tool2], ["A2-148", "A2-147"]); assert.equal(s.g.maxHp(s.me.act!), C["B4-115"].hp + 20); assert.ok(!has(s.g, /^tool/)); }
  { const s = setup([big, "C1-015"], [big]); go(s.g, "ability:bench0"); assert.deepEqual(s.me.hand, ["C1-119"]); }
  { const s = setup([big, "B3a-027"], [big]); s.me.act!.id = "B3a-027"; s.me.act!.en = ["psychic"]; assert.ok(!has(s.g, /^attack/), "only Colorless is cut"); }
  { const s = setup(["B2-097", B], ["A1-089", "A2a-013"]), basic = ids.find(i => C[i].stage === "basic" && C[i].abilities?.some((z: any) => /^This Pokémon takes -20/.test(z.text)))!; const d: any = { name: "x", cards: [["B2-097", 1], [B, 19]], energy: ["fire"] }, g = new Game(db, fx, [d, d], seed(4)); g.words = null; const mk = (id: string) => ({ ...s.me.act!, id, fx: [], st: [] }); g.side[0].act = mk("B2-097"); g.side[1].act = mk(basic); assert.equal((g as any).ability(g.side[1].act).length, 0); g.side[0].act = mk(B); assert.ok((g as any).ability(g.side[1].act).length > 0); }
});
test("the last cards: attacks", () => {
  const run = (id: string, name: string, f?: (s: any) => void, foe = [big, big]) => { const s = setup([id, B, B], foe); f?.(s); attack(s.g, id, name); return s; };
  { const s = run("A3-084", "Energy Arrow", s => { s.foe.act.en = ["fire", "fire", "fire"]; }); pick(s.g, new RegExp(`^${1 - s.p}:active`)); assert.equal(hits(s.g), 60 + weakAdd("A3-084")); }
  { const s = run("A4-045", "Wild Swing", s => { for (const m of s.me.bench) if (m) m.id = "A1-053"; }); pick(s.g, /bench/); pick(s.g, /bench/); while (s.g.ask!.kind === "mon") pick(s.g, /^done/); assert.equal(hits(s.g), 100 + weakAdd("A4-045")); assert.equal(s.me.bench.filter(Boolean).length, 0); }
  { const s = setup(["A4a-031", B], [big]); s.me.act!.en = ["lightning"]; assert.ok(!has(s.g, /^attack/)); s.me.act!.dmg = 10; assert.ok(has(s.g, /^attack/)); }
  { const foe = mons.find(i => C[i].weakness === "fighting" && C[i].hp >= 100 && !C[i].abilities.length)!, s = run("B1-124", "Quick Straight", undefined, [foe, big]); assert.equal(hits(s.g), 50); }
  { const s = run("B1-134", "Wild Spin", undefined, [big, big, big]); assert.equal(s.foe.bench[0]!.dmg, 20); go(s.g, "end"); attack(s.g, "B1-134", "Wild Spin"); assert.equal(s.foe.bench[0]!.dmg, 60); go(s.g, "end"); }
  { const s = run("B2-127", "Double-Punching Family", s => { s.foe.act.id = B; }); assert.equal(s.foe.discard.filter((z: string) => z === B).length >= 1, true); while (s.g.ask && s.g.ask.kind === "mon") s.g.answer(s.g.ask.opts[0].k); const m = s.foe.act!; assert.equal(m.id, big); assert.equal(m.dmg, 40 + weakAdd("B2-127")); assert.equal(s.me.pts, 1); }
  { const s = run("B2b-046", "Enormous Explosion"); assert.equal(s.foe.bench[0]?.dmg, 50); assert.equal(s.me.bench.some(m => m && m.dmg === 0), false); }
  { const s = run("B4-120", "Mega Burst", s => { s.me.act.en = ["fire", "fire", "lightning", "water"]; }); assert.equal(hits(s.g), 150 + weakAdd("B4-120")); assert.deepEqual(s.me.act!.en, ["water"]); }
  { const s = run("C1-062", "Psycho Boost", s => { s.foe.act.dmg = -300; }); go(s.g, "end"); attack(s.g, "C1-062", "Psycho Boost"); assert.equal(hits(s.g), 50 + weakAdd("C1-062")); }
  { const s = run("C2-049", "Poltergeist", s => { s.foe.hand = ["P-A-001", "A2-148", B]; }); assert.equal(hits(s.g), 80 + weakAdd("C2-049")); }
  { const s = run("C1-008", "Honey Rush", s => { s.me.hand = ["C1-119", "C1-119", B]; }); assert.equal(hits(s.g), 100 + weakAdd("C1-008")); }
  { const s = run("B4-077", "Mischievous Ring", s => { s.foe.act.tool = "A2-148"; s.foe.bench[0].tool = "A2-147"; }); assert.ok(!s.foe.act!.tool && !s.foe.bench[0]!.tool && s.foe.deck.includes("A2-148") && s.foe.deck.includes("A2-147")); assert.equal(s.me.act!.dmg, 0); }
  { const s = run("B2-117", "Snapping Trap"); go(s.g, "retreat"); while (s.g.ask!.kind !== "turn") s.g.answer(s.g.ask!.opts[0].k); assert.equal(s.foe.act!.dmg, 40); }
  { const s = run("B1-114", "Stellar Cradle"); s.foe.cur = "fire"; go(s.g, "energy:active"); assert.ok(s.foe.act!.st.includes("asleep")); }
  { const s = run("P-B-060", "Dark Vengeance"); assert.equal(hits(s.g), 40 + weakAdd("P-B-060")); }
  { const s = run("C1-066", "Wings of the Moone", s => { s.me.act.en = ["psychic", "psychic", "fire"]; }); while (s.g.ask!.kind === "mon") s.g.answer(s.g.ask!.opts[0].k); assert.equal(s.me.act!.en.length, 0); }
});
test("the last cards: Trainers", () => {
  const play = (id: string, me: string[], foe: string[], f?: (s: any) => void) => { const s = setup(me, foe, [id]); f?.(s); go(s.g, `play:${id}`); return s; };
  { const s = play("A3b-066", ["B3a-020", B], [big]); pick(s.g, /Heal 20|\+10/); assert.equal(s.g.ask!.kind, "turn"); }
  { const s = play("A4-161", [mons.find(i => C[i].type === "fighting" && C[i].stage === "basic")!, B], [big]); assert.ok(s.g.ask); }
  { const s = play("B1-222", [ids.find(i => C[i].name === "Hariyama")!, B], [big]); go(s.g, "end"); s.me.act!.dmg = s.g.maxHp(s.me.act!) - 10; s.foe.act!.id = fist; go(s.g, "attack:0"); assert.equal(s.g.maxHp(s.me.act!) - s.me.act!.dmg, 10); }
  { const s = play("B3b-066", [big], [big], s => { s.foe.act.tool = "A2-148"; s.me.act.tool = "A2-147"; }); assert.deepEqual([s.me.hand, s.foe.hand.includes("A2-148")], [["A2-147"], true]); }
  { const s = play("B4a-067", [big], [big], s => { s.foe.discard = ["P-A-001", "A2-148"]; }); assert.deepEqual(s.me.hand, ["P-A-001"]); }
  { const s = play("B4a-071", [big], [big], s => { s.foe.hand = [B, "A1-033"]; }); pick(s.g, /^hand0/); if (s.g.ask!.kind === "card") pick(s.g, /^done/); assert.equal(s.foe.bench[0]!.id, B); }
  { const s = play("B4-150", [mons.find(i => C[i].attacks.some((a: any) => a.name === "Psychic"))!, B], [big, big], s => { s.foe.act.en = []; s.foe.bench[0].en = ["fire", "water"]; }); assert.equal(s.foe.act!.en.length, 1); }
  { const s = play("B2b-067", [ids.find(i => C[i].name === "Haxorus")!, B], [B, B]); s.foe.act!.dmg = C[B].hp - 10; const a = C[s.me.act!.id].attacks.find((a: any) => a.damage)!; attack(s.g, s.me.act!.id, a.name); assert.equal(s.me.pts, 2); }
  { const s = play("B3-155", ["A1-033", B], [B, B]), h = mons.find(i => C[i].weakness === "fire" && C[i].hp >= 140 && !C[i].abilities.length)!; s.foe.act!.id = h; attack(s.g, "A1-033", C["A1-033"].attacks[0].name); assert.equal(hits(s.g), parseInt(C["A1-033"].attacks[0].damage) * 2); }
  { const s = setup([B, big], [big], ["A4-155"]); go(s.g, "tool:A4-155:active"); go(s.g, "end"); s.me.act!.dmg = C[B].hp - 10; s.foe.act!.id = fist; go(s.g, "attack:0"); assert.ok(s.me.hand.includes(B)); assert.ok(s.me.discard.includes("A4-155")); assert.equal(s.foe.pts, 1); }
  { const s = setup([big, B], [big], ["C2-084"]); go(s.g, "tool:C2-084:active"); go(s.g, "end"); go(s.g, "end"); assert.equal(s.me.act!.tool, null); }
});
test("Alolan Muk also hides Abilities from attacks that look for one", () => {
  const s = setup(["B4-090", B], ["A1-089", "A2a-013"]), basic = mons.find(i => C[i].stage === "basic" && C[i].abilities.length && C[i].hp >= 120 && !C[i].abilities.some((z: any) => /damage/.test(z.text)) && C[i].weakness !== "fighting")!; const t = (muk: boolean) => { const s = setup([big, muk ? "B2-097" : B], [basic]); return (s.g as any).abled(s.foe.act); };
  assert.equal(t(false), true); const g = setup([big], [basic]).g as any; g.mutes = true; g.side[g.who].bench[0] = { ...g.side[g.who].act, id: "B2-097", fx: [] }; assert.equal(g.abled(g.side[1 - g.who].act), false);
});
