import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { Rng, commit, newSeed } from "../src/rng.ts";
import { checkDeck, decodeDeck, encodeDeck, fromText, toText, SETS, type Deck } from "../src/deck.ts";
import { boardAt, lastTurn, redact, toBattleLog, type Ev, type Replay } from "../src/replay.ts";
const read = (f: string) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const db = JSON.parse(read("../data/cards.json"));
const SEED = "00112233445566778899aabbccddeeff";
const deck: Deck = { name: "Test", energy: ["lightning"], cards: [["A1-094",2],["A1-096",2],["P-A-007",2],["A1-033",2],["A1-129",2],["A1-001",2],["A1-053",2],["P-A-005",2],["A1-219",2],["A1-223",2]] };

test("rng: same seed, same game; fair coin", () => {
  const a = new Rng(SEED), b = new Rng(SEED);
  assert.deepEqual(a.shuffle([...Array(20).keys()]), b.shuffle([...Array(20).keys()]));
  let h = 0; for (let i = 0; i < 100000; i++) if (a.coin() === "heads") h++;
  assert.ok(Math.abs(h - 50000) < 800, String(h));
  const n = [0,0,0]; for (let i = 0; i < 90000; i++) n[a.below(3)]++;
  assert.ok(n.every(x => Math.abs(x - 30000) < 700), String(n));
  assert.match(newSeed(), /^[0-9a-f]{32}$/);
});
test("commit changes with the seed", async () => assert.notEqual(await commit(SEED, "x"), await commit(SEED.replace("00", "01"), "x")));
test("deck: every set has a link number; code and text round-trip", () => {
  assert.deepEqual(db.sets.map((s: any) => s.id).filter((s: string) => !SETS.includes(s)), []);
  assert.deepEqual(checkDeck(deck, db), []);
  const back = decodeDeck(encodeDeck(deck));
  assert.deepEqual(new Map(back.cards), new Map(deck.cards)); assert.deepEqual(back.energy, deck.energy);
  assert.deepEqual(fromText(toText(deck, db)).cards, deck.cards);
  assert.ok(checkDeck({ ...deck, cards: [["A1-094", 3]] }, db).length >= 2);
  // two different prints of one name still share the 2-copy limit
  const same = Object.keys(db.prints).filter(p => db.cards[db.prints[p].card].name === "Pikachu ex").slice(0, 2);
  assert.ok(checkDeck({ ...deck, cards: [[same[0], 2], [same[1], 1]] }, db).some(m => m.includes("Only 2 copies")));
  assert.throws(() => decodeDeck("1!!")); 
});
// A demo battle log + the damage events its format leaves out
const events: Ev[] = [];
for (const line of read("./demo.battlelog.jsonl").split("\n")) {
  if (!line.trim() || line[0] === "#") continue;
  const e = JSON.parse(line); events.push(e);
  if (e.t === "attack") events.push({ t: "damage", p: e.p === 1 ? 2 : 1, target: "active", amount: e.damage });
}
test("replay: open any turn", () => {
  assert.equal(lastTurn(events), 8);
  const t3 = boardAt(events, 3);
  assert.equal(t3.turn, 3); assert.equal(t3.sides[0].points, 1); assert.equal(t3.sides[1].active!.card, "A1-129");
  assert.deepEqual(boardAt(events, 2).sides[0].active!.energy, ["lightning"]);
  assert.equal(boardAt(events, 4).sides[0].active!.damage, 50);
  assert.equal(boardAt(events, 99).winner, 2); assert.equal(boardAt(events, 0).turn, 0);
});
test("replay: hidden cards stay hidden, and it exports a battle log", () => {
  assert.ok(!JSON.stringify(events.map(e => redact(e, 1)).filter(e => e.p === 2 && ["hand", "draw"].includes(e.t))).includes("A1-"));
  const log = toBattleLog({ events } as Replay).trim().split("\n");
  assert.equal(log.length, events.filter(e => e.t !== "damage").length);
});
