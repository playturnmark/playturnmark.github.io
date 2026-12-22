// Built from src/engine.ts by tools/build_site.mjs. Edit that file instead.
// Turnmark rules engine. A game is a generator: it stops at each decision and is answered with one
// of the options it offers. Same decks + same seed + same answers = same game, on every machine.
import { Rng } from "./rng.js";
                                                
                                             

export const ENGINE = "0.9.0";
                      
                                                                                                                                                                                                                                                                                                  
                                                               
                                                                                                                                                                                                                    
                                                                                                                      
                                                                      
                                                                                        
                                                                                    
                                          
class Over extends Error {}
const WH          = ["active", "bench0", "bench1", "bench2"];
const bare = (l        ) => new Set(l.split("|")), ULTRA = bare("Buzzwole|Blacephalon|Kartana|Pheromosa|Xurkitree|Nihilego|Guzzlord|Poipole|Naganadel|Stakataka|Celesteela|Dawn Wings Necrozma|Dusk Mane Necrozma|Ultra Necrozma"), ANCIENT = bare("Brute Bonnet|Slither Wing|Scream Tail|Flutter Mane|Great Tusk|Sandy Shocks|Koraidon|Roaring Moon|Walking Wake|Gouging Fire|Raging Bolt"), FUTURE = bare("Iron Moth|Iron Bundle|Iron Hands|Iron Thorns|Miraidon|Iron Valiant|Iron Leaves|Iron Boulder|Iron Crown|Iron Jugulis|Iron Treads");
const TYPES = ["grass", "fire", "water", "lightning", "psychic", "fighting", "darkness", "metal"];
const MIDS = new WeakMap                                  ();
const TURN_LIMIT = 30, HAND_LIMIT = 10;
const cap = (s        ) => s ? s[0].toUpperCase() + s.slice(1) : s;

