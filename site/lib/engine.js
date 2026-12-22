// Built from src/engine.ts by tools/build_site.mjs. Edit that file instead.
// Turnmark rules engine. A game is a generator: it stops at each decision and is answered with one
// of the options it offers. Same decks + same seed + same answers = same game, on every machine.
import { Rng } from "./rng.js";
                                                
                                             

export const ENGINE = "0.4.0";
                      
                                                                                                                                                                                                                 
                                                                                                                                                                                                                    
                                                                                                                      
                                                                      
                                                                                        
                                                                                    
                                          
class Over extends Error {}
const WH          = ["active", "bench0", "bench1", "bench2"];
const TURN_LIMIT = 30, HAND_LIMIT = 10;
const cap = (s        ) => s ? s[0].toUpperCase() + s.slice(1) : s;

export class Game {
  side              ; stadium                              = null; turn = 0; who    = 0; first    = 0;
  events       = []; answers           = []; ask             = null; winner                   = null; why = "";
          rng     ;         run   ;         flags = { energy: false, supporter: false, retreat: false, stadium: false, less: 0, boost: []                                                };
          itemLock = [-1, -1];         depth = 0;
  db          ; fx                        ; decks              ; seed        ;
  constructor(db          , fx                        , decks              , seed        , names                   = ["Player 1", "Player 2"]) {
    this.db = db; this.fx = fx; this.decks = decks; this.seed = seed; this.rng = new Rng(seed);
    this.side = decks.map((d, i) => ({ name: names[i], deck: this.rng.shuffle(d.cards.flatMap(([c, n]) => Array(n).fill(c))), hand: [], discard: [], energyOut: [], act: null, bench: [null, null, null], pts: 0, types: d.energy, cur: null, next: "" }))                           ;
    this.run = this.main(); this.advance();
  }
  answer(k        )       {
    const o = this.ask?.opts.find(x => x.k === k); if (!o) throw new Error(`"${k}" isn't allowed now`);
    this.answers.push(k); this.advance(o);
  }
          advance(o      )       {
    try { const r = this.run.next(o       ); this.ask = r.done ? null : r.value; }
    catch (e) { if (!(e instanceof Over)) throw e; this.ask = null; }
  }
  static replay(db          , fx                        , decks              , seed        , answers          , names                   )       {
    const g = new Game(db, fx, decks, seed, names); for (const a of answers) g.answer(a); return g;
  }

  // ---------- looking things up
  card(id        ) { return this.db.cards[this.db.prints[id].card]; }
  script(id        )         { return this.fx[this.db.prints[id].card] ?? []; }
  mon(p   , w       )             { return w === "active" ? this.side[p].act : this.side[p].bench[Number(w[5])]; }
          put(p   , w       , m            ) { if (w === "active") this.side[p].act = m; else this.side[p].bench[Number(w[5])] = m; }
  inPlay(p   )                 { return WH.map(w => [w, this.mon(p, w)]                ).filter(x => x[1]); }
          find(m     )                    { for (const p of [0, 1]       ) for (const [w, x] of this.inPlay(p)) if (x === m) return [p, w]; return null; }
          block(n      )         { return n?.[0] === "block" ? n[1] : []; }
          part(id        , kind        , name         )                { const s = this.script(id).find(x => x.name === kind && (!name || x.args [0][1] === name)); return s ? this.block(s.args [s.args .length - 1]) : null; }
          ability(m     )         { const a = this.card(m.id).abilities?.[0]; return a ? this.part(m.id, "ability", a.name) ?? [] : []; }
  /** Every always-on script line in play: abilities, Tools, the Stadium. */
  ;       *passives(p          )                                                {
    for (const q of [0, 1]       ) { if (p !== null && q !== p) continue;
      for (const [, m] of this.inPlay(q)) { for (const s of this.ability(m)) yield [s, q, m, m.id]; if (m.tool) for (const s of this.script(m.tool)) yield [s, q, m, m.tool]; } }
    if (this.stadium) for (const s of this.script(this.stadium.id)) yield [s, this.stadium.p, undefined, this.stadium.id];
  }
  maxHp(m     )         { let h = this.card(m.id).hp; if (m.tool) for (const s of this.script(m.tool)) if (s.name === "hpBonus") h += this.num(s.args [0], { p: 0, v: {} }); return h; }
  retreatCost(p   )         {
    const m = this.side[p].act ; let c = this.card(m.id).retreat - (p === this.who ? this.flags.less : 0);
    if (m.tool) for (const s of this.script(m.tool)) if (s.name === "retreatLess" && this.match(s, m, p)) c -= this.num(s.args [0], { p, v: {} });
    for (const [w, b] of this.inPlay(p)) if (w !== "active") for (const s of this.ability(b)) if (s.name === "activeRetreatLess" && this.match(s, m, p)) c -= this.num(s.args [0], { p, v: {} });
    return Math.max(0, c);
  }
  canPay(m     , cost          )          { const e = [...m.en]; for (const t of cost) if (t !== "colorless") { const i = e.indexOf(t); if (i < 0) return false; e.splice(i, 1); } return m.en.length >= cost.length; }
  /** Cards whose text the engine doesn't run yet. */
  missing(id        )          {
    const c = this.card(id), s = this.script(id); if (c.kind !== "pokemon") return !s.length;
    return c.abilities.some((a     ) => !this.part(id, "ability", a.name)) || c.attacks.some((a     ) => a.text && !this.part(id, "move", a.name));
  }

