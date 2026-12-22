// Built from src/bot.ts by tools/build_site.mjs. Edit that file instead.
// A simple computer player: scores each option it is offered. It never looks at hidden cards.
                                                     
                                         
import { Rng } from "./rng.js";
export function botPick(g      , rng     )         {
  const a = g.ask , p = a.p, o = (1 - p)     , me = g.side[p], op = g.side[o], card = (id        ) => g.card(id);
  const best = (m     ) => Math.max(0, ...card(m.id).attacks.map((t     ) => (parseInt(t.damage) || 10) * (t.damage.endsWith("×") ? 2 : 1)));
  const now = (m     ) => Math.max(0, ...card(m.id).attacks.filter((t     ) => g.canPay(m, g.cost(m, t))).map((t     ) => parseInt(t.damage) || 10));
  const need = (m     ) => Math.min(9, ...card(m.id).attacks.filter((t     ) => (parseInt(t.damage) || 10) >= best(m) * .5).map((t     ) => Math.max(0, t.cost.length - m.en.length)));
  const left = (m     ) => g.maxHp(m) - m.dmg, worth = (m     ) => (card(m.id).ex ? 2 : 1) + (card(m.id).mega ? 1 : 0);
  const value = (m     ) => now(m) * 1.2 + best(m) * .3 + left(m) * .4 - need(m) * 15;
  const score = (x     )         => {
    const m = x.at ? g.mon(...x.at) : null, c = x.card ? card(x.card) : null; if (x.k === "done") return a.kind === "mon" ? -.5 : a.kind === "energy" ? 5 : 0;
    if (a.kind === "mon" && a.prompt.startsWith("Discard a Benched")) return op.act && m && now(me.act ) < left(op.act) && left(op.act) <= now(me.act ) + 80 ? -need(m) - 1 + 5 - worth(m) : -1;
    if (a.kind === "may" && a.prompt.includes("Flip again")) return (x.k === "yes") === a.prompt.startsWith("0 ") ? 1 : 0; if (a.kind === "choice") return 1; if (a.kind === "attack") return parseInt(/\d+/.exec(x.label)?.[0] ?? "0");
    if (a.kind === "setup") return c.hp + (c.ex ? 20 : 0) - c.attacks[0]?.cost.length * 10;
    if (a.kind === "may") return x.k === "yes" ? (me.act && now(me.act) >= 60 && a.prompt.includes("Legendary Drive") ? -1 : 1) : 0;
    if (a.kind === "card") return c.kind === "pokemon" ? (c.stage === "basic" ? 20 : 40) + (c.ex ? 10 : 0) : c.trainer === "supporter" ? 30 : 15;
    if (a.kind === "mon" && m) {
      if (x.at [0] === o) return a.p === o ? value(m) : (parseInt(/\d+/.exec(a.prompt)?.[0] ?? "0") >= left(m) ? 200 : 0) + worth(m) * 40 - left(m) * .5;
      return a.prompt.includes("heal") ? m.dmg + (m === me.act ? 10 : 0) : a.prompt === "Choose a Pokémon" ? m.dmg - now(m) : a.prompt.includes("evolve") ? 50 : value(m);
    }
    if (a.kind !== "turn" && a.kind !== "setupBench") return a.kind === "gear" ? (x.at?.[0] === p ? -1 : 1) : 1;
    switch (x.do) {
      case "bench": return c.ex ? 95 : 90; case "evolve": return 100; case "ability": return m && x.label.includes("Shadow Void") ? -1 : m && x.label.includes("Roar") ? (left(m) > 30 && need(m) > 0 ? 88 : -1) : 88;
      case "energy": return 70 + (need(m ) > 0 ? 10 - need(m ) * 2 : -8) + best(m ) * .06 + (m === me.act ? 4 : 0);
      case "tool": return 60 + (m === me.act ? 2 : 0) + (card(m .id).ex ? 1 : 0); case "stadium": return 58; case "stadiumUse": return me.cur === me.next ? -1 : -1;
      case "supporter": case "item": {
        const n = c.name; if (n === "Copycat") return op.hand.length > me.hand.length ? 80 : -1; if (/Turo|Ilima/.test(n)) return -1; if (n === "X Speed") return -1; if (n === "Field Blower") return -1;
        if (/Sabrina|Cyrus|Provocation/.test(n)) return me.act && now(me.act) >= 40 && op.act && left(op.act) > now(me.act) ? 66 : -1; if (/Giovanni|Korrina/.test(n)) return me.act && now(me.act) > 0 ? 64 : -1;
        if (/Potion|Lady|Ice Pop/.test(n)) return me.act && me.act.dmg >= 20 ? 63 : -1; return /Ball|Candy|Canari|Clemont|Feather|Patch/.test(n) ? 98 : 85; }
      case "retreat": { const b = me.bench.filter(Boolean)         , t = Math.max(...b.map(value)); return me.act && now(me.act) === 0 && b.some(z => now(z) > 0) && t > value(me.act) ? 45 : -1; }
      case "attack": return 20 + (parseInt(g.attacksOf(me.act )[x.n ][1].damage) || 8) * .1; case "end": return 0;
    } return 0;
  };
  let top = -1e9, pick        = []; for (const x of a.opts) { const s = score(x); if (s > top) { top = s; pick = [x]; } else if (s === top) pick.push(x); }
  return pick[rng.below(pick.length)].k;
}