export class Game {
  side              ; stadium                              = null; turn = 0; who    = 0; first    = 0;
  events       = []; answers           = []; ask             = null; winner                   = null; why = "";
          rng     ;         run   ;         flags = { energy: false, supporter: false, retreat: false, stadium: false, less: 0, boost: []                                                             , over: false, less2: []                                 , again: {}                           , draco: 0, bounty: null                };
          saves                                         = []; made = 0;         mutes         ;
  /** Every always-on word the two decks can bring into play, so the rest is never looked for. */
  words                     = null;
          locks                                   = {};         guards                                                                  = [];         late                                                                    = [];         teamUp                                                   = [];
          moves                                         = [];         koTurn                                       = [];         ptsAt                                      = [];         depth = 0;
  db          ; fx                        ; decks              ; seed        ;
  constructor(db          , fx                        , decks              , seed        , names                   = ["Player 1", "Player 2"]) {
    this.db = db; this.fx = fx; this.decks = decks; this.seed = seed; this.rng = new Rng(seed);
    this.side = decks.map((d, i) => ({ name: names[i], deck: this.rng.shuffle(d.cards.flatMap(([c, n]) => Array(n).fill(c))), hand: [], discard: [], energyOut: [], act: null, bench: [null, null, null], pts: 0, types: d.energy, cur: null, next: "" }))                           ;
    this.mutes = decks.some(d => d.cards.some(([c]) => this.script(c).some(z => z.name === "ability" && this.block(z.args [1]).some(y => y.name === "muteBasics"))));
    const all = new Set        (), walk = (l        ) => { for (const z of l) { all.add(z.name.replace(/(Team|Opp)$/, "")); all.add(z.name); if (z.name === "when") all.add("when " + z.args [0][1]); if (z.name === "move") for (const y of this.block(z.args [1])) if (y.name === "altCost") all.add("altCost"); if (z.name === "ability") walk(this.block(z.args [1])); } }; for (const d of decks) for (const [c] of d.cards) walk(this.script(c)); this.words = all;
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
          fossils                      = {};
  card(id        )      { const c = this.db.cards[this.db.prints[id].card]       ; return c.trainer === "fossil" ? this.fossils[id] ??= { ...c, hp: Number(/(\d+)-HP/.exec(c.effect)?.[1] ?? 40), type: "colorless", retreat: 0, abilities: [], attacks: [] } : c; }
          lockedOut(k        , p   ) { return this.locks[k]?.[p] === this.turn; }
          lock(k        , p   , turn        ) { (this.locks[k] ??= [-1, -1])[p] = turn; }
  script(id        )         { return this.fx[this.db.prints[id].card] ?? []; }
  mon(p   , w       )             { return w === "active" ? this.side[p].act : this.side[p].bench[Number(w[5])]; }
          put(p   , w       , m            ) { if (w === "active") this.side[p].act = m; else this.side[p].bench[Number(w[5])] = m; }
  inPlay(p   )                 { return WH.map(w => [w, this.mon(p, w)]                ).filter(x => x[1]); }
          find(m     )                    { for (const p of [0, 1]       ) { const s = this.side[p]; if (s.act === m) return [p, "active"]; for (let i = 0; i < 3; i++) if (s.bench[i] === m) return [p, WH[i + 1]]; } return null; }
          uses(...w          ) { return !this.words || w.some(z => this.words .has(z)); }
          block(n      )         { return n?.[0] === "block" ? n[1] : []; }
          part(id        , kind        , name         )                { const s = this.script(id).find(x => x.name === kind && (!name || x.args [0][1] === name)); return s ? this.block(s.args [s.args .length - 1]) : null; }
          muted(m     )          { return this.mutes && this.card(m.id).stage === "basic" && ([0, 1]       ).some(q => this.inPlay(q).some(([, z]) => this.card(z.id).stage !== "basic" && !z.fx.some(f => f.t === "NO_ABILITY") && (this.part(z.id, "ability") ?? []).some(y => y.name === "muteBasics"))); }
          ability(m     )         { if (m.fx.some(f => f.t === "NO_ABILITY")) return []; if (this.muted(m)) return []; const a = this.card(m.id).abilities?.[0]; return a ? this.part(m.id, "ability", a.name) ?? [] : []; }
  /** Every always-on script line in play: abilities, Tools, the Stadium. */
  ;       *passives(p          )                                                {
    for (const q of [0, 1]       ) { if (p !== null && q !== p) continue;
      for (const [, m] of this.inPlay(q)) { for (const s of this.ability(m)) yield [s, q, m, m.id]; for (const t of [m.tool, m.tool2]) if (t) for (const s of this.script(t)) yield [s, q, m, t]; } }
    if (this.stadium) for (const s of this.script(this.stadium.id)) yield [s, this.stadium.p, undefined, this.stadium.id];
  }
  /** How much the always-on lines called `name` add up to for one Pokémon. Lines on its own ability or Tool are plain; lines marked `team` reach the whole side. */
          total(name        , m     , p   )         {
    if (this.words && !this.words.has(name)) return 0;
    let n = 0; const once = new Set        ();
    for (const [s, q, src, id] of this.passives(null)) {
      if (s.name !== name && s.name !== name + "Team" && s.name !== name + "Opp") continue; const team = s.name.endsWith("Team"), opp = s.name.endsWith("Opp");
      if (src && (opp ? q === p : team ? q !== p : src !== m)) continue; if (s.kw?.once) { const k = this.db.prints[id].card; if (once.has(k)) continue; once.add(k); }
      const v      = { p: src ? q : p, self: src ?? m, v: { subj: m } }; if (s.kw?.type && !this.isType(m, s.kw.type[1])) continue;
      if (s.kw?.where && !this.val(s.kw.where, v)) continue; if (s.kw?.cond && !this.val(s.kw.cond, { ...v, v: {} })) continue; n += this.num(s.args [0], { ...v, v: {} });
    } return n;
  }
  maxHp(m     )         { if (!this.uses("hpBonus")) return this.card(m.id).hp; const f = this.find(m); return this.card(m.id).hp + (f ? this.total("hpBonus", m, f[0]) : 0); }
  retreatCost(p   )         {
    const m = this.side[p].act ; let c = this.card(m.id).retreat - (p === this.who ? this.flags.less : 0) - this.total("retreatLess", m, p) + this.total("retreatMore", m, p);
    if (this.uses("activeRetreatLess")) for (const [w, b] of this.inPlay(p)) for (const s of this.ability(b)) if (s.name === "activeRetreatLess" && (w !== "active" || s.args [0][1] === 9) && this.match(s, m, p)) c -= this.num(s.args [0], { p, v: {} });
    for (const f of m.fx) if (f.t === "RETREAT_MORE" && f.until >= this.turn) c += f.n ;
    return Math.max(0, c);
  }
  /** An attack's cost right now. Discounts only remove Colorless Energy. */
  cost(m     , t     )           {
    if (!m.fx.length && !this.flags.less2.length && !this.uses("costLess", "costMore", "costLessGrass", "altCost")) return t.cost; const f = this.find(m); if (!f) return t.cost; const alt = this.attacksOf(m).find(z => z[1] === t), sw = alt && (this.part(alt[0], "move", t.name) ?? []).find(z => z.name === "altCost" && this.val(z.kw .cond, { p: f[0], self: m, v: {} })); const c           = sw ? [(sw.args [0][1]          ).toLowerCase()] : [...t.cost];
    for (let g = this.total("costLessGrass", m, f[0]); g > 0; g--) { const i = c.indexOf("grass"); if (i >= 0) c.splice(i, 1); } let less = this.total("costLess", m, f[0]) - this.total("costMore", m, f[0]);
    for (const z of m.fx) if (z.t === "COST_MORE" && z.until >= this.turn) less -= z.n ;
    if (f[0] === this.who) for (const z of this.flags.less2) if (!z.where || this.val(z.where, { p: f[0], self: m, v: { subj: m } })) less += z.n;
    while (less > 0) { const i = c.indexOf("colorless"); if (i < 0) break; c.splice(i, 1); less--; } while (less++ < 0) c.push("colorless"); return c;
  }
          blocked(m     , name        )          { return m.fx.some(f => f.until >= this.turn && (f.t === "NO_ATTACK" || (f.t === "NO_MOVE" && f.s === name))) || this.total("cantAttack", m, this.find(m)?.[0] ?? 0) > 0; }
  /** True when effects of the opponent's attacks can't touch this Pokémon. */
          safe(x     , m            )          { const f = m && this.find(m); return !!f && !!x.atk && f[0] !== x.p && (m .fx.some(z => z.t === "IMMUNE" && z.until >= this.turn) || this.total("effectProof", m , f[0]) > 0); }
  canPay(m     , cost          )          { const e = [...this.power(m)], all = e.length; for (const t of cost) if (t !== "colorless") { const i = e.indexOf(t); if (i < 0) return false; e.splice(i, 1); } return all >= cost.length; }
  /** Cards whose text the engine doesn't run yet. */
  missing(id        )          {
    const c = this.card(id), s = this.script(id); if (c.trainer === "fossil") return false; if (c.kind !== "pokemon") return !s.length;
    return c.abilities.some((a     ) => !this.part(id, "ability", a.name)) || c.attacks.some((a     ) => a.text && !this.part(id, "move", a.name));
  }

  // ---------- the script language
          match(s      , m     , p   )          {
    const k = s.kw ?? {}; if (k.type && !this.isType(m, k.type[1])) return false;
    return !k.where || !!this.val(k.where, { p, self: m, v: { subj: m } });
  }
          isType(m     , t        ) { return this.types(m).includes(t.toLowerCase()); }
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
      case "isPokemon": return c.kind === "pokemon"; case "isItem": return c.trainer === "item"; case "isTool": return c.trainer === "tool"; case "isStadium": return c.trainer === "stadium"; case "isTrainer": return c.kind !== "pokemon"; case "isMegaEx": return !!c.mega && !!c.ex; case "isEvolved": return m ? m.under.length > 0 : /^stage/.test(c.stage ?? "");
      case "hasAbility": return m ? this.abled(m) : c.abilities?.length > 0; case "hasAnyEnergy": return m .en.length > 0; case "hasTool": return !!m .tool; case "maxHpOf": return m ? this.maxHp(m) : c.hp; case "retreatOf": return c.retreat; case "energyOf": return m .en.length; case "hpLeft": return this.maxHp(m ) - m .dmg; case "isSelf": return m === self; case "isAny": return true;
      case "turnsPlayed": return this.turn; case "selfHasCondition": return self .st.length > 0; case "selfDamage": return self .dmg; case "oppDamage": return op.act?.dmg ?? 0; case "selfHpLeft": return this.maxHp(self ) - self .dmg; case "oppHpLeft": return op.act ? this.maxHp(op.act) - op.act.dmg : 0;
      case "selfEnergy": return self .en.length; case "oppEnergy": return op.act?.en.length ?? 0; case "selfEnergyTypes": return new Set(self .en).size; case "teamEnergyTypes": return new Set(this.inPlay(x.p).flatMap(z => z[1].en)).size; case "teamTypes": return new Set(this.inPlay(x.p).map(z => this.card(z[1].id).type)).size;
      case "selfHasTool": return !!self .tool; case "oppHasTool": return !!op.act?.tool; case "stadiumInPlay": return !!this.stadium; case "oppStadium": return !!this.stadium && this.stadium.p !== x.p; case "myPoints": return me.pts; case "oppPoints": return op.pts; case "supporterPlayed": return this.flags.supporter;
      case "koLastTurn": return this.koTurn.some(k => k.p === x.p && k.turn === this.turn - 1); case "koCount": return this.koTurn.filter(k => k.p === x.p).length; case "oppPointsLastTurn": return this.ptsAt.filter(k => k.p !== x.p && k.turn === this.turn - 1).reduce((n, k) => n + k.n, 0);
      case "oppRetreat": return op.act ? this.retreatCost((1 - x.p)     ) : 0; case "oppActiveBasic": return !!op.act && this.card(op.act.id).stage === "basic"; case "oppActiveEvolved": return !!op.act && op.act.under.length > 0; case "oppActiveHasAbility": return !!op.act && this.abled(op.act); case "oppConditions": return op.act?.st.length ?? 0;
      case "movedIn": return self .moved === this.turn; case "evolvedNow": return self .since === this.turn && self .under.length > 0; case "firstAttack": return !self .attacked; case "hurtLastTurn": return self .hurtOn === this.turn - 1; case "shareEnergy": return op.act ? Math.max(0, ...[...new Set(self .en)].map(e => Math.min(self .en.filter(z => z === e).length, op.act .en.filter(z => z === e).length))) : 0;
      case "isEx": return !!c.ex; case "isSupporter": return c.trainer === "supporter"; case "isFuture": return FUTURE.has(c.name.replace(/ ex$/, "")); case "isAncient": return ANCIENT.has(c.name.replace(/ ex$/, "")); case "isUltraBeast": return ULTRA.has(c.name.replace(/ ex$/, "")); case "isNew": return m .since === this.turn; case "anyTools": return this.inPlay(0).concat(this.inPlay(1)).some(z => z[1].tool);
      case "damaged": return m .dmg > 0; case "hasCondition": return m .st.length > 0; case "isActive": return me.act === m || op.act === m;
      case "deckSize": return me.deck.length; case "handSize": return me.hand.length; case "oppHandSize": return op.hand.length;
      case "benchSize": return me.bench.filter(Boolean).length; case "oppBenchSize": return op.bench.filter(Boolean).length; case "allBenchSize": return [...me.bench, ...op.bench].filter(Boolean).length;
      case "countInPlay": return this.inPlay(x.p).length; case "selfIsActive": return !!self && me.act === self; case "myFirstTurn": return this.turn === (x.p === this.first ? 1 : 2);
      case "oppActiveIsEx": return !!op.act && this.card(op.act.id).ex; case "oppActiveAsleep": return !!op.act?.st.includes("asleep");
      case "hasZoneEnergy": return !!this.side[this.who].cur && !this.flags.energy; case "toolsOrStadium": return this.gear().length;
    }
    if (k in x.v) return x.v[k];
    if (["h", "healed", "paid", "yes", "dealt", "milled", "found", "lost", "pick", "got", "took"].includes(k)) return 0;
    throw new Error(`script word "${k}" isn't known`);
  }
          call(f        , a        , x     )      {
    const s = () => this.val(a[0], x)          , me = this.side[x.p], op = (1 - x.p)     ;
    const count = (p   ) => this.inPlay(p).filter(([, m]) => this.val(a[0], { ...x, v: { ...x.v, subj: m } })).length;
    const sub = x.v.subj ? this.card(x.v.subj.id) : x.v.card ? this.card(x.v.card) : null;
    switch (f) {
      case "heads": { const n = this.num(a[0], x), r = this.toss(x.p, n); return r.filter(z => z === "heads").length; }
      case "oppIs": return !!this.side[op].act?.st.includes(s().toLowerCase()); case "oppActiveIsType": { const t = this.side[op].act; return !!t && s().split("|").some(z => this.isType(t, z)); } case "oppActiveNameHas": return !!this.side[op].act && this.card(this.side[op].act .id).name.includes(s());
      case "usedLastTurn": return this.moves.some(k => k.p === x.p && k.name === s() && k.turn === this.turn - 2); case "timesUsed": return this.moves.filter(k => k.p === x.p && k.name === s()).length; case "evolvedFrom": return x.self .since === this.turn && x.self .evoFrom === s();
      case "nameHas": return sub.name.includes(s()); case "evolvesFrom": return sub.evolvesFrom === s(); case "hasMove": return !!sub.attacks?.some((t     ) => t.name === s()); case "hasEnergy": return x.v.subj.en.filter((e        ) => e === s().toLowerCase()).length;
      case "activeWhere": return !!me.act && !!this.val(a[0], { ...x, v: { ...x.v, subj: me.act } }); case "oppActiveWhere": return !!this.side[op].act && !!this.val(a[0], { ...x, v: { ...x.v, subj: this.side[op].act } });
      case "teamEnergy": return this.inPlay(x.p).flatMap(z => z[1].en).filter(e => a.length ? e === s().toLowerCase() : true).length; case "oppTeamEnergy": return this.inPlay(op).flatMap(z => z[1].en).length;
      case "inDiscard": return me.discard.filter(z => this.val(a[0], { ...x, v: { ...x.v, subj: undefined, card: z } })).length; case "oppInDeck": return this.side[op].deck.filter(z => this.val(a[0], { ...x, v: { ...x.v, subj: undefined, card: z } })).length; case "inHand": return me.hand.filter(z => this.val(a[0], { ...x, v: { ...x.v, subj: undefined, card: z } })).length; case "oppInHand": return this.side[op].hand.filter(z => this.val(a[0], { ...x, v: { ...x.v, subj: undefined, card: z } })).length; case "inDeck": return me.deck.filter(z => this.val(a[0], { ...x, v: { ...x.v, subj: undefined, card: z } })).length; case "oppInDiscard": return this.side[op].discard.filter(z => this.val(a[0], { ...x, v: { ...x.v, subj: undefined, card: z } })).length;
      case "ifElse": return this.val(a[0], x) ? this.val(a[1], x) : this.val(a[2], x);
      case "typeIs": if (x.v.subj) return this.isType(x.v.subj, s()); return sub.type === s().toLowerCase() || sub.type2 === s().toLowerCase(); case "nameIs": return sub.name === s();
      case "countInPlayWhere": return count(x.p); case "countOppWhere": return count(op);
      case "energyOnSelf": return x.self .en.filter(e => e === s().toLowerCase()).length;
      case "extraEnergy": { const t = s().toLowerCase(), cost           = x.v.cost; return Math.max(0, Math.min(this.power(x.self ).filter(e => e === t).length - cost.filter(c => c === t).length, this.power(x.self ).length - cost.length)); }
      case "abilityNamed": return !!sub.abilities?.some((z     ) => z.name === s()); case "selfToolIs": return [x.self .tool, x.self .tool2].some(z => z && this.card(z).name === s()); case "primed": return x.self .fx.filter(f => f.t === "PRIMED" && f.until >= this.turn).reduce((n, f) => n + f.n , 0); case "koLastTurnWhere": return this.koTurn.some(k => k.p === x.p && k.turn === this.turn - 1 && this.val(a[0], { ...x, v: { ...x.v, subj: undefined, card: k.id } }));
      case "energyInDiscard": if (!a.length) return me.energyOut.length; return me.energyOut.filter(e => e === s().toLowerCase()).length;
      case "benchEnergy": { const ts = s().toLowerCase().split("|"); return me.act ? me.bench.reduce((n, m) => n + (m ? m.en.filter(e => ts.includes(e)).length : 0), 0) : 0; }
      case "activeNameIs": return !!me.act && this.card(me.act.id).name === s(); case "activeIsType": return !!me.act && this.isType(me.act, s()); case "selfIsType": return this.isType(x.self , s());
    }
    throw new Error(`script function "${f}" isn't known`);
  }
          gear()                                               {
    const o        = []; for (const p of [0, 1]       ) for (const [w, m] of this.inPlay(p)) { if (m.tool) o.push({ k: `tool:${p}:${w}`, p, w, id: m.tool }); if (m.tool2) o.push({ k: `tool2:${p}:${w}`, p, w, id: m.tool2 }); }
    if (this.stadium) o.push({ k: "stadium", p: this.stadium.p, id: this.stadium.id }); return o;
  }
          sure = -1;
          toss(p   , n        , tails = false)           { const r           = []; const one = () => { const c = this.rng.coin(); if (this.sure === this.turn && p === this.who) { this.sure = -1; return "heads"; } return c; }; if (tails) do r.push(one()); while (r[r.length - 1] === "heads" && r.length < 40); else for (let i = 0; i < n; i++) r.push(one()); if (r.length) this.emit({ t: "coin", p: p + 1, results: r }); return r; }
  /** Takes a Tool off a Pokémon and puts it where it belongs. */
          toolOff(p   , w       , id        , to                              = "discard") { const m = this.mon(p, w) ; if (m.tool === id) { m.tool = m.tool2 ?? null; m.tool2 = null; } else if (m.tool2 === id) m.tool2 = null; else return; this.side[p][to].push(id); if (to === "deck") this.rng.shuffle(this.side[p].deck); this.emit({ t: "tool_off", p: p + 1, target: w, card: id, hp: m.hp = this.maxHp(m), ...(to === "discard" ? {} : { to }) }); }
  /** The Energy a Pokémon can spend. Some Abilities make one Energy count twice. */
  /** Has an Ability that nothing has switched off. */
          abled(m     ) { return this.card(m.id).abilities?.length > 0 && !m.fx.some(f => f.t === "NO_ABILITY") && !this.muted(m); }
  power(m     )           { if (this.words && !this.words.has("doubleEnergy")) return m.en; const f = this.find(m); if (!f) return m.en; const twice = this.inPlay(f[0]).flatMap(([, b]) => this.ability(b).filter(z => z.name === "doubleEnergy" && this.isType(m, z.args [0][1])).map(z => (z.args [0][1]          ).toLowerCase())); return twice.length ? m.en.flatMap(e => twice.includes(e) ? [e, e] : [e]) : m.en; }
  types(m     )           { const c = this.card(m.id), o = [c.type, c.type2].filter(Boolean); if ((!this.words || this.words.has("alsoType")) && this.find(m)) for (const z of this.ability(m)) if (z.name === "alsoType") o.push((z.args [0][1]          ).toLowerCase()); return o; }
  /** Every attack a Pokémon may use, with the card it is printed on. */
  attacksOf(m     )                  { if (!m.under.length || !this.uses("recall")) return this.card(m.id).attacks.map((t     ) => [m.id, t]); const f = this.find(m), o = this.card(m.id).attacks.map((t     ) => [m.id, t]                 ); if (f && m.under.length && this.total("recall", m, f[0]) > 0) for (const u of [...m.under].reverse()) for (const t of this.card(u).attacks) o.push([u, t]); return o; }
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
        case "damage": if (op.act) { const b = op.act.dmg; this.hit(x, o, "active", n()); x.v.dealt = (x.v.dealt ?? 0) + (op.act.dmg - b); } break;
        case "flip": case "flipUntil": { let c = s.name === "flip" ? n() : 0; if (c && x.v.move === "Rabbit Jumping") c += this.inPlay(p).flatMap(z => this.ability(z[1])).filter(z => z.name === "jumpCoach").reduce((t, z) => t + this.num(z.args [0], x), 0);
          const line = x.atk && x.self && this.isType(x.self, "Fire") ? "flipAgainFire" : !x.self ? "flipAgainTrainer" : ""; for (;;) { const f = this.toss(p, c, s.name === "flipUntil"); x.v.h = f.filter(z => z === "heads").length; const by = line && f.length && !this.flags.again[line] && this.inPlay(p).find(z => this.ability(z[1]).some(y => y.name === line)); if (!by || !(yield* this.may(p, `${x.v.h} heads. Flip again?`))) break; this.flags.again[line] = true; this.emit({ t: "ability", p: p + 1, card: by[1].id, name: this.card(by[1].id).abilities[0].name }); } break; }
        case "may": x.v.yes = (yield* this.may(p, a[0][1])) ? 1 : 0; break;
        case "pure": x.v.pure = n(); break;
        case "healSelf": { const f = this.find(x.self ); if (f) this.heal(f[0], f[1], n()); break; }
        case "healEach": for (const [q, w] of where(p, from === "BENCH")) this.heal(q, w, n()); break;
        case "healOpp": this.heal(o, "active", n()); break;
        case "healChosen": { const t = yield* this.pickMon(p, `Choose a Pokémon to heal ${n()}`, where(p, from === "BENCH").filter(([q, w]) => this.mon(q, w) .dmg > 0 || (k.cure && this.mon(q, w) .st.length))); if (t) { x.v.healed = this.heal(t[0], t[1], n()); if (k.cure) this.status(t[0], t[1], []); x.v.pickedMon = this.mon(...t); } break; }
        case "pickedDiscard": { const m = x.v.pickedMon       , f = m && this.find(m); if (f) for (let c = n(); c > 0 && m.en.length; c--) { const e = type || m.en[this.rng.below(m.en.length)]; if (!m.en.includes(e)) break; this.dropEnergy(f[0], f[1], e); } break; }
        case "cureSelf": case "cureActive": { const f = s.name === "cureSelf" ? this.find(x.self ) : me.act ? [p, "active"]               : null; if (f) this.status(f[0], f[1], []); break; }
        case "cureOne": if (me.act?.st.length) { const i = this.rng.below(me.act.st.length); this.status(p, "active", me.act.st.filter((_, j) => j !== i)); } break;
        case "cureTeam": for (const [q, w] of where(p)) this.status(q, w, []); break;
        case "damageEach": for (const [q, w] of where(from?.startsWith("MY") ? p : o, !!from?.endsWith("BENCH"))) if (this.mon(q, w) !== x.self) this.hit(x, q, w, a[0] ? this.num(a[0], { ...x, v: { ...x.v, subj: this.mon(q, w) } }) : 0); break;
        case "damageRandom": { const hits = new Map                (); for (let c = n(1, 1) + (x.v.move === "Draco Meteor" ? this.flags.draco : 0); c > 0; c--) { const l = [...where(o, from === "OPP_BENCH"), ...(from === "OTHERS" ? where(p).filter(([q, w]) => this.mon(q, w) !== x.self) : [])]; if (!l.length) break; const t = l[this.rng.below(l.length)]; hits.set(t.join(":"), (hits.get(t.join(":")) ?? 0) + n()); } for (const [z, d] of hits) { const [q, w] = z.split(":"); this.hit(x, Number(q)     , w         , d); } break; }
        case "damageMine": { const t = yield* this.pickMon(p, `Choose one of your Pokémon to take ${n()} damage`, where(p, from === "BENCH")); if (t) this.hit(x, t[0], t[1], n()); break; }
        case "damageAttacker": if (op.act) this.hurt(o, "active", n()); break;
        case "koOpp": if (op.act && !this.safe(x, op.act)) this.hurt(o, "active", Math.max(0, this.maxHp(op.act) - op.act.dmg), !!x.atk); break;
        case "hpBecomes": if (op.act && !this.safe(x, op.act)) this.hurt(o, "active", Math.max(0, this.maxHp(op.act) - op.act.dmg - n()), !!x.atk); break;
        case "discardRandom": { const f = from === "OPP" ? [o, "active"]               : from === "TEAM" || from === "OPP_TEAM" || from === "ALL" ? null : this.find(x.self );
          for (let c = n(); c > 0; c--) { const l                       = (f ? [f] : [...(from !== "OPP_TEAM" ? where(p) : []), ...(from !== "TEAM" ? where(o) : [])]).flatMap(([q, w]) => { const m = this.mon(q, w); return !m || this.safe(x, m) ? [] : m.en.filter(e => !type || e === type).map(e => [q, w, e]                      ); }); if (!l.length) break; this.dropEnergy(...l[this.rng.below(l.length)]); } break; }
        case "switchSelf": { const t = yield* this.pickMon(p, "Choose your new Active Pokémon", where(p, true)); if (t && me.act) this.swap(p, t[1]); break; }
        case "attachPick": { const l = where(p, to === "BENCH"); const each = !!k.each; if (each) for (const [q, w] of l) { for (let c = n(); c > 0; c--) yield* this.zoneEnergy(q, w, type); } else if (k.spread) for (let c = n(); c > 0; c--) { const t = yield* this.pickMon(p, `Choose a Pokémon to attach ${cap(type)} Energy to`, where(p, to === "BENCH")); if (t) yield* this.zoneEnergy(t[0], t[1], type); }
          else if (k.differ) { const got = new Set        (); for (let c = n(); c > 0; c--) { const t = yield* this.pickMon(p, `Choose a Pokémon to attach ${cap(type)} Energy to`, where(p, to === "BENCH").filter(z => !got.has(z.join()))); if (!t) break; got.add(t.join()); yield* this.zoneEnergy(t[0], t[1], type); } }
          else { const t = yield* this.pickMon(p, `Choose a Pokémon to attach ${cap(type)} Energy to`, l); if (t) for (let c = n(); c > 0; c--) yield* this.zoneEnergy(t[0], t[1], type); } break; }
        case "pickMine": { const t = yield* this.pickMon(p, "Choose a Pokémon", where(p, from === "BENCH")); x.v.pickedMon = t ? this.mon(...t) : null; break; }
        case "attachPicked": { const m = x.v.pickedMon       , f = m && this.find(m); if (f) for (let c = n(); c > 0; c--) yield* this.zoneEnergy(f[0], f[1], type === "random" ? TYPES[this.rng.below(8)] : type); break; }
        case "healPicked": { const m = x.v.pickedMon       , f = m && this.find(m); if (f) this.heal(f[0], f[1], n()); break; }
        case "fromDiscard": { const m = (to === "PICKED" ? x.v.pickedMon : to === "ACTIVE" ? me.act : x.self)       , f = m && this.find(m); if (f) for (let c = n(); c > 0 && me.energyOut.length; c--) { const j = k.pick ? me.energyOut.indexOf((yield* this.choose(p, "energy", "Choose Energy to attach", [...new Set(me.energyOut)].map(z => ({ k: `out:${z}`, label: cap(z), do: "pick" })))).k.slice(4)) : type ? me.energyOut.indexOf(type) : this.rng.below(me.energyOut.length); if (j < 0) break; const [e] = me.energyOut.splice(j, 1); m.en.push(e); this.emit({ t: "energy", p: p + 1, target: f[1], type: e }); } break; }
        case "moveToBench": { const f = this.find(x.self ), t = f && (yield* this.pickMon(p, "Choose a Benched Pokémon to move Energy to", where(p, true).filter(([, w]) => w !== f[1]))); if (f && t) { let c = a[0]?.[1] === "ALL" ? 99 : n(); for (const e of k.random ? this.rng.shuffle([...x.self .en]) : [...x.self .en]) if (c > 0 && (!type || e === type)) { this.moveEnergy(p, f[1], t[1], e); c--; } } break; }
        case "moveToActive": { const l = where(p, true).filter(([, w]) => this.mon(p, w) .en.some(e => !type || e === type)), ts = k.each ? l : [yield* this.pickMon(p, "Choose a Benched Pokémon to move Energy from", l)]; for (const t of ts) if (t) for (const e of [...this.mon(p, t[1]) .en]) if (!type || e === type) this.moveEnergy(p, t[1], "active", e); break; }
        case "gatherEnergy": { const f = this.find(x.self ); if (f) for (const [w, m] of this.inPlay(p)) if (m !== x.self) for (const e of [...m.en]) if (!type || e === type) this.moveEnergy(p, w, f[1], e); break; }
        case "benchRandom": { for (let c = n(); c > 0 && me.bench.includes(null); c--) { const l = me.deck.map((_, i) => i).filter(i => this.val(k.where, { ...x, v: { card: me.deck[i] } })); if (!l.length) break; const [z] = me.deck.splice(l[this.rng.below(l.length)], 1), i = me.bench.indexOf(null); me.bench[i] = this.fresh(z); this.emit({ t: "bench", p: p + 1, slot: i, ...this.info(z), from: "deck" }); } this.rng.shuffle(me.deck); break; }
        case "evolveRandom": { const m = (to === "PICKED" ? x.v.pickedMon : x.self)       , f = m && this.find(m); if (!f) break; const l = this.side[f[0]].deck.map((_, i) => i).filter(i => { const z = this.side[f[0]].deck[i]; return this.card(z).evolvesFrom === this.card(m.id).name && (!k.where || this.val(k.where, { ...x, v: { card: z } })); }); if (l.length) { const [z] = this.side[f[0]].deck.splice(l[this.rng.below(l.length)], 1); yield* this.evolve(f[0], f[1], z, true); this.rng.shuffle(this.side[f[0]].deck); } break; }
        case "millOpp": case "millSelf": { const q = s.name === "millOpp" ? o : p, d = this.side[q]; x.v.milled = 0; for (let c = n(); c > 0 && d.deck.length; c--) { const z = d.deck.shift() ; d.discard.push(z); this.emit({ t: "discard", p: q + 1, card: z, from: "deck" }); if (k.where && this.val(k.where, { ...x, v: { card: z } })) x.v.milled++; } break; }
        case "revealTop": { const top = me.deck.slice(0, n()); this.emit({ t: "reveal", p: p + 1, cards: top }); x.v.found = top.filter(z => this.val(k.where, { ...x, v: { card: z } })).length; this.rng.shuffle(me.deck); break; }
        case "takeTop": { const top = me.deck.splice(0, n()); this.emit({ t: "reveal", p: p + 1, cards: top }); for (const z of top) if (this.val(k.where, { ...x, v: { card: z } }) && me.hand.length < HAND_LIMIT) { me.hand.push(z); this.emit({ t: "draw", p: p + 1, card: z }); } else me.deck.push(z); if (!k.keep) this.rng.shuffle(me.deck); break; }
        case "fromPile": { for (let c = n(); c > 0 && me.hand.length < HAND_LIMIT; c--) { const l = me.discard.map((_, i) => i).filter(i => me.discard[i] !== x.id && (!k.where || this.val(k.where, { ...x, v: { card: me.discard[i] } }))); if (!l.length) break; const i = k.pick ? (yield* this.choose(p, "card", "Choose a card", l.map(j => ({ k: `pile${j}`, label: this.card(me.discard[j]).name, do: "pick", card: me.discard[j], n: j })))).n  : l[this.rng.below(l.length)], [z] = me.discard.splice(i, 1); me.hand.push(z); this.emit({ t: "recover", p: p + 1, card: z }); } break; }
        case "oppPileToBench": { const l = op.discard.map((z, i) => ({ z, i })).filter(({ z }) => this.card(z).stage === "basic"); if (!l.length || !op.bench.includes(null)) break; const q = yield* this.choose(p, "card", "Choose a Pokémon to put on their Bench", l.map(({ z, i }) => ({ k: `pile${i}`, label: this.card(z).name, do: "pick", card: z, n: i }))), [z] = op.discard.splice(q.n , 1), i = op.bench.indexOf(null); op.bench[i] = this.fresh(z); this.emit({ t: "bench", p: o + 1, slot: i, ...this.info(z), from: "discard" }); break; }
        case "discardHand": { x.v.paid = 0; const want = Math.min(n(), 10), up = !!k.upTo; for (let c = want; c > 0; c--) { const l = me.hand.map((z, i) => ({ z, i })).filter(({ z }) => !k.where || this.val(k.where, { ...x, v: { card: z } })); if (!l.length || (!up && l.length < c)) break; const os        = l.map(({ z, i }) => ({ k: `hand${i}`, label: this.card(z).name, do: "pick", card: z, n: i, hand: i })); if (up) os.push({ k: "done", label: "Done", do: "end" }); const q = yield* this.choose(p, "card", "Choose a card to discard", os); if (q.k === "done") break; const [z] = me.hand.splice(q.n , 1); me.discard.push(z); this.emit({ t: "discard", p: p + 1, card: z }); x.v.paid++; } break; }
        case "handToDeck": { x.v.paid = 0; for (let c = n(); c > 0; c--) { const l = me.hand.map((z, i) => ({ z, i })).filter(({ z }) => !k.where || this.val(k.where, { ...x, v: { card: z } })); if (!l.length) break; const q = yield* this.choose(p, "card", "Choose a card to shuffle into your deck", l.map(({ z, i }) => ({ k: `hand${i}`, label: this.card(z).name, do: "pick", card: z, n: i, hand: i }))); const [z] = me.hand.splice(q.n , 1); me.deck.push(z); this.emit({ t: "hand_to_deck", p: p + 1, card: z }); x.v.paid++; } this.rng.shuffle(me.deck); break; }
        case "oppRandomDiscard": case "oppRandomToDeck": for (let c = n(); c > 0; c--) { const l = op.hand.map((_, i) => i).filter(i => !k.where || this.val(k.where, { ...x, v: { card: op.hand[i] } })); if (!l.length) break; const [z] = op.hand.splice(l[this.rng.below(l.length)], 1); if (s.name === "oppRandomDiscard") { op.discard.push(z); this.emit({ t: "discard", p: o + 1, card: z }); } else { this.emit({ t: "reveal", p: o + 1, cards: [z] }); op.deck.push(z); this.rng.shuffle(op.deck); this.emit({ t: "hand_to_deck", p: o + 1, card: z }); } } break;
        case "oppHandToDeck": { this.emit({ t: "reveal", p: o + 1, cards: [...op.hand] }); const c = op.hand.map((z, i) => ({ z, i })).filter(({ z }) => !k.where || this.val(k.where, { ...x, v: { card: z } })); if (!c.length) break; const q = yield* this.choose(p, "card", "Choose a card to shuffle into their deck", c.map(({ z, i }) => ({ k: `hand${i}`, label: this.card(z).name, do: "pick", card: z, n: i }))); const [z] = op.hand.splice(q.n , 1); op.deck.push(z); this.rng.shuffle(op.deck); this.emit({ t: "hand_to_deck", p: o + 1, card: z }); break; }
        case "oppNewHand": { const c = n(); op.deck.push(...op.hand.splice(0)); this.rng.shuffle(op.deck); this.emit({ t: "hand", p: o + 1, cards: [] }); this.draw(o, c); break; }
        case "oppHandDownTo": while (op.hand.length > n()) { const q = yield* this.choose(o, "card", "Choose a card to discard", op.hand.map((z, i) => ({ k: `hand${i}`, label: this.card(z).name, do: "pick", card: z, n: i, hand: i }))); const [z] = op.hand.splice(q.n , 1); op.discard.push(z); this.emit({ t: "discard", p: o + 1, card: z }); } break;
        case "oppDraw": this.draw(o, n()); break;
        case "revealHand": this.emit({ t: "reveal", p: o + 1, cards: [...op.hand] }); break;
        case "peek": this.emit({ t: "reveal", p: p + 1, cards: me.deck.slice(0, n()) }); break;
        case "shuffleDeck": this.rng.shuffle(me.deck); break;
        case "discardOppTools": case "stowOppTools": for (const [w, m] of this.inPlay(o)) if ((w === "active" || k.each) && !this.safe(x, m)) while (m.tool) this.toolOff(o, w, m.tool, s.name === "stowOppTools" ? "deck" : "discard"); break;
        case "returnTools": for (const q of [0, 1]       ) for (const [w, m] of this.inPlay(q)) while (m.tool) this.toolOff(q, w, m.tool, "hand"); break;
        case "discardTool": { const m = x.self , f = this.find(m); if (f) this.toolOff(f[0], f[1], x.id ); break; }
        case "discardStadium": this.dropStadium(); break;
        case "lock": this.lock(a[0][1], o, this.turn + 1); break;
        case "guardTurn": this.guards.push({ p, n: n(), where: k.where, vs: k.vs?.[1], until: this.turn + 1 }); break;
        case "teamNextTurn": this.teamUp.push({ p, n: n(), at: this.turn + 2, type: k.type?.[1] }); break;
        case "turnCostLess": this.flags.less2.push({ n: n(), where: k.where }); break;
        case "sureHeads": this.sure = this.turn; break;
        case "endTurn": this.flags.over = true; break;
        case "laterDamage": { const t = k.pick ? yield* this.pickMon(p, "Choose a spot", where(o)) : [o, "active"]              ; if (t) this.late.push({ p: o, w: k.pick ? t[1] : null, m: k.pick ? null : op.act, n: a[0][1] === "ALL" ? 9999 : n(), at: this.turn + 1 }); break; }
        case "devolveOpp": if (op.act?.under.length && !this.safe(x, op.act)) { const m = op.act, z = m.id; m.id = m.under.pop() ; op.hand.push(z); m.used = {}; this.emit({ t: "devolve", p: o + 1, target: "active", ...this.info(m.id), back: z, hp: m.hp = this.maxHp(m) }); } break;
        case "bounce": case "shuffleAway": case "discardMon": { const who = from === "OPP" ? o : p, t = from === "OPP" ? (op.act && !this.safe(x, op.act) ? [o, "active"]               : null) : from === "SELF" ? this.find(x.self ) : yield* this.pickMon(p, "Choose a Pokémon", where(p, from === "BENCH")); x.v.paid = 0; if (!t) break; const m = this.mon(...t) , S = this.side[who], all = [...m.under, m.id];
          
          this.lose(who, t[1]); (s.name === "bounce" ? S.hand : s.name === "discardMon" ? S.discard : S.deck).push(...all); this.emit({ t: s.name === "bounce" ? "to_hand" : s.name === "discardMon" ? "to_discard" : "to_deck", p: who + 1, target: t[1] }); if (s.name === "shuffleAway") this.rng.shuffle(S.deck); x.v.paid = 1; break; }
        case "moveDamage": { const f = this.find(x.self ), t = k.fromActive ? (me.act?.dmg ? [p, "active"]               : null) : yield* this.pickMon(p, "Choose a Pokémon to move damage from", where(p).filter(([q, w]) => this.mon(q, w) .dmg > 0)); if (!t) break; const got = this.heal(t[0], t[1], n()); if (to === "OPP") { if (op.act) this.hurt(o, "active", got); } else if (f) this.hurt(f[0], f[1], got); break; }
        case "randomCondition": if (op.act && !this.safe(x, op.act)) { const l = (a[0][1]          ).split("|").filter(z => !op.act .st.includes(z)); if (l.length) this.afflict(x, o, l[this.rng.below(l.length)]); } break;
        case "copyAttack": { if (from === "OPP_CARDS") { const all = [...op.hand, ...op.deck].flatMap(z => (this.card(z).attacks ?? []).map((t     ) => [z, t])); if (!all.length || (x.v.deep ?? 0) > 1) break; const [z, t] = all[this.rng.below(all.length)]; this.emit({ t: "reveal", p: o + 1, cards: [z] }); yield* this.runAttack(z, t, { ...x, v: { cost: t.cost, h: 0, dealt: 0, struck: x.v.struck, deep: (x.v.deep ?? 0) + 1 } }); break; }
          const l               = (from === "OPP" ? [[ "active", op.act ]] : from === "OPP_ANY" ? this.inPlay(o) : this.inPlay(p).filter(([w, m]) => w !== "active" && (!k.where || this.val(k.where, { ...x, v: { subj: m } })))).filter(z => z[1]).flatMap(([, m]     ) => this.card(m.id).attacks.map((t     ) => [m, t])); if (!l.length || (x.v.deep ?? 0) > 1) break;
          const q = yield* this.choose(p, "attack", "Choose an attack to use", l.map(([m, t], i) => ({ k: `copy${i}`, label: `${t.name} (${this.card(m.id).name})`, do: "pick", n: i }))), [m, t] = l[q.n ]; if (k.pay && !this.canPay(x.self , t.cost)) break; yield* this.runAttack(m.id, t, { ...x, v: { cost: t.cost, h: 0, dealt: 0, deep: (x.v.deep ?? 0) + 1 } }); break; }
        case "choice": { const l = (a[0][1]          ).split("|"), q = yield* this.choose(p, "choice", "Choose one", l.map((z, i) => ({ k: `choice${i}`, label: z, do: "pick", n: i }))); x.v.pick = q.n; break; }
        case "damagePerEnergy": { const t = yield* this.pickMon(p, `Choose a Pokémon to take ${n()} damage for each of its Energy`, where(o)); if (t) this.hit(x, t[0], t[1], n() * this.mon(...t) .en.length); break; }
        case "peekEither": { const q = yield* this.choose(p, "choice", "Look at the top card of which deck?", [{ k: "mine", label: "Your deck", do: "pick", n: p }, { k: "theirs", label: "Your opponent's deck", do: "pick", n: o }]); this.emit({ t: "reveal", p: q.n  + 1, cards: this.side[q.n ].deck.slice(0, 1) }); break; }
        case "arrange": { const d = from === "OPP" ? op.deck : me.deck, top = d.splice(0, n()), back           = []; while (top.length) { const q = yield* this.choose(p, "card", back.length ? "Choose the next card" : "Choose the card to put on top", top.map((z, i) => ({ k: `top${i}`, label: this.card(z).name, do: "pick", card: z, n: i }))); back.push(...top.splice(q.n , 1)); } d.unshift(...back); break; }
        case "revealOppDeck": this.emit({ t: "reveal", p: o + 1, cards: op.deck.filter(z => this.val(k.where, { ...x, v: { card: z } })) }); break;
        case "peekOppHand": if (op.hand.length) this.emit({ t: "reveal", p: o + 1, cards: [op.hand[this.rng.below(op.hand.length)]] }); break;
        case "useSupporter": { const l = (from === "OPP_HAND" ? op.hand : op.deck).filter(z => this.card(z).trainer === "supporter" && this.card(z).name !== k.except?.[1]); if (!l.length || (x.v.deep ?? 0) > 2) break; const z = l[this.rng.below(l.length)]; if (from !== "OPP_HAND") this.rng.shuffle(op.deck); this.emit({ t: "reveal", p: o + 1, cards: [z] }); const b = this.part(z, "onPlay"), y      = { p, id: z, v: { deep: (x.v.deep ?? 0) + 1 } }; if (b && this.script(z).filter(q => q.name === "requires").every(q => this.val(q.args [0], y))) yield* this.exec(b, y); break; }
        case "discardMons": { x.v.paid = 0; for (let c = n(); c > 0; c--) { const l = where(p, true); if (!l.length) break; const q = yield { p, kind: "mon", prompt: "Discard a Benched Pokémon for more damage?", opts: [...l.map(([q, w]) => ({ k: `${q}:${w}`, label: this.card(this.mon(q, w) .id).name, do: "pick", at: [q, w]               })), { k: "done", label: "Done", do: "end" }] }; if (q.k === "done") break; const m = this.mon(...q.at ) ; this.lose(p, q.at [1]); me.discard.push(...m.under, m.id); this.emit({ t: "to_discard", p: p + 1, target: q.at [1] }); x.v.paid++; } break; }
        case "rerollZone": op.next = TYPES[this.rng.below(8)]; this.emit({ t: "zone", p: o + 1, now: op.cur, next: op.next }); break;
        case "recolorOpp": if (op.act?.en.length && !this.safe(x, op.act)) { const i = this.rng.below(op.act.en.length), was = op.act.en[i], now = TYPES[this.rng.below(8)]; op.act.en[i] = now; this.emit({ t: "recolor", p: o + 1, target: "active", from: was, type: now }); } break;
        case "scatterOut": { const got           = []; for (let c = n(); c > 0 && x.self .en.includes(type); c--) { const f = this.find(x.self ), t = f && (yield* this.pickMon(p, `Choose a Benched Pokémon to move ${cap(type)} Energy to`, where(p, true).filter(z => z[1] !== f[1] && !got.includes(z[1])))); if (!f || !t) break; got.push(t[1]); this.moveEnergy(p, f[1], t[1], type); } break; }
        case "spreadEnergy": { const f = this.find(x.self ); if (f) for (const e of [...x.self .en]) { const t = yield* this.pickMon(p, `Choose a Benched Pokémon to move ${cap(e)} Energy to`, where(p, true)); if (t) this.moveEnergy(p, f[1], t[1], e); } break; }
        case "blendEnergy": for (let c = 12; c > 0; c--) { const l = this.inPlay(p).flatMap(([w, m]) => [...new Set(m.en)].map(e => ({ k: `${w}:${e}`, label: `${cap(e)} from ${this.card(m.id).name}`, do: "pick", at: [p, w]               }))); if (!l.length || this.inPlay(p).length < 2) break; const q = yield { p, kind: "energy", prompt: "Move any Energy you like", opts: [{ k: "done", label: "Done", do: "end" }, ...l] }; if (q.k === "done") break; const t = yield* this.pickMon(p, "Choose where to move it", this.inPlay(p).filter(z => z[0] !== q.at [1]).map(z => [p, z[0]])); if (t) this.moveEnergy(p, q.at [1], t[1], q.k.split(":")[1]); } break;
        case "attachMixed": { const got           = []; for (let c = n(); c > 0; c--) { const l = [...new Set(me.energyOut)].filter(e => !got.includes(e)); if (!l.length || !where(p).length) break; const e = (yield* this.choose(p, "energy", "Choose Energy to attach", l.map(z => ({ k: `out:${z}`, label: cap(z), do: "pick" })))).k.slice(4), t = yield* this.pickMon(p, `Choose a Pokémon to attach ${cap(e)} Energy to`, where(p)); if (!t) break; got.push(e); me.energyOut.splice(me.energyOut.indexOf(e), 1); this.mon(...t) .en.push(e); this.emit({ t: "energy", p: p + 1, target: t[1], type: e }); } break; }
        case "stealEnergy": { const f = this.find(x.self ); if (f && op.act?.en.length) { const e = op.act.en[this.rng.below(op.act.en.length)]; op.act.en.splice(op.act.en.indexOf(e), 1); x.self .en.push(e); this.emit({ t: "steal_energy", p: p + 1, target: f[1], type: e }); } break; }
        case "oppPushEnergy": { const t = yield* this.pickMon(p, "Choose a Benched Pokémon to move Energy from", where(o, true).filter(([q, w]) => this.mon(q, w) .en.length > 0)); if (t) { const m = this.mon(...t) ; this.moveEnergy(o, t[1], "active", m.en[this.rng.below(m.en.length)]); } break; }
        case "prank": { const both = ([0, 1]       ).flatMap(q => this.side[q].hand.map((_, i) => [q, i]               )); if (!both.length) break; const [q, i] = both[this.rng.below(both.length)], [z] = this.side[q].hand.splice(i, 1); this.emit({ t: "reveal", p: q + 1, cards: [z] }); this.side[q].deck.push(z); this.rng.shuffle(this.side[q].deck); this.emit({ t: "hand_to_deck", p: q + 1, card: z }); break; }
        case "saveTurn": this.saves.push({ p, where: k.where, until: this.turn + 1 }); break;
        case "bounty": this.flags.bounty = k.where; break;
        case "extraMeteor": this.flags.draco += n(); break;
        case "muteAttack": if (op.act && !this.safe(x, op.act)) { const l = this.card(op.act.id).attacks; if (l.length) op.act.fx.push({ t: "NO_MOVE", until: this.turn + 1, s: l[this.rng.below(l.length)].name }); } break;
        case "fromOppPile": { const l = op.discard.map((_, i) => i).filter(i => this.val(k.where, { ...x, v: { card: op.discard[i] } })); if (l.length && me.hand.length < HAND_LIMIT) { const [z] = op.discard.splice(l[this.rng.below(l.length)], 1); me.hand.push(z); this.emit({ t: "take", p: p + 1, card: z }); } break; }
        case "oppBenchFromHand": { this.emit({ t: "reveal", p: o + 1, cards: [...op.hand] }); while (op.bench.includes(null)) { const l = op.hand.map((z, i) => ({ z, i })).filter(({ z }) => this.card(z).stage === "basic"); if (!l.length) break; const q = yield { p, kind: "card", prompt: "Choose Basic Pokémon to put on their Bench", opts: [...l.map(({ z, i }) => ({ k: `hand${i}`, label: this.card(z).name, do: "pick", card: z, n: i })), { k: "done", label: "Done", do: "end" }] }; if (q.k === "done") break; this.toBench(o, q.card ); } break; }
        case "conjure": if (me.hand.length < HAND_LIMIT) { const z = a[0][1]          ; me.hand.push(z); this.made++; this.emit({ t: "draw", p: p + 1, card: z }); } break;
        case "secondStrike": if (x.self) { yield* this.counter(x); yield* this.knockouts(); if (this.find(x.self) && op.act) { const b = op.act.dmg; this.hit(x, o, "active", n()); x.v.dealt += op.act.dmg - b; } } break;
        case "swapWithDeck": { const l = me.hand.map((z, i) => ({ z, i })).filter(({ z }) => this.val(k.where, { ...x, v: { card: z } })), d = me.deck.map((_, i) => i).filter(i => this.val(k.take, { ...x, v: { card: me.deck[i] } })); if (!l.length || !d.length) break;
          const q = yield* this.choose(p, "card", "Choose a card to trade in", l.map(({ z, i }) => ({ k: `hand${i}`, label: this.card(z).name, do: "pick", card: z, n: i, hand: i }))), [got] = me.deck.splice(d[this.rng.below(d.length)], 1), [z] = me.hand.splice(q.n , 1); me.deck.push(z); this.emit({ t: "hand_to_deck", p: p + 1, card: z }); me.hand.push(got); this.emit({ t: "draw", p: p + 1, card: got }); this.rng.shuffle(me.deck); break; }
        case "damageChosen": { const got          = []; for (let c = k.count ? this.num(k.count, x) : 1; c > 0; c--) { const t = yield* this.pickMon(p, `Choose a Pokémon to take ${n()} damage`, where(o, from === "OPP_BENCH").filter(z => !got.includes(z[1]))); if (!t) break; got.push(t[1]); } for (const w of got) this.hit(x, o, w, n()); break; }
        case "damageOppActive": if (op.act) this.hurt(o, "active", n()); break;
        case "damageSelf": { const f = this.find(x.self ); if (f) this.hurt(f[0], f[1], n()); break; }
        case "discardEnergy": { const m = x.self , w = this.find(m); if (!w) break; const had = m.en.length; const all = a[0][1] === "ALL"; let c = all ? m.en.length : n();
          while (c-- > 0) { const i = type ? m.en.indexOf(type) : m.en.length - 1; if (i < 0) break; this.dropEnergy(w[0], w[1], m.en[i]); } x.v.lost = (x.v.lost ?? 0) + had - m.en.length; break; }
        case "draw": this.draw(p, n()); break;
        case "drawUntil": { const q = x.v.turnOf ?? p; this.draw(q, n() - this.side[q].hand.length); break; }
        case "healPick": { const t = yield* this.pickMon(p, `Choose a Pokémon to heal ${n()}`, this.inPlay(p).filter(([, m]) => m.dmg > 0 || (k.cure && m.st.length)).map(([w]) => [p, w])); if (t) { this.heal(t[0], t[1], n()); if (k.cure) this.status(t[0], t[1], []); } break; }
        case "healActive": x.v.healed = this.heal(p, "active", n()); break;
        case "applyStatus": if (k.on?.[1] === "SELF") { const f = this.find(x.self ); if (f?.[1] === "active") this.afflict({ ...x, atk: false }, f[0], (a[0][1]          ).toLowerCase()); } else if (k.on?.[1] === "MINE") { if (me.act) this.afflict({ ...x, atk: false }, p, (a[0][1]          ).toLowerCase()); } else if (op.act && !this.safe(x, op.act)) this.afflict(x, o, (a[0][1]          ).toLowerCase()); break;
        case "addEffect": { const m = k.on?.[1] === "SELF" ? x.self  : op.act; if (m && !this.safe(x, m)) m.fx.push({ t: a[0][1], until: this.turn + (k.turns ? this.num(k.turns, x) : 1), n: k.n ? this.num(k.n, x) : undefined, s: k.s?.[1] }); break; }
        case "itemLock": this.lock("item", o, this.turn + 1); break;
        case "turnBoost": this.flags.boost.push({ n: n(), type: k.type?.[1], vs: k.vs?.[1], where: k.where }); break;
        case "turnRetreatLess": this.flags.less += n(); break;
        case "oppSwitch": { if (this.safe(x, op.act)) break; const t = yield* this.pickMon(o, "Choose your new Active Pokémon", where(o, true)); if (t) this.swap(o, t[1]); break; }
        case "gustWhere": { const t = yield* this.pickMon(p, "Choose which Pokémon to bring up", where(o, true)); if (t) this.swap(o, t[1]); break; }
        case "attachFromZone": { const f = to === "ACTIVE" ? (me.act ? [p, "active"]               : null) : this.find(x.self ); if (f) for (let i = 0; i < n(); i++) yield* this.zoneEnergy(f[0], f[1], type); break; }
        case "attachFromDiscard": for (let i = 0; i < n(); i++) { const j = me.energyOut.indexOf(type); if (j < 0 || !me.act) break; me.energyOut.splice(j, 1); me.act.en.push(type); this.emit({ t: "energy", p: p + 1, target: "active", type }); } break;
        case "moveEnergy": { const ts = type.split("|"), os        = where(p, true).map(([, w]) => [w, this.mon(p, w) ]                ).flatMap(([w, m]) => [...new Set(m.en.filter(e => ts.includes(e)))].map(e => ({ k: `${w}:${e}`, label: `${cap(e)} from ${this.card(m.id).name}`, do: "pick", at: [p, w]               })));
          if (os.length) { const c = yield* this.choose(p, "energy", "Choose Energy to move to your Active Pokémon", os); this.moveEnergy(p, c.at [1], "active", c.k.split(":")[1]); } break; }
        case "moveAllEnergyToSelf": { const f = this.find(x.self ); if (f) for (const [w, m] of this.inPlay(p)) if (m !== x.self) for (const e of [...m.en]) this.moveEnergy(p, w, f[1], e); break; }
        case "switchSelfIn": { const f = this.find(x.self ); if (f && f[1] !== "active") this.swap(p, f[1]); break; }
        case "takeRandom": { x.v.got = 0; const c = this.rng.shuffle(me.deck.map((_, i) => i).filter(i => !k.where || this.val(k.where, { ...x, v: { ...x.v, card: me.deck[i] } }))).slice(0, n()); for (const i of c.sort((q, r) => r - q)) if (me.hand.length < HAND_LIMIT) { const [z] = me.deck.splice(i, 1); me.hand.push(z); x.v.got++; this.emit({ t: "draw", p: p + 1, card: z }); } this.rng.shuffle(me.deck); break; }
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
          if (z.w) this.toolOff(z.p, z.w, z.id); else this.dropStadium(); break; }
        default: throw new Error(`script line "${s.name}" isn't known`);
      }
    }
  }

  // ---------- things that happen
          draw(p   , n        ) { const s = this.side[p]; while (n-- > 0 && s.deck.length && s.hand.length < HAND_LIMIT) { const c = s.deck.shift() ; s.hand.push(c); this.emit({ t: "draw", p: p + 1, card: c }); } }
          heal(p   , w       , n        )         { const m = this.mon(p, w); if (!m || this.uses("noHealing") && [...this.passives(null)].some(z => z[0].name === "noHealing")) return 0; const h = Math.min(n, m.dmg); m.dmg -= h; if (h) this.emit({ t: "heal", p: p + 1, target: w, amount: h }); return h; }
          status(p   , w       , now          ) { const m = this.mon(p, w) ; if (m.st.join() === now.join()) return; m.st = now; this.emit({ t: "status", p: p + 1, target: w, now: [...now] }); }
          afflict(x     , p   , st        ) { const m = this.side[p].act; if (!m || this.total("statusProof", m, p) > 0 || (st === "asleep" && this.total("sleepProof", m, p) > 0)) return; const rot = ["asleep", "confused", "paralyzed"]; if (rot.includes(st)) m.fx = m.fx.filter(f => f.t !== "DEEP_SLEEP"); this.status(p, "active", [...m.st.filter(z => z !== st && !(rot.includes(st) && rot.includes(z))), st]); }
          hurt(p   , w       , n        , atk = false) { const m = this.mon(p, w); if (!m || n <= 0) return; m.dmg += n; m.byAtk = atk; this.emit({ t: "damage", p: p + 1, target: w, amount: n }); }
  /** Attack damage: boosts and Weakness only count against the Active Pokémon. Outside an attack it is plain damage. */
          hit(x     , p   , w       , n        ) {
    if (n <= 0) return; const t = this.mon(p, w); if (!t) return; const foe = p !== x.p, me = x.self , pure = x.v.pure ?? 0;
    if (foe && w !== "active" && this.total("benchProof", t, p) > 0) return;
    if (x.atk && w === "active" && foe) {
      const ex = this.card(t.id).ex, fit = (type         , vs         ) => (!type || this.isType(me, type)) && (vs !== "ex" || ex);
      for (const b of this.flags.boost) if (fit(b.type, b.vs) && (!b.where || this.val(b.where, { p: x.p, self: me, v: { subj: me } }))) n += b.n;
      for (const b of this.teamUp) if (b.p === x.p && b.at === this.turn && fit(b.type)) n += b.n;
      if (this.uses("boostDamage")) for (const [s, q, m] of this.passives(null)) if (s.name === "boostDamage" && (!m || q === x.p) && this.match(s, me, x.p) && fit(undefined, s.kw?.vs?.[1])) n += this.num(s.args [0], x);
      n += this.total("boostSelf", me, x.p); for (const f of me.fx) if (f.until >= this.turn && (f.t === "WEAKEN" || (f.t === "PLUS" && f.s === x.v.move))) n += f.t === "PLUS" ? f.n  : -f.n ;
      n -= this.total("weakenOpp", me, x.p); if (n <= 0) return;
      const c = this.card(me.id), weak = this.card(t.id).weakness; if (pure !== 1 && pure !== 3 && weak && this.types(me).includes(weak) && !t.fx.some(f => f.t === "NO_WEAK" && f.until >= this.turn)) { if (this.stadium && !(c.mega && c.ex) && this.script(this.stadium.id).some(z => z.name === "doubleWeakness")) n *= 2; else n += 20; }
    }
    if (x.atk && foe && !(pure && w === "active" && pure !== 3)) {
      const live = t.fx.filter(f => f.until >= this.turn), aEx = this.card(me.id).ex, aBasic = this.card(me.id).stage === "basic";
      if (live.some(f => f.t === "IMMUNE" || f.t === "PREVENT" || (f.t === "PREVENT_BASIC" && aBasic))) return;
      if (aEx && this.total("exProof", t, p) > 0) return;
      for (const f of live) if (f.t === "TAKE_LESS" || (f.t === "TAKE_LESS_EX" && aEx)) n -= f.n ; else if (f.t === "TAKE_MORE") n += f.n ;
      for (const g of this.guards) if (g.p === p && g.until === this.turn && (!g.vs || aEx) && (!g.where || this.val(g.where, { p, self: t, v: { subj: t } }))) n -= g.n;
      n -= this.total("takeLess", t, p); for (const ty of this.types(me)) n -= this.total("takeLessFrom" + cap(ty), t, p);
      if (n > 0 && this.total("coinGuard", t, p) > 0 && this.flip(p)) n -= this.total("coinGuard", t, p);
      if (live.some(f => f.t === "SMALL_PROOF" && n <= f.n )) return; if (n <= 0) return;
      if (this.total("disguise", t, p) > 0 && !t.used.disguise) { t.used.disguise = 1; return; }
    }
    if (x.atk && foe && w === "active") { t.hurtOn = this.turn; (x.v.struck ??= new Map             ()).set(t, (x.v.struck.get(t) ?? 0) + n); }
    this.hurt(p, w, n, x.atk);
  }
          dropEnergy(p   , w       , e        ) { const m = this.mon(p, w) ; m.en.splice(m.en.indexOf(e), 1); this.side[p].energyOut.push(e); this.emit({ t: "discard_energy", p: p + 1, target: w, type: e }); }
          moveEnergy(p   , a       , b       , e        ) { const m = this.mon(p, a) ; m.en.splice(m.en.indexOf(e), 1); this.mon(p, b) .en.push(e); this.emit({ t: "move_energy", p: p + 1, from: a, target: b, type: e }); }
  ;       *zoneEnergy(p   , w       , e        )    { const m = this.mon(p, w) ; m.en.push(e); this.emit({ t: "energy", p: p + 1, target: w, type: e }); if (w === "active" && m.fx.some(f => f.t === "DROWSY" && f.until >= this.turn)) this.afflict({ p, v: {} }, p, "asleep"); const foe = this.side[1 - p].act; if (foe) for (const z of this.ability(foe)) if (z.name === "zoneShock") this.hurt(p, w, this.num(z.args [0], { p, v: {} })); yield* this.trigger("ZONE_ENERGY", p, m, { attachedType: cap(e) }); }
          leaveActive(m     ) { m.st = []; m.fx = []; }
          swap(p   , w       ) { const s = this.side[p], a = s.act , b = this.mon(p, w) ; this.leaveActive(a); this.put(p, w, a); s.act = b; b.moved = this.turn; this.emit({ t: "switch", p: p + 1, with: Number(w[5]) }); }
          lose(p   , w       ) { const m = this.mon(p, w) , s = this.side[p]; s.energyOut.push(...m.en); for (const t of [m.tool, m.tool2]) if (t) s.discard.push(t); this.put(p, w, null); }
          dropStadium() { if (!this.stadium) return; this.side[this.stadium.p].discard.push(this.stadium.id); this.emit({ t: "stadium_off", p: this.stadium.p + 1, card: this.stadium.id }); this.stadium = null; }
          pickEnergy(p   ) { const t = this.side[p].types; return t[this.rng.below(t.length)]; }
          fresh(id        )      { return { id, under: [], dmg: 0, en: [], tool: null, st: [], since: this.turn, used: {}, fx: [], byAtk: false }; }
          info(id        ) { const c = this.card(id); return { card: id, name: c.name, hp: c.hp }; }
  ;       *evolve(p   , w       , id        , deck = false)    {
    const m = this.mon(p, w) ; m.evoFrom = this.card(m.id).name; m.attacked = false; m.under.push(m.id); m.id = id; m.since = this.turn; m.fx = []; m.st = []; m.used = {};
    this.emit({ t: "evolve", p: p + 1, target: w, ...this.info(id), hp: m.hp = this.maxHp(m), ...(deck ? { from: "deck" } : {}) }); if (!deck) yield* this.trigger("EVOLVED", p, m);
  }
  /** Runs `when EVENT, {...}` lines. With a Pokémon: only its own ability and Tool. Without: everything p has in play. */
  ;       *trigger(ev        , p   , only      , v                      = {})    {
    if (!this.uses("when " + ev)) return;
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
          koBy = false;
          end(w           , why        )        { this.sync(); this.winner = w; this.why = why; this.emit({ t: "win", p: w, why }); throw new Over(); }
  /** Tells the log when a Pokémon's HP changes because of something else in play. */
          sync() { for (const p of [0, 1]       ) for (const [w, m] of this.inPlay(p)) { const h = this.maxHp(m); if ((m.hp ?? this.card(m.id).hp) !== h) this.emit({ t: "hp", p: p + 1, target: w, hp: h }); m.hp = h; } }
  ;       *knockouts()    {
    this.sync();
    for (const p of [this.who === 0 ? 1 : 0, this.who]       ) for (const [w, m] of this.inPlay(p)) if (m.dmg >= this.maxHp(m)) {
      if (m.byAtk && this.saves.some(z => z.p === p && z.until === this.turn && this.val(z.where, { p, self: m, v: { subj: m } }))) { this.emit({ t: "heal", p: p + 1, target: w, amount: m.dmg - this.maxHp(m) + 10 }); m.dmg = this.maxHp(m) - 10; continue; }
      if (m.byAtk && this.total("guts", m, p) > 0 && this.flip(p)) { this.emit({ t: "heal", p: p + 1, target: w, amount: m.dmg - this.maxHp(m) + 10 }); m.dmg = this.maxHp(m) - 10; continue; }
      if (m.byAtk && p !== this.who) yield* this.trigger("KNOCKED_OUT", p, m);
      if (this.mon(p, w) !== m) continue; const c = this.card(m.id), none = this.total("coinNoPoints", m, p) > 0 && this.flip(p), n = none || this.lockedOut("points", (1 - p)     ) ? 0 : c.mega && c.ex ? 3 : c.ex ? 2 : 1, all = [...m.under, m.id], keep = m.byAtk && p !== this.who && this.total("rescue", m, p) > 0, B = this.flags.bounty, more = n && B && w === "active" && p !== this.who && m.byAtk && this.side[this.who].act && this.val(B, { p: this.who, self: this.side[this.who].act , v: { subj: this.side[this.who].act } }) ? 1 : 0;
      this.lose(p, w); this.side[p][keep ? "hand" : "discard"].push(...all); this.emit({ t: "ko", p: p + 1, target: w, ...(keep ? { to: "hand" } : {}) }); this.koTurn.push({ turn: m.byAtk && p !== this.who ? this.turn : -9, p, id: m.id }); if (n) { this.side[1 - p].pts += n + more; this.ptsAt.push({ turn: this.turn, p: (1 - p)     , n: n + more }); this.emit({ t: "point", p: 2 - p, amount: n + more }); }
      if (p !== this.who && m.byAtk && this.side[this.who].act) { this.koBy = true; yield* this.trigger("KO_FOE", this.who, this.side[this.who].act ); }
    }
    const won = ([0, 1]       ).map(p => this.side[p].pts >= 3 || !this.inPlay((1 - p)     ).length);
    if (won[0] && won[1]) this.end(0, "Both players won at once"); if (won[0] || won[1]) { const p = won[0] ? 0 : 1; this.end((p + 1)         , this.side[p].pts >= 3 ? "3 points" : "No Pokémon left to fight"); }
    for (const p of [0, 1]       ) if (!this.side[p].act) { const t = yield* this.pickMon(p, "Choose your new Active Pokémon", this.inPlay(p).map(([w]) => [p, w])); this.side[p].act = this.mon(p, t [1]); this.side[p].act .moved = this.turn; this.put(p, t [1], null); this.emit({ t: "promote", p: p + 1, from: Number(t [1][5]) }); }
  }

  // ---------- what a player may do
          stageOk(p   , m     ) { return this.turn > 2 && m.since < this.turn; }
          candy(p   )        {
    const s = this.side[p]; if (this.lockedOut("evolve", p)) return []; return this.inPlay(p).filter(([w, m]) => !(w === "active" && this.foeHas(p, "noActiveEvolve")) && this.card(m.id).stage === "basic" && this.stageOk(p, m)).flatMap(([w, m]) => [...new Set(s.hand)].filter(h => { const c = this.card(h); return c.stage === "stage2" && Object.values(this.mids(c.evolvesFrom)).includes(this.card(m.id).name); }).map(h => ({ k: `candy:${w}:${h}`, label: `${this.card(m.id).name} into ${this.card(h).name}`, do: "pick", at: [p, w]              , card: h })));
  }
          mids(stage1        )           { let c = MIDS.get(this.db); if (!c) MIDS.set(this.db, c = {}); return c[stage1] ??= [...new Set(Object.values(this.db.cards).filter((c     ) => c.name === stage1 && c.evolvesFrom).map((c     ) => c.evolvesFrom))]            ; }
          foeHas(p   , line        ) { return this.uses(line) && this.inPlay((1 - p)     ).some(z => this.ability(z[1]).some(y => y.name === line)); }
          foeActive(p   , line        ) { const m = this.side[1 - p].act; return !!m && this.ability(m).some(z => z.name === line); }
          toolRoom(m     ) { return !m.tool || (!m.tool2 && this.ability(m).some(z => z.name === "twoTools")); }
          playable(p   , id        )          {
    const c = this.card(id), s = this.script(id), x      = { p, id, v: {} }; if (!s.length) return false;
    if (c.trainer === "supporter" && this.flags.supporter) return false; if (this.lockedOut("trainer", p) || this.lockedOut(c.trainer, p) || (c.trainer === "supporter" && this.foeActive(p, "noSupporters")) || (c.trainer === "stadium" && this.foeActive(p, "noStadiums"))) return false; if (c.trainer === "tool" && this.uses("noTools") && [...this.passives(null)].some(z => z[0].name === "noTools")) return false;
    if (c.trainer === "tool") return this.inPlay(p).some(([, m]) => this.toolRoom(m));
    if (c.trainer === "stadium") return !this.flags.stadium && (!this.stadium || this.card(this.stadium.id).name !== c.name);
    if (this.part(id, "onPlay")?.some(z => z.name === "rareCandy")) return this.candy(p).length > 0;
    return s.filter(z => z.name === "requires").every(z => this.val(z.args [0], x));
  }
          turnOpts(p   )        {
    const s = this.side[p], o        = [], a = s.act , seen = new Set        (), nm = (m     ) => this.card(m.id).name;
    s.hand.forEach((id, i) => {
      if (seen.has(id)) return; seen.add(id); const c = this.card(id);
      if (c.trainer === "fossil") { if (s.bench.includes(null) && !this.lockedOut("item", p) && !this.lockedOut("trainer", p)) o.push({ k: `bench:${id}`, label: `Bench ${c.name}`, do: "bench", hand: i, card: id }); }
      else if (c.kind === "pokemon") {
        if (c.stage === "basic") { const f = s.bench.indexOf(null); if (f >= 0) o.push({ k: `bench:${id}`, label: `Bench ${c.name}`, do: "bench", hand: i, card: id }); }
        else if (!this.lockedOut("evolve", p)) for (const [w, m] of this.inPlay(p)) if ((nm(m) === c.evolvesFrom || (c.evolvesFrom === "Eevee" && this.ability(m).some(z => z.name === "eeveeEvolve"))) && !(w === "active" && this.foeHas(p, "noActiveEvolve")) && (this.stageOk(p, m) || (w === "active" && this.ability(m).some(z => z.name === "evolveEarly")))) o.push({ k: `evolve:${id}:${w}`, label: `Evolve ${nm(m)} into ${c.name}`, do: "evolve", hand: i, card: id, at: [p, w] });
      } else if (this.playable(p, id)) {
        if (c.trainer === "tool") for (const [w, m] of this.inPlay(p)) { if (this.toolRoom(m)) o.push({ k: `tool:${id}:${w}`, label: `Attach ${c.name} to ${nm(m)}`, do: "tool", hand: i, card: id, at: [p, w] }); }
        else o.push({ k: `play:${id}`, label: `Play ${c.name}`, do: c.trainer, hand: i, card: id });
      }
    });
    if (s.cur && !this.flags.energy) for (const [w, m] of this.inPlay(p)) if (!(w === "active" && this.lockedOut("activeEnergy", p))) o.push({ k: `energy:${w}`, label: `Attach ${cap(s.cur)} Energy to ${nm(m)}`, do: "energy", at: [p, w] });
    for (const [w, m] of this.inPlay(p)) { if (this.card(m.id).trainer === "fossil" && this.inPlay(p).length > 1) o.push({ k: `fossil:${w}`, label: `Discard ${nm(m)}`, do: "ability", n: -1, at: [p, w] }); const b = this.ability(m); if (b.some(z => z.name === "onActivate") && (m.used.ability !== this.turn || b.some(z => z.name === "often")) && b.filter(z => z.name === "requires").every(z => this.val(z.args [0], { p, self: m, v: {} }))) o.push({ k: `ability:${w}`, label: `${nm(m)}: ${this.card(m.id).abilities[0].name}`, do: "ability", at: [p, w] }); }
    if (this.stadium) { const b = this.script(this.stadium.id); if (b.some(z => z.name === "onActivate") && this.stadiumUsed !== this.turn && b.filter(z => z.name === "requires").every(z => this.val(z.args [0], { p, v: {} }))) o.push({ k: "stadium", label: `Use ${this.card(this.stadium.id).name}`, do: "stadiumUse" }); }
    if (!this.flags.retreat && this.card(a.id).trainer !== "fossil" && !a.fx.some(f => f.t === "NO_RETREAT" && f.until >= this.turn) && s.bench.some(Boolean) && !a.st.includes("asleep") && !a.st.includes("paralyzed") && this.power(a).length >= this.retreatCost(p)) o.push({ k: "retreat", label: `Retreat ${nm(a)} (${this.retreatCost(p)} Energy)`, do: "retreat", at: [p, "active"] });
    if (!a.st.includes("asleep") && !a.st.includes("paralyzed")) this.attacksOf(a).forEach(([src, t], i) => { if (this.canPay(a, this.cost(a, t)) && !this.blocked(a, t.name) && this.canUse(p, a, t, src)) o.push({ k: `attack:${i}`, label: `${t.name}${t.damage ? ` (${t.damage})` : ""}`, do: "attack", n: i, at: [p, "active"] }); });
    o.push({ k: "end", label: "End turn", do: "end" }); return o;
  }
          stadiumUsed = 0;
          canUse(p   , m     , t     , src        ) { return (this.part(src, "move", t.name) ?? []).filter(z => z.name === "requires").every(z => this.val(z.args [0], { p, self: m, v: {} })); }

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
      this.flags = { energy: false, supporter: false, retreat: false, stadium: false, less: 0, boost: [], over: false, less2: [], again: {}, draco: 0, bounty: null };
      this.emit({ t: "turn", p: p + 1 });
      if (this.turn > 1) { s.cur = s.next; s.next = this.pickEnergy(p); } this.emit({ t: "zone", p: p + 1, now: s.cur, next: s.next });
      this.draw(p, 1); yield* this.trigger("TURN_START", p);
      for (;;) { const o = yield { p, kind: "turn", prompt: `${s.name}'s turn`, opts: this.turnOpts(p) }; if (o.do === "end") break; if (o.do === "attack") { yield* this.attack(p, o.n ); break; } yield* this.act(p, o); yield* this.knockouts(); if (this.flags.over) break; }
      yield* this.knockouts();
      yield* this.trigger("TURN_END", p); yield* this.trigger("OPP_TURN_END", (1 - p)     ); yield* this.trigger("EVERY_TURN_END", p); yield* this.trigger("EVERY_TURN_END", (1 - p)     ); yield* this.knockouts();
      for (const z of this.late.filter(z => z.at === this.turn)) { const f = z.m ? this.find(z.m) : this.mon(z.p, z.w ) ? [z.p, z.w ]               : null; if (f && (!z.m || f[1] === "active")) this.hurt(f[0], f[1], Math.min(z.n, this.maxHp(this.mon(...f) ))); } this.late = this.late.filter(z => z.at > this.turn); yield* this.knockouts();
      s.cur = null; this.checkup(p); yield* this.trigger("CHECKUP", p); yield* this.trigger("CHECKUP", (1 - p)     ); yield* this.knockouts(); this.guards = this.guards.filter(g => g.until > this.turn); this.saves = this.saves.filter(g => g.until > this.turn);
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
      case "tool": { out(); const m = this.mon(...o.at ) ; if (m.tool) m.tool2 = id; else m.tool = id; this.emit({ t: "tool", p: p + 1, target: o.at [1], card: id, hp: m.hp = this.maxHp(m) }); break; }
      case "stadium": out(); this.dropStadium(); this.stadium = { id, p }; this.flags.stadium = true; this.emit({ t: "stadium", p: p + 1, card: id }); break;
      case "supporter": case "item": if (o.do === "supporter") this.flags.supporter = true; out(); s.discard.push(id); this.emit({ t: o.do, p: p + 1, card: id, name: this.card(id).name }); yield* this.exec(this.part(id, "onPlay") , { p, id, v: {} }); break;
      case "ability": { const m = this.mon(...o.at ) ; if (o.n === -1) { const all = [m.id]; this.lose(p, o.at [1]); s.discard.push(...all); this.emit({ t: "to_discard", p: p + 1, target: o.at [1] }); break; } m.used.ability = this.turn; this.emit({ t: "ability", p: p + 1, card: m.id, name: this.card(m.id).abilities[0].name }); yield* this.exec(this.block(this.ability(m).find(z => z.name === "onActivate") .args [0]), { p, self: m, id: m.id, v: {} }); break; }
      case "stadiumUse": this.stadiumUsed = this.turn; yield* this.exec(this.block(this.script(this.stadium .id).find(z => z.name === "onActivate") .args [0]), { p, v: {} }); break;
      case "retreat": { this.flags.retreat = true; const a = s.act ; let c = this.retreatCost(p);
        const t = yield* this.pickMon(p, "Choose your new Active Pokémon", this.inPlay(p).filter(([w]) => w !== "active").map(([w]) => [p, w]));
        while (c-- > 0 && a.en.length) { const e = yield* this.choose(p, "energy", "Choose Energy to discard", [...new Set(a.en)].map(z => ({ k: `pay:${z}`, label: cap(z), do: "pick" }))); const z = e.k.slice(4); c -= this.power(a).filter(y => y === z).length / a.en.filter(y => y === z).length - 1; this.dropEnergy(p, "active", z); }
        this.swap(p, t [1]); { const foe = this.side[1 - p].act; if (foe) for (const f of foe.fx) if (f.t === "TRAP" && f.until >= this.turn) this.hurt(p, "active", f.n , true); } break; }
    }
  }
  ;       *attack(p   , i        )    {
    const m = this.side[p].act , [src, t] = this.attacksOf(m)[i], x      = { p, self: m, id: m.id, atk: true, v: { cost: t.cost } };
    const shown     = { t: "attack", p: p + 1         , card: m.id, name: t.name, damage: 0, type: this.card(m.id).type }; this.emit(shown); const from = this.events.length;
    x.v.move = t.name; x.v.h = 0; x.v.dealt = 0;
    if (m.st.includes("confused") || m.fx.some(f => f.t === "ATTACK_FLIP" && f.until >= this.turn)) { const c = this.toss(p, 1)[0]; if (c === "tails") { this.emit({ t: "miss", p: p + 1 }); return; } }
    this.moves.push({ turn: this.turn, p, name: t.name }); yield* this.runAttack(src, t, x); m.attacked = true; yield* this.counter(x);
    shown.damage = this.events.slice(from).filter(e => e.t === "damage" && e.p === 2 - p && e.target === "active").reduce((n, e) => n + e.amount, 0);
  }
  /** What happens to an attacker for the damage it did: Rocky Helmet and the like. */
  ;       *counter(x     )    {
    const p = x.p, hit = x.v.struck                                ; if (!hit) return; const l = [...hit]; hit.clear();
    for (const [z, n] of l) if (this.find(z)) { for (const f of z.fx) if (f.t === "THORNS" && f.until >= this.turn && this.side[p].act) this.hurt(p, "active", f.n ); yield* this.trigger("DAMAGED", (1 - p)     , z, { took: n }); }
  }
  ;       *runAttack(id        , t     , x     )    {
    const b = this.part(id, "move", t.name), on = b?.find(z => z.name === "onAttack");
    yield* this.exec(on ? this.block(on.args [0]) : [{ name: "damage", args: [["num", parseInt(t.damage) || 0]] }], x);
  }
          checkup(p   ) {
    for (const q of [p, 1 - p]       ) { const m = this.side[q].act; if (!m) continue; let st = [...m.st];
      if (st.includes("poisoned")) this.hurt(q, "active", 10 + this.total("poisonMore", m, q) + (m.fx.find(f => f.t === "TOXIC")?.n ?? 0));
      if (st.includes("burned")) { this.hurt(q, "active", 20); if (this.flip(q)) st = st.filter(z => z !== "burned"); }
      if (st.includes("asleep") && (m.fx.some(f => f.t === "DEEP_SLEEP") ? this.toss(q, 2).every(z => z === "heads") : this.flip(q))) st = st.filter(z => z !== "asleep");
      if (q === p) st = st.filter(z => z !== "paralyzed");
      this.status(q, "active", st); }
  }
          flip(p   ) { const c = this.rng.coin(); this.emit({ t: "coin", p: p + 1, results: [c] }); return c === "heads"; }
}