  // ---------- the script language
          match(s      , m     , p   )          {
    const k = s.kw ?? {}; if (k.type && !this.isType(m, k.type[1])) return false;
    return !k.where || !!this.val(k.where, { p, self: m, v: { subj: m } });
  }
          isType(m     , t        ) { const c = this.card(m.id); return c.type === t.toLowerCase() || c.type2 === t.toLowerCase(); }
          num(n      , x     )         { return Number(this.val(n, x)); }
          val(n      , x     )      {
    switch (n[0]) {
      case "num": case "str": return n[1];
      case "not": return !this.val(n[1], x);
      case "bin": { const a = this.val(n[2], x); if (n[1] === "&&") return a && this.val(n[3], x); if (n[1] === "||") return a || this.val(n[3], x); const b = this.val(n[3], x);
        return ({ "+": a + b, "-": a - b, "*": a * b, "/": Math.floor(a / b), "==": a === b, "!=": a !== b, "<": a < b, "<=": a <= b, ">": a > b, ">=": a >= b }       )[n[1]]; }
      case "name": return this.name(n[1], x);
      case "call": return this.call(n[1], n[2], x);
    }
    throw new Error(`bad script value ${JSON.stringify(n)}`);
  }
          name(k        , x     )      {
    const me = this.side[x.p], op = this.side[1 - x.p], self = x.self, m                  = x.v.subj, id         = m ? m.id : x.v.card, c = id ? this.card(id) : null;
    switch (k) {
      case "isBasic": return c.kind === "pokemon" && c.stage === "basic"; case "isStage1": return c.stage === "stage1"; case "isStage2": return c.stage === "stage2";
      case "isEx": return !!c.ex; case "isSupporter": return c.trainer === "supporter"; case "isFuture": return /^(Iron |Miraidon)/.test(c.name);
      case "damaged": return m .dmg > 0; case "hasCondition": return m .st.length > 0; case "isActive": return me.act === m || op.act === m;
      case "deckSize": return me.deck.length; case "handSize": return me.hand.length; case "oppHandSize": return op.hand.length;
      case "benchSize": return me.bench.filter(Boolean).length; case "oppBenchSize": return op.bench.filter(Boolean).length; case "allBenchSize": return [...me.bench, ...op.bench].filter(Boolean).length;
      case "countInPlay": return this.inPlay(x.p).length; case "selfIsActive": return !!self && me.act === self; case "myFirstTurn": return this.turn === (x.p === this.first ? 1 : 2);
      case "oppActiveIsEx": return !!op.act && this.card(op.act.id).ex; case "oppActiveAsleep": return !!op.act?.st.includes("asleep");
      case "hasZoneEnergy": return !!this.side[this.who].cur && !this.flags.energy; case "toolsOrStadium": return this.gear().length;
    }
    if (k in x.v) return x.v[k];
    throw new Error(`script word "${k}" isn't known`);
  }
          call(f        , a        , x     )      {
    const s = () => this.val(a[0], x)          , me = this.side[x.p], op = (1 - x.p)     ;
    const count = (p   ) => this.inPlay(p).filter(([, m]) => this.val(a[0], { ...x, v: { ...x.v, subj: m } })).length;
    const sub = x.v.subj ? this.card(x.v.subj.id) : x.v.card ? this.card(x.v.card) : null;
    switch (f) {
      case "heads": { const n = this.num(a[0], x), r = Array.from({ length: n }, () => this.rng.coin()); this.emit({ t: "coin", p: x.p + 1, results: r }); return r.filter(z => z === "heads").length; }
      case "ifElse": return this.val(a[0], x) ? this.val(a[1], x) : this.val(a[2], x);
      case "typeIs": return sub.type === s().toLowerCase() || sub.type2 === s().toLowerCase(); case "nameIs": return sub.name === s();
      case "countInPlayWhere": return count(x.p); case "countOppWhere": return count(op);
      case "energyOnSelf": return x.self .en.filter(e => e === s().toLowerCase()).length;
      case "extraEnergy": { const t = s().toLowerCase(), cost           = x.v.cost; return Math.max(0, Math.min(x.self .en.filter(e => e === t).length - cost.filter(c => c === t).length, x.self .en.length - cost.length)); }
      case "energyInDiscard": return me.energyOut.filter(e => e === s().toLowerCase()).length;
      case "benchEnergy": { const ts = s().toLowerCase().split("|"); return me.act ? me.bench.reduce((n, m) => n + (m ? m.en.filter(e => ts.includes(e)).length : 0), 0) : 0; }
      case "activeNameIs": return !!me.act && this.card(me.act.id).name === s(); case "activeIsType": return !!me.act && this.isType(me.act, s()); case "selfIsType": return this.isType(x.self , s());
    }
    throw new Error(`script function "${f}" isn't known`);
  }
          gear()                                               {
    const o        = []; for (const p of [0, 1]       ) for (const [w, m] of this.inPlay(p)) if (m.tool) o.push({ k: `tool:${p}:${w}`, p, w, id: m.tool });
    if (this.stadium) o.push({ k: "stadium", p: this.stadium.p, id: this.stadium.id }); return o;
  }
          emit(e    ) { this.events.push(e); }
  ;       *choose(p   , kind        , prompt        , opts       )         { return opts.length === 1 && kind !== "turn" && kind !== "may" ? opts[0] : yield { p, kind, prompt, opts }; }
  ;       *pickMon(by   , prompt        , list              )                       {
    if (!list.length) return null;
    const o = yield* this.choose(by, "mon", prompt, list.map(([p, w]) => ({ k: `${p}:${w}`, label: this.card(this.mon(p, w) .id).name, do: "pick", at: [p, w]               }))); return o.at ;
  }
  ;       *may(p   , prompt        )             { return (yield* this.choose(p, "may", prompt, [{ k: "yes", label: "Yes", do: "yes" }, { k: "no", label: "No", do: "no" }])).k === "yes"; }

