// Built from src/deck.ts by tools/build_site.mjs. Edit that file instead.
                                                                                                
                                                                                               
export const ENERGY = ["grass", "fire", "water", "lightning", "psychic", "fighting", "darkness", "metal"];
// Position = number inside every shared deck link. ONLY add to the end, never reorder or remove.
export const SETS = ["A1","A1a","A2","A2a","A2b","A3","A3a","A3b","A4","A4a","A4b","P-A","B1","B1a","B2","B2a","B2b","B3","B3a","B3b","B4","B4a","B4b","P-B","SP1","C1","C2","P-C"];

export function checkDeck(d      , db          )           {
  const out           = [], byName = new Map                (); let total = 0, basic = false;
  for (const [id, n] of d.cards) {
    const p = db.prints[id]; if (!p) { out.push(`Unknown card ${id}`); continue; }
    const c = db.cards[p.card]; total += n; byName.set(c.name, (byName.get(c.name) ?? 0) + n);
    if (c.stage === "basic") basic = true;
  }
  if (total !== 20) out.push(`Decks need 20 cards (this has ${total})`);
  for (const [name, n] of byName) if (n > 2) out.push(`Only 2 copies of ${name} are allowed (this has ${n})`);
  if (!basic) out.push("Decks need at least 1 Basic Pokémon");
  if (d.energy.length < 1 || d.energy.length > 3 || d.energy.some(e => !ENERGY.includes(e))) out.push("Pick 1 to 3 Energy types");
  return out;
}
const b64 = (b          ) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
/** Deck code for links: "1" + version-1 bytes: energy mask, then set, number (2 bytes), count per card. */
export function encodeDeck(d      )         {
  const b = [d.energy.reduce((m, e) => { const i = ENERGY.indexOf(e); if (i < 0) throw new Error(`unknown energy ${e}`); return m | (1 << i); }, 0)];
  for (const [id, n] of [...d.cards].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
    const cut = id.lastIndexOf("-"), s = SETS.indexOf(id.slice(0, cut)), num = Number(id.slice(cut + 1));
    if (s < 0) throw new Error(`unknown set in ${id}`);
    b.push(s, num >> 8, num & 255, n);
  }
  return "1" + b64(b);
}
export function decodeDeck(code        , name = "Shared deck")       {
  if (code[0] !== "1" || !/^[\w-]+$/.test(code)) throw new Error("not a Turnmark deck code");
  const b = [...atob(code.slice(1).replace(/-/g, "+").replace(/_/g, "/"))].map(c => c.charCodeAt(0));
  if (b.length % 4 !== 1 || b.length > 81) throw new Error("damaged deck code");
  const cards                = [];
  for (let i = 1; i < b.length; i += 4) {
    if (!SETS[b[i]]) throw new Error("this deck uses a set this version doesn't know");
    cards.push([`${SETS[b[i]]}-${String((b[i + 1] << 8) | b[i + 2]).padStart(3, "0")}`, b[i + 3]]);
  }
  return { name, energy: ENERGY.filter((_, i) => b[0] & (1 << i)), cards };
}
export function toText(d      , db          )         {
  return [`Energy: ${d.energy.join(", ")}`, ...d.cards.map(([id, n]) => `${n} ${db.cards[db.prints[id].card].name} ${id.replace(/-(\d+)$/, " $1")}`)].join("\n");
}
export function fromText(t        , name = "Imported deck")       {
  const d       = { name, energy: [], cards: [] };
  for (const raw of t.split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    const e = /^energy:\s*(.+)$/i.exec(line); if (e) { d.energy = e[1].toLowerCase().split(/[,\s]+/).filter(Boolean); continue; }
    const m = /^(\d+)x?\s+.*?\s(\S+)[\s-](\d+)$/.exec(line);
    if (m) d.cards.push([`${m[2]}-${m[3].padStart(3, "0")}`, Number(m[1])]);
    else if (/^\d+x?\s/.test(line)) throw new Error(`Can't tell which card this is: "${line}"`);
  }
  return d;
}
