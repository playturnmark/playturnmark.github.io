// Built from src/replay.ts by tools/build_site.mjs. Edit that file instead.
// A replay keeps BOTH what players chose (actions) and what happened (events).
// Viewing uses events only, so old links keep working after rules or cards are fixed.
                                      
                                                              
                                                            
                      
                                                                 
                                                                                                  
                                                                                    
                                                                        
                                                                                                     
                                                            
  
                                                                                                                                                   
                                                                                                                    
                                                                                                                               

const side = ()       => ({ active: null, bench: [null, null, null], hand: [], discard: [], points: 0 });
export const newBoard = ()        => ({ turn: 0, toPlay: 0, sides: [side(), side()], stadium: null, winner: null });

export function apply(b       , e    )        {
  const s = e.p ? b.sides[e.p - 1] : b.sides[0];
  const get = (w       , o = s)      => { const m = w === "active" ? o.active : o.bench[Number(w[5])]; if (!m) throw new Error(`${e.t}: nothing in ${w}`); return m; };
  const set = (w       , m            , o = s) => { if (w === "active") o.active = m; else o.bench[Number(w[5])] = m; };
  const fromHand = (c        ) => { let i = s.hand.indexOf(c); if (i < 0) i = s.hand.indexOf("?"); if (i >= 0) s.hand.splice(i, 1); };
  const mon = ()      => ({ card: e.card, under: [], hp: e.hp, damage: 0, energy: [], status: [] });
  switch (e.t) {
    case "turn": b.turn++; b.toPlay = e.p ; break;
    case "hand": s.hand = e.cards.map((c     ) => c.card ?? "?"); break;
    case "draw": s.hand.push(e.card ?? "?"); break;
    case "active": fromHand(e.card); set("active", mon()); break;
    case "bench": if (e.from === "discard") s.discard.splice(s.discard.lastIndexOf(e.card), 1); else if (!e.from) fromHand(e.card); set(`bench${e.slot}`         , mon()); break;
    case "hp": get(e.target).hp = e.hp; break;
    case "recolor": { const en = get(e.target).energy; en[en.indexOf(e.from)] = e.type; break; }
    case "steal_energy": { const en = get("active", b.sides[2 - e.p ]).energy; en.splice(en.indexOf(e.type), 1); get(e.target).energy.push(e.type); break; }
    case "take": { const d = b.sides[2 - e.p ].discard; d.splice(d.lastIndexOf(e.card), 1); s.hand.push(e.card); break; }
    case "hand_to_deck": fromHand(e.card); break;
    case "devolve": { const m = get(e.target); m.under.pop(); m.card = e.card; m.hp = e.hp; s.hand.push(e.back); break; }
    case "evolve": { if (!e.from) fromHand(e.card); const m = get(e.target); m.under.push(m.card); m.card = e.card; m.hp = e.hp; m.status = []; break; }
    case "move_energy": { const a = get(e.from).energy; a.splice(a.indexOf(e.type), 1); get(e.target).energy.push(e.type); break; }
    case "energy": get(e.target).energy.push(e.type); break;
    case "discard_energy": { const m = get(e.target), i = m.energy.indexOf(e.type); if (i < 0) throw new Error(`no ${e.type} energy to discard`); m.energy.splice(i, 1); break; }
    case "supporter": case "item": fromHand(e.card); s.discard.push(e.card); break;
    case "tool": fromHand(e.card); { const m = get(e.target); if (m.tool) m.tool2 = e.card; else m.tool = e.card; m.hp = e.hp ?? m.hp; break; }
    case "tool_off": { const m = get(e.target), z = e.card ?? m.tool ; (e.to === "hand" ? s.hand : e.to === "deck" ? [] : s.discard).push(z); if (m.tool2 === z && m.tool !== z) delete m.tool2; else { if (m.tool2) m.tool = m.tool2; else delete m.tool; delete m.tool2; } m.hp = e.hp ?? m.hp; break; }
    case "stadium": fromHand(e.card); b.stadium = e.card; break;
    case "stadium_off": b.stadium = null; s.discard.push(e.card); break;
    case "recover": s.discard.splice(s.discard.lastIndexOf(e.card), 1); s.hand.push(e.card); break;
    case "discard": if (!e.from) fromHand(e.card); s.discard.push(e.card); break;
    case "to_hand": case "to_deck": case "to_discard": { const m = get(e.target); if (m.tool) s.discard.push(m.tool); if (m.tool2) s.discard.push(m.tool2); if (e.t === "to_hand") s.hand.push(...m.under, m.card); if (e.t === "to_discard") s.discard.push(...m.under, m.card); set(e.target, null); break; }
    case "damage": get(e.target).damage += e.amount; break;      // p = whose Pokémon is hurt
    case "heal": { const m = get(e.target); m.damage = Math.max(0, m.damage - e.amount); break; }
    case "status": get(e.target).status = e.now; break;
    case "ko": { const m = get(e.target); (e.to === "hand" ? s.hand : s.discard).push(...m.under, m.card); s.discard.push(...(m.tool ? [m.tool] : []), ...(m.tool2 ? [m.tool2] : [])); set(e.target, null); break; }
    case "promote": { const w = `bench${e.from}`         ; set("active", get(w)); set(w, null); break; }
    case "switch": { const w = `bench${e.with}`         , a = get("active"), m = get(w); a.status = []; set("active", m); set(w, a); break; }
    case "point": s.points += e.amount; break;
    case "win": b.winner = (e.p ?? 0)             ; break;
    case "attack": case "ability": case "coin": case "shuffle": case "zone": case "reveal": case "miss": break;   // shown, but the board change is its own event
    default: throw new Error(`unknown event ${e.t}`);
  }
  return b;
}
/** Board at the END of a turn. turn 0 = setup. This is what /r/<id>?t=<turn> opens. */
export function boardAt(events      , turn        )        {
  const b = newBoard();
  for (const e of events) { if (e.t === "turn" && b.turn === turn) break; apply(b, e); }
  return b;
}
export function lastTurn(events      )         { return events.filter(e => e.t === "turn").length; }

/** What one player may see during a live game. The other player's hidden cards never leave the server. */
export function redact(e    , viewer       )     {
  if (e.p === viewer || !["hand", "draw", "hand_to_deck"].includes(e.t)) return e;
  if (e.t === "hand_to_deck") return { t: e.t, p: e.p }; return e.t === "hand" ? { ...e, cards: e.cards.map(() => ({})) } : { t: "draw", p: e.p };
}
/** Plain battle log, one event per line, for replay viewers and video tools. */
export function toBattleLog(r        )         {
  return r.events.filter(e => e.t !== "zone").map(e => JSON.stringify(e)).join("\n") + "\n";
}