  *exec(body        , x     )    {
    for (const s of body) {
      const a = s.args ?? [], k = s.kw ?? {}, p = x.p, o = (1 - p)     , me = this.side[p], op = this.side[o], n = (i = 0, d = 1) => a[i] ? this.num(a[i], x) : d;
      const type = k.energyType ? (k.energyType[1]          ).toLowerCase() : "", from = k.from?.[1], to = k.to?.[1];
      const where = (q   , bench = false) => this.inPlay(q).filter(([w, m]) => (!bench || w !== "active") && (!k.where || this.val(k.where, { ...x, v: { ...x.v, subj: m } }))).map(([w]) => [q, w]              );
      switch (s.name) {
        case "if": if (this.val(a[0], x)) yield* this.exec(this.block(a[1]), x); break;
        case "damage": if (op.act) this.hit(x, o, "active", n()); break;
        case "damageChosen": { const t = yield* this.pickMon(p, `Choose a Pokémon to take ${n()} damage`, where(o, from === "OPP_BENCH")); if (t) this.hit(x, t[0], t[1], n()); break; }
        case "damageOppActive": if (op.act) this.hurt(o, "active", n()); break;
        case "damageSelf": { const f = this.find(x.self ); if (f) this.hurt(f[0], f[1], n()); break; }
        case "discardEnergy": { const m = x.self , w = this.find(m); if (!w) break; const all = a[0][1] === "ALL"; let c = all ? m.en.length : n();
          while (c-- > 0) { const i = type ? m.en.indexOf(type) : m.en.length - 1; if (i < 0) break; this.dropEnergy(w[0], w[1], m.en[i]); } break; }
        case "draw": this.draw(p, n()); break;
        case "drawUntil": { const q = x.v.turnOf ?? p; this.draw(q, n() - this.side[q].hand.length); break; }
        case "healPick": { const t = yield* this.pickMon(p, `Choose a Pokémon to heal ${n()}`, this.inPlay(p).filter(([, m]) => m.dmg > 0 || (k.cure && m.st.length)).map(([w]) => [p, w])); if (t) { this.heal(t[0], t[1], n()); if (k.cure) this.status(t[0], t[1], []); } break; }
        case "healActive": x.v.healed = this.heal(p, "active", n()); break;
        case "applyStatus": if (op.act) { const st = (a[0][1]          ).toLowerCase(), rot = ["asleep", "confused", "paralyzed"]; this.status(o, "active", [...op.act.st.filter(z => z !== st && !(rot.includes(st) && rot.includes(z))), st]); } break;
        case "addEffect": if (op.act) op.act.fx.push({ t: a[0][1], until: this.turn + n(9, 1) }); break;
        case "itemLock": this.itemLock[o] = this.turn + 1; break;
        case "turnBoost": this.flags.boost.push({ n: n(), type: k.type?.[1], vs: k.vs?.[1] }); break;
        case "turnRetreatLess": this.flags.less += n(); break;
        case "oppSwitch": { const t = yield* this.pickMon(o, "Choose your new Active Pokémon", where(o, true)); if (t) this.swap(o, t[1]); break; }
        case "gustWhere": { const t = yield* this.pickMon(p, "Choose which Pokémon to bring up", where(o, true)); if (t) this.swap(o, t[1]); break; }
        case "attachFromZone": { const f = to === "ACTIVE" ? (me.act ? [p, "active"]               : null) : this.find(x.self ); if (f) for (let i = 0; i < n(); i++) yield* this.zoneEnergy(f[0], f[1], type); break; }
        case "attachFromDiscard": for (let i = 0; i < n(); i++) { const j = me.energyOut.indexOf(type); if (j < 0 || !me.act) break; me.energyOut.splice(j, 1); me.act.en.push(type); this.emit({ t: "energy", p: p + 1, target: "active", type }); } break;
        case "moveEnergy": { const ts = type.split("|"), os        = this.inPlay(p).filter(([w]) => w !== "active").flatMap(([w, m]) => [...new Set(m.en.filter(e => ts.includes(e)))].map(e => ({ k: `${w}:${e}`, label: `${cap(e)} from ${this.card(m.id).name}`, do: "pick", at: [p, w]               })));
          if (os.length) { const c = yield* this.choose(p, "energy", "Choose Energy to move to your Active Pokémon", os); this.moveEnergy(p, c.at [1], "active", c.k.split(":")[1]); } break; }
        case "moveAllEnergyToSelf": { const f = this.find(x.self ); if (f) for (const [w, m] of this.inPlay(p)) if (m !== x.self) for (const e of [...m.en]) this.moveEnergy(p, w, f[1], e); break; }
        case "switchSelfIn": { const f = this.find(x.self ); if (f && f[1] !== "active") this.swap(p, f[1]); break; }
        case "takeRandom": { const c = this.rng.shuffle(me.deck.map((_, i) => i).filter(i => !k.where || this.val(k.where, { ...x, v: { ...x.v, card: me.deck[i] } }))).slice(0, n()); for (const i of c.sort((q, r) => r - q)) if (me.hand.length < HAND_LIMIT) { const [z] = me.deck.splice(i, 1); me.hand.push(z); this.emit({ t: "draw", p: p + 1, card: z }); } this.rng.shuffle(me.deck); break; }
        case "lookTop": { const top = me.deck.slice(0, n()); if (!top.length) break; const c = yield* this.choose(p, "card", "Choose a card to keep", top.map((z, i) => ({ k: `top${i}`, label: this.card(z).name, do: "pick", card: z, n: i }))); const i = c.n ; me.deck.splice(i, 1); me.hand.push(top[i]); this.emit({ t: "draw", p: p + 1, card: top[i] }); this.rng.shuffle(me.deck); break; }
        case "shuffleHandDraw": { const c = n(); me.deck.push(...me.hand.splice(0)); this.rng.shuffle(me.deck); this.emit({ t: "hand", p: p + 1, cards: [] }); this.draw(p, c); break; }
        case "oppHandDiscard": { this.emit({ t: "reveal", p: o + 1, cards: [...op.hand] }); const c = op.hand.map((z, i) => ({ z, i })).filter(({ z }) => this.val(k.where, { ...x, v: { ...x.v, card: z } })); if (!c.length) break;
          const q = yield* this.choose(p, "card", "Choose a card to discard from their hand", c.map(({ z, i }) => ({ k: `hand${i}`, label: this.card(z).name, do: "pick", card: z, n: i }))); const [z] = op.hand.splice(q.n , 1); op.discard.push(z); this.emit({ t: "discard", p: o + 1, card: z }); break; }
        case "scoopUp": case "shuffleIntoDeck": { const t = yield* this.pickMon(p, "Choose a Pokémon", where(p)); if (!t) break; const m = this.mon(...t) , back = s.name === "scoopUp", all = [...m.under, m.id];
          this.lose(p, t[1]); (back ? me.hand : me.deck).push(...all); this.emit({ t: back ? "to_hand" : "to_deck", p: p + 1, target: t[1] }); if (!back) this.rng.shuffle(me.deck); break; }
        case "returnThis": { const i = me.discard.lastIndexOf(x.id ); if (i >= 0) { me.discard.splice(i, 1); me.hand.push(x.id ); this.emit({ t: "recover", p: p + 1, card: x.id }); } break; }
        case "rareCandy": { const c = this.candy(p); const q = yield* this.choose(p, "mon", "Choose a Pokémon to evolve", c); me.hand.splice(me.hand.indexOf(q.card ), 1); yield* this.evolve(p, q.at [1], q.card ); break; }
        case "skipZoneEnergy": me.cur = me.next; me.next = this.pickEnergy(p); this.emit({ t: "zone", p: p + 1, now: me.cur, next: me.next }); break;
        case "discardToolOrStadium": { const g = this.gear(), q = yield* this.choose(p, "gear", "Choose what to discard", g.map(z => ({ k: z.k, label: this.card(z.id).name, do: "pick", card: z.id, at: z.w ? [z.p, z.w]               : undefined }))), z = g.find(y => y.k === q.k) ;
          if (z.w) { const m = this.mon(z.p, z.w) ; m.tool = null; this.side[z.p].discard.push(z.id); this.emit({ t: "tool_off", p: z.p + 1, target: z.w, hp: this.maxHp(m) }); } else this.dropStadium(); break; }
        default: throw new Error(`script line "${s.name}" isn't known`);
      }
    }
  }

  // ---------- things that happen
          draw(p   , n        ) { const s = this.side[p]; while (n-- > 0 && s.deck.length && s.hand.length < HAND_LIMIT) { const c = s.deck.shift() ; s.hand.push(c); this.emit({ t: "draw", p: p + 1, card: c }); } }
          heal(p   , w       , n        )         { const m = this.mon(p, w); if (!m) return 0; const h = Math.min(n, m.dmg); m.dmg -= h; if (h) this.emit({ t: "heal", p: p + 1, target: w, amount: h }); return h; }
          status(p   , w       , now          ) { const m = this.mon(p, w) ; if (m.st.join() === now.join()) return; m.st = now; this.emit({ t: "status", p: p + 1, target: w, now: [...now] }); }
          hurt(p   , w       , n        , atk = false) { const m = this.mon(p, w); if (!m || n <= 0) return; m.dmg += n; m.byAtk = atk; this.emit({ t: "damage", p: p + 1, target: w, amount: n }); }
  /** Attack damage: boosts and Weakness only count against the Active Pokémon. Outside an attack it is plain damage. */
          hit(x     , p   , w       , n        ) {
    if (n <= 0) return; const t = this.mon(p, w) ;
    if (x.atk && w === "active" && p !== x.p) {
      const ex = this.card(t.id).ex, fit = (type         , vs         ) => (!type || this.isType(x.self , type)) && (vs !== "ex" || ex);
      for (const b of this.flags.boost) if (fit(b.type, b.vs)) n += b.n;
      for (const [s, q, m] of this.passives(null)) if (s.name === "boostDamage" && (!m || q === x.p) && this.match(s, x.self , x.p) && fit(undefined, s.kw?.vs?.[1])) n += this.num(s.args [0], x);
      const c = this.card(x.self .id), weak = this.card(t.id).weakness; if (weak && (c.type === weak || c.type2 === weak)) n += 20;
    }
    this.hurt(p, w, n, x.atk);
  }
          dropEnergy(p   , w       , e        ) { const m = this.mon(p, w) ; m.en.splice(m.en.indexOf(e), 1); this.side[p].energyOut.push(e); this.emit({ t: "discard_energy", p: p + 1, target: w, type: e }); }
          moveEnergy(p   , a       , b       , e        ) { const m = this.mon(p, a) ; m.en.splice(m.en.indexOf(e), 1); this.mon(p, b) .en.push(e); this.emit({ t: "move_energy", p: p + 1, from: a, target: b, type: e }); }
  ;       *zoneEnergy(p   , w       , e        )    { const m = this.mon(p, w) ; m.en.push(e); this.emit({ t: "energy", p: p + 1, target: w, type: e }); yield* this.trigger("ZONE_ENERGY", p, m, { attachedType: cap(e) }); }
          leaveActive(m     ) { m.st = []; m.fx = []; }
          swap(p   , w       ) { const s = this.side[p], a = s.act , b = this.mon(p, w) ; this.leaveActive(a); this.put(p, w, a); s.act = b; this.emit({ t: "switch", p: p + 1, with: Number(w[5]) }); }
          lose(p   , w       ) { const m = this.mon(p, w) , s = this.side[p]; s.energyOut.push(...m.en); if (m.tool) s.discard.push(m.tool); this.put(p, w, null); }
          dropStadium() { if (!this.stadium) return; this.side[this.stadium.p].discard.push(this.stadium.id); this.emit({ t: "stadium_off", p: this.stadium.p + 1, card: this.stadium.id }); this.stadium = null; }
          pickEnergy(p   ) { const t = this.side[p].types; return t[this.rng.below(t.length)]; }
          fresh(id        )      { return { id, under: [], dmg: 0, en: [], tool: null, st: [], since: this.turn, used: {}, fx: [], byAtk: false }; }
          info(id        ) { const c = this.card(id); return { card: id, name: c.name, hp: c.hp }; }
  ;       *evolve(p   , w       , id        )    {
    const m = this.mon(p, w) ; m.under.push(m.id); m.id = id; m.since = this.turn; m.fx = []; m.st = []; m.used = {};
    this.emit({ t: "evolve", p: p + 1, target: w, ...this.info(id), hp: this.maxHp(m) }); yield* this.trigger("EVOLVED", p, m);
  }
  /** Runs `when EVENT, {...}` lines. With a Pokémon: only its own ability and Tool. Without: everything p has in play. */
  ;       *trigger(ev        , p   , only      , v                      = {})    {
    for (const [s, q, m, id] of [...this.passives(only ? p : null)]) {
      if (s.name !== "when" || s.args [0][1] !== ev || (only && m !== only) || (!only && m && q !== p)) continue;
      if (m && !this.find(m)) continue;
      const opt = m && id === m.id && this.ability(m).some(z => z.name === "optional");
      if (opt && !(yield* this.may(q, `Use ${this.card(id).abilities[0].name}?`))) continue;
      const body = this.block(s.args [1]), x      = { p: m ? q : p, self: m, id, v: { ...v, turnOf: m ? undefined : p } };
      if (body.length === 1 && body[0].name === "if" && !this.val(body[0].args [0], x)) continue;   // nothing to do, so don't announce it
      if (m && id === m.id) this.emit({ t: "ability", p: q + 1, card: id, name: this.card(id).abilities[0].name });
      yield* this.exec(body, x);
    }
  }
          end(w           , why        )        { this.winner = w; this.why = why; this.emit({ t: "win", p: w, why }); throw new Over(); }
  ;       *knockouts()    {
    for (const p of [this.who === 0 ? 1 : 0, this.who]       ) for (const [w, m] of this.inPlay(p)) if (m.dmg >= this.maxHp(m)) {
      if (m.byAtk && p !== this.who) yield* this.trigger("KNOCKED_OUT", p, m);
      const c = this.card(m.id), n = c.mega && c.ex ? 3 : c.ex ? 2 : 1, all = [...m.under, m.id];
      this.lose(p, w); this.side[p].discard.push(...all); this.emit({ t: "ko", p: p + 1, target: w }); this.side[1 - p].pts += n; this.emit({ t: "point", p: 2 - p, amount: n });
    }
    const won = ([0, 1]       ).map(p => this.side[p].pts >= 3 || !this.inPlay((1 - p)     ).length);
    if (won[0] && won[1]) this.end(0, "Both players won at once"); if (won[0] || won[1]) { const p = won[0] ? 0 : 1; this.end((p + 1)         , this.side[p].pts >= 3 ? "3 points" : "No Pokémon left to fight"); }
    for (const p of [0, 1]       ) if (!this.side[p].act) { const t = yield* this.pickMon(p, "Choose your new Active Pokémon", this.inPlay(p).map(([w]) => [p, w])); this.side[p].act = this.mon(p, t [1]); this.put(p, t [1], null); this.emit({ t: "promote", p: p + 1, from: Number(t [1][5]) }); }
  }

  // ---------- what a player may do
          stageOk(p   , m     ) { return this.turn > 2 && m.since < this.turn; }
          candy(p   )        {
    const s = this.side[p]; return this.inPlay(p).filter(([, m]) => this.card(m.id).stage === "basic" && this.stageOk(p, m)).flatMap(([w, m]) => [...new Set(s.hand)].filter(h => { const c = this.card(h); return c.stage === "stage2" && Object.values(this.mids(c.evolvesFrom)).includes(this.card(m.id).name); }).map(h => ({ k: `candy:${w}:${h}`, label: `${this.card(m.id).name} into ${this.card(h).name}`, do: "pick", at: [p, w]              , card: h })));
  }
          midCache                           = {};
          mids(stage1        )           { return this.midCache[stage1] ??= [...new Set(Object.values(this.db.cards).filter((c     ) => c.name === stage1 && c.evolvesFrom).map((c     ) => c.evolvesFrom))]            ; }
          playable(p   , id        )          {
    const c = this.card(id), s = this.script(id), x      = { p, id, v: {} }; if (!s.length) return false;
    if (c.trainer === "supporter" && this.flags.supporter) return false; if (c.trainer === "item" && this.itemLock[p] === this.turn) return false;
    if (c.trainer === "tool") return this.inPlay(p).some(([, m]) => !m.tool);
    if (c.trainer === "stadium") return !this.flags.stadium && (!this.stadium || this.card(this.stadium.id).name !== c.name);
    if (this.part(id, "onPlay")?.some(z => z.name === "rareCandy")) return this.candy(p).length > 0;
    return s.filter(z => z.name === "requires").every(z => this.val(z.args [0], x));
  }
          turnOpts(p   )        {
    const s = this.side[p], o        = [], a = s.act , seen = new Set        (), nm = (m     ) => this.card(m.id).name;
    s.hand.forEach((id, i) => {
      if (seen.has(id)) return; seen.add(id); const c = this.card(id);
      if (c.kind === "pokemon") {
        if (c.stage === "basic") { const f = s.bench.indexOf(null); if (f >= 0) o.push({ k: `bench:${id}`, label: `Bench ${c.name}`, do: "bench", hand: i, card: id }); }
        else for (const [w, m] of this.inPlay(p)) if (nm(m) === c.evolvesFrom && (this.stageOk(p, m) || (w === "active" && this.ability(m).some(z => z.name === "evolveEarly")))) o.push({ k: `evolve:${id}:${w}`, label: `Evolve ${nm(m)} into ${c.name}`, do: "evolve", hand: i, card: id, at: [p, w] });
      } else if (this.playable(p, id)) {
        if (c.trainer === "tool") for (const [w, m] of this.inPlay(p)) { if (!m.tool) o.push({ k: `tool:${id}:${w}`, label: `Attach ${c.name} to ${nm(m)}`, do: "tool", hand: i, card: id, at: [p, w] }); }
        else o.push({ k: `play:${id}`, label: `Play ${c.name}`, do: c.trainer, hand: i, card: id });
      }
    });
    if (s.cur && !this.flags.energy) for (const [w, m] of this.inPlay(p)) o.push({ k: `energy:${w}`, label: `Attach ${cap(s.cur)} Energy to ${nm(m)}`, do: "energy", at: [p, w] });
    for (const [w, m] of this.inPlay(p)) { const b = this.ability(m); if (b.some(z => z.name === "onActivate") && m.used.ability !== this.turn && b.filter(z => z.name === "requires").every(z => this.val(z.args [0], { p, self: m, v: {} }))) o.push({ k: `ability:${w}`, label: `${nm(m)}: ${this.card(m.id).abilities[0].name}`, do: "ability", at: [p, w] }); }
    if (this.stadium) { const b = this.script(this.stadium.id); if (b.some(z => z.name === "onActivate") && this.stadiumUsed !== this.turn && b.filter(z => z.name === "requires").every(z => this.val(z.args [0], { p, v: {} }))) o.push({ k: "stadium", label: `Use ${this.card(this.stadium.id).name}`, do: "stadiumUse" }); }
    if (!this.flags.retreat && s.bench.some(Boolean) && !a.st.includes("asleep") && !a.st.includes("paralyzed") && a.en.length >= this.retreatCost(p)) o.push({ k: "retreat", label: `Retreat ${nm(a)} (${this.retreatCost(p)} Energy)`, do: "retreat", at: [p, "active"] });
    if (!a.st.includes("asleep") && !a.st.includes("paralyzed")) this.card(a.id).attacks.forEach((t     , i        ) => { if (this.canPay(a, t.cost)) o.push({ k: `attack:${i}`, label: `${t.name}${t.damage ? ` (${t.damage})` : ""}`, do: "attack", n: i, at: [p, "active"] }); });
    o.push({ k: "end", label: "End turn", do: "end" }); return o;
  }
          stadiumUsed = 0;

  // ---------- the game itself
  ;       *main()    {
    for (const p of [0, 1]       ) { const s = this.side[p]; while (!s.deck.slice(0, 5).some(c => this.card(c).stage === "basic")) this.rng.shuffle(s.deck); s.hand = s.deck.splice(0, 5); this.emit({ t: "hand", p: p + 1, cards: s.hand.map(c => this.info(c)) }); s.next = this.pickEnergy(p); }
    this.first = this.rng.below(2)     ; this.emit({ t: "coin", results: [this.first === 0 ? "heads" : "tails"], first: this.first + 1 });
    for (const p of [this.first, 1 - this.first]       ) {
      const s = this.side[p], basics = () => [...new Set(s.hand)].filter(c => this.card(c).stage === "basic");
      const a = yield* this.choose(p, "setup", "Choose your Active Pokémon", basics().map(c => ({ k: `active:${c}`, label: this.card(c).name, do: "setup", card: c, hand: s.hand.indexOf(c) })));
      s.hand.splice(s.hand.indexOf(a.card ), 1); s.act = this.fresh(a.card ); this.emit({ t: "active", p: p + 1, ...this.info(a.card ) });
      while (basics().length && s.bench.includes(null)) {
        const b = yield { p, kind: "setupBench", prompt: "Add Pokémon to your Bench", opts: [...basics().map(c => ({ k: `bench:${c}`, label: this.card(c).name, do: "bench", card: c, hand: s.hand.indexOf(c) })), { k: "ready", label: "Ready", do: "end" }] };
        if (b.k === "ready") break; this.toBench(p, b.card );
      }
    }
    this.who = (1 - this.first)     ;
    for (;;) {
      if (this.turn >= TURN_LIMIT) this.end(0, `${TURN_LIMIT} turns passed`);
      this.who = (1 - this.who)     ; this.turn++; const p = this.who, s = this.side[p];
      this.flags = { energy: false, supporter: false, retreat: false, stadium: false, less: 0, boost: [] };
      this.emit({ t: "turn", p: p + 1 });
      if (this.turn > 1) { s.cur = s.next; s.next = this.pickEnergy(p); } this.emit({ t: "zone", p: p + 1, now: s.cur, next: s.next });
      this.draw(p, 1);
      for (;;) { const o = yield { p, kind: "turn", prompt: `${s.name}'s turn`, opts: this.turnOpts(p) }; if (o.do === "end") break; if (o.do === "attack") { yield* this.attack(p, o.n ); break; } yield* this.act(p, o); yield* this.knockouts(); }
      yield* this.knockouts();
      yield* this.trigger("TURN_END", p); yield* this.trigger("EVERY_TURN_END", p); yield* this.trigger("EVERY_TURN_END", (1 - p)     ); yield* this.knockouts();
      s.cur = null; this.checkup(p); yield* this.knockouts();
      for (const q of [0, 1]       ) for (const [, m] of this.inPlay(q)) { m.fx = m.fx.filter(f => f.until > this.turn); m.byAtk = false; }
    }
  }
          toBench(p   , id        ) { const s = this.side[p], i = s.bench.indexOf(null); s.hand.splice(s.hand.indexOf(id), 1); s.bench[i] = this.fresh(id); this.emit({ t: "bench", p: p + 1, slot: i, ...this.info(id) }); return s.bench[i] ; }
  ;       *act(p   , o     )    {
    const s = this.side[p], id = o.card , out = () => s.hand.splice(s.hand.indexOf(id), 1);
    switch (o.do) {
      case "bench": { const m = this.toBench(p, id); yield* this.trigger("PLAYED_FROM_HAND", p, m); break; }
      case "evolve": out(); yield* this.evolve(p, o.at [1], id); break;
      case "energy": { this.flags.energy = true; const e = s.cur ; s.cur = null; yield* this.zoneEnergy(p, o.at [1], e); break; }
      case "tool": { out(); const m = this.mon(...o.at ) ; m.tool = id; this.emit({ t: "tool", p: p + 1, target: o.at [1], card: id, hp: this.maxHp(m) }); break; }
      case "stadium": out(); this.dropStadium(); this.stadium = { id, p }; this.flags.stadium = true; this.emit({ t: "stadium", p: p + 1, card: id }); break;
      case "supporter": case "item": if (o.do === "supporter") this.flags.supporter = true; out(); s.discard.push(id); this.emit({ t: o.do, p: p + 1, card: id, name: this.card(id).name }); yield* this.exec(this.part(id, "onPlay") , { p, id, v: {} }); break;
      case "ability": { const m = this.mon(...o.at ) ; m.used.ability = this.turn; this.emit({ t: "ability", p: p + 1, card: m.id, name: this.card(m.id).abilities[0].name }); yield* this.exec(this.block(this.ability(m).find(z => z.name === "onActivate") .args [0]), { p, self: m, id: m.id, v: {} }); break; }
      case "stadiumUse": this.stadiumUsed = this.turn; yield* this.exec(this.block(this.script(this.stadium .id).find(z => z.name === "onActivate") .args [0]), { p, v: {} }); break;
      case "retreat": { this.flags.retreat = true; const a = s.act ; let c = this.retreatCost(p);
        const t = yield* this.pickMon(p, "Choose your new Active Pokémon", this.inPlay(p).filter(([w]) => w !== "active").map(([w]) => [p, w]));
        while (c-- > 0) { const e = yield* this.choose(p, "energy", "Choose Energy to discard", [...new Set(a.en)].map(z => ({ k: `pay:${z}`, label: cap(z), do: "pick" }))); this.dropEnergy(p, "active", e.k.slice(4)); }
        this.swap(p, t [1]); break; }
    }
  }
  ;       *attack(p   , i        )    {
    const m = this.side[p].act , t = this.card(m.id).attacks[i], x      = { p, self: m, id: m.id, atk: true, v: { cost: t.cost } };
    const shown     = { t: "attack", p: p + 1         , card: m.id, name: t.name, damage: 0, type: this.card(m.id).type }; this.emit(shown); const from = this.events.length;
    if (m.st.includes("confused") || m.fx.some(f => f.t === "ATTACK_FLIP" && f.until >= this.turn)) { const c = this.rng.coin(); this.emit({ t: "coin", p: p + 1, results: [c] }); if (c === "tails") { this.emit({ t: "miss", p: p + 1 }); return; } }
    const b = this.part(m.id, "move", t.name), on = b?.find(z => z.name === "onAttack");
    yield* this.exec(on ? this.block(on.args [0]) : [{ name: "damage", args: [["num", parseInt(t.damage) || 0]] }], x);
    shown.damage = this.events.slice(from).filter(e => e.t === "damage" && e.p === 2 - p && e.target === "active").reduce((n, e) => n + e.amount, 0);
  }
          checkup(p   ) {
    for (const q of [p, 1 - p]       ) { const m = this.side[q].act; if (!m) continue; let st = [...m.st];
      if (st.includes("poisoned")) this.hurt(q, "active", 10);
      if (st.includes("burned")) { this.hurt(q, "active", 20); if (this.flip(q)) st = st.filter(z => z !== "burned"); }
      if (st.includes("asleep") && this.flip(q)) st = st.filter(z => z !== "asleep");
      if (q === p) st = st.filter(z => z !== "paralyzed");
      this.status(q, "active", st); }
  }
          flip(p   ) { const c = this.rng.coin(); this.emit({ t: "coin", p: p + 1, results: [c] }); return c === "heads"; }
}
