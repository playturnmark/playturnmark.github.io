import { Rng, newSeed } from "./lib/rng.js";
import { ENERGY, SETS, checkDeck, encodeDeck, decodeDeck, fromText, toText } from "./lib/deck.js";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ABBR = { grass:"G", fire:"F", water:"W", lightning:"L", psychic:"P", fighting:"Fg", darkness:"D", metal:"M", dragon:"Dr", colorless:"C" };
const LETTER = { G:"grass", R:"fire", W:"water", L:"lightning", P:"psychic", F:"fighting", D:"darkness", M:"metal", N:"dragon", C:"colorless" };
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : "";
const chip = t => `<i class="e ${t}" title="${cap(t)}" aria-label="${cap(t)}">${ABBR[t]}</i>`;
const rich = s => esc(s).replace(/\{(\w)\}/g, (m, l) => LETTER[l] ? chip(LETTER[l]) : m);
const STAGE = { basic:"Basic", stage1:"Stage 1", stage2:"Stage 2" };
const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’]/g, "'").toLowerCase();

const db = await fetch("cards.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(() => { $("found").textContent = "The card list didn't load. Check your connection and reload."; throw new Error("cards.json"); });
const cardOf = p => db.cards[db.prints[p].card];
const setName = Object.fromEntries(db.sets.map(s => [s.id, s.name])), date = Object.fromEntries(db.sets.map(s => [s.id, s.released ?? "2026-01-01"]));
const setOf = p => p.slice(0, p.lastIndexOf("-"));
const printsOf = {}; for (const p in db.prints) (printsOf[db.prints[p].card] ??= []).push(p);
const text = {}; for (const id in db.cards) { const c = db.cards[id]; text[id] = plain([c.name, c.effect, c.evolvesFrom, ...(c.abilities ?? []).flatMap(a => [a.name, a.text]), ...(c.attacks ?? []).flatMap(a => [a.name, a.text])].join(" ").replace(/\{(\w)\}/g, (m, l) => LETTER[l] ?? m)); }

// ---------- pictures: straight from TCGdex, never stored. Our own frame shows until (or unless) one loads.
let pictures = true;
document.addEventListener("securitypolicyviolation", e => { if (e.effectiveDirective === "img-src") { pictures = false; document.body.classList.add("nopics"); } });
document.addEventListener("load", e => e.target.tagName === "IMG" && e.target.classList.add("ok"), true);
const miss = {};   // after 2 misses a source is skipped for that set until the page is reloaded
document.addEventListener("error", e => {
  const i = e.target; if (i.tagName !== "IMG") return;
  const k = i.dataset.s + setOf(i.dataset.p); miss[k] = (miss[k] ?? 0) + 1;
  const next = picture(i.dataset.p, i.dataset.q, +i.dataset.s + 1); if (next && pictures) i.outerHTML = next; else i.remove();
}, true);
function picture(p, q, s = 0) {
  while (s < db.images.length && miss[s + setOf(p)] >= 2) s++;
  const src = db.images[s]; if (!src || !pictures) return "";
  const u = x => x.replaceAll("{set}", setOf(p)).replaceAll("{n}", p.slice(p.lastIndexOf("-") + 1));
  return `<img data-p="${p}" data-q="${q}" data-s="${s}" src="${u(src[q])}" ${q === "small" ? `srcset="${u(src.small)} ${src.widths[0]}w, ${u(src.large)} ${src.widths[1]}w" sizes="180px"` : ""} alt="" draggable="false" loading="lazy" referrerpolicy="no-referrer">`;
}
function face(p, q = "small") {
  const c = cardOf(p), poke = c.kind === "pokemon";
  const body = poke ? c.abilities.map(a => `<p>${esc(a.name)}</p><q>${rich(a.text)}</q>`).join("") + c.attacks.map(a => `<p><span>${a.cost.map(chip).join(" ")} ${esc(a.name)}</span><span>${esc(a.damage)}</span></p>${a.text ? `<q>${rich(a.text)}</q>` : ""}`).join("") : `<q style="-webkit-line-clamp:12">${rich(c.effect)}</q>`;
  return `<span data-f="${p}" class="face ${poke ? c.type : "trainer"}"><b><span>${esc(c.name)}</span>${poke ? `<span>${c.hp}</span>` : ""}</b><div>${body}</div><small>${poke ? STAGE[c.stage] : cap(c.trainer)} · ${p}</small></span>${picture(p, q)}`;
}

// ---------- decks
let play = null, look = null; const presets = await fetch("presets.json").then(r => r.json());
const KEY = "turnmark.v1", SAMPLE = { name:"Lightning sample", energy:["lightning"], cards:[["A1-096",2],["A1-104",2],["A1-105",2],["A1-106",2],["P-A-007",2],["P-A-005",2],["A1-223",2],["A1-225",2],["P-A-001",2],["P-A-002",2]] };
const okDeck = d => d && typeof d.name === "string" && Array.isArray(d.energy) && Array.isArray(d.cards);
let store = { decks: [SAMPLE], at: 0 }, past = [];
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.decks?.length && s.decks.every(okDeck)) store = s; } catch {}
store.at = Math.min(store.at | 0, store.decks.length - 1);
const deck = () => store.decks[store.at];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { say("This browser won't save decks. Copy a code to keep yours."); } };
const change = f => { past.push(JSON.stringify(store)); if (past.length > 50) past.shift(); f(); save(); drawDeck(); };
const say = t => { $("said").textContent = t; };
const copies = p => deck().cards.find(x => x[0] === p)?.[1] ?? 0;
const total = () => deck().cards.reduce((n, x) => n + x[1], 0);
const named = n => deck().cards.reduce((k, [p, c]) => k + (cardOf(p).name === n ? c : 0), 0);
const canAdd = p => named(cardOf(p).name) < 2 && total() < 20;
function add(p, n) {
  if (n > 0 && !canAdd(p)) return;
  change(() => { const d = deck(), i = d.cards.findIndex(x => x[0] === p); if (i < 0) d.cards.push([p, n]); else if (d.cards[i][1] + n < 1) d.cards.splice(i, 1); else d.cards[i][1] += n; });
}
const step = p => `<button data-less="${p}" aria-label="Remove one ${esc(cardOf(p).name)}" ${copies(p) ? "" : "disabled"}>−</button><span>${copies(p)}</span><button data-add="${p}" aria-label="Add one ${esc(cardOf(p).name)}" ${canAdd(p) ? "" : "disabled"}>+</button>`;
function drawDeck() {
  const d = deck(), n = total(), sum = k => d.cards.filter(([p]) => k(cardOf(p))).reduce((a, x) => a + x[1], 0);
  $("count").textContent = `${n}/20`; $("pick").innerHTML = store.decks.map((x, i) => `<option value="${i}" ${i === store.at ? "selected" : ""}>${esc(x.name || "Untitled deck")}</option>`).join("") + `<optgroup label="Add a top deck">${presets.decks.map((x, i) => `<option value="m${i}">${esc(x.name)}</option>`).join("")}</optgroup>`;
  if ($("name").value !== d.name) $("name").value = d.name;
  $("bar").firstChild.style.width = Math.min(100, n * 5) + "%";
  $("sum").textContent = `${n} of 20 cards · ${sum(c => c.kind === "pokemon")} Pokémon (${sum(c => c.stage === "basic")} Basic) · ${sum(c => c.kind === "trainer")} Trainer`;
  $("issues").innerHTML = (n ? checkDeck(d, db) : []).map(x => `<li>${esc(x)}</li>`).join("");
  $("energy").innerHTML = ENERGY.map(e => `<button data-e="${e}" aria-pressed="${d.energy.includes(e)}">${chip(e)}${cap(e)}</button>`).join("");
  const group = (t, k) => { const r = d.cards.filter(([p]) => k(cardOf(p))); return r.length ? `<h3>${t}</h3>` + r.map(([p, c]) => { const x = cardOf(p); return `<div class="line">${x.kind === "pokemon" ? chip(x.type) : `<i class="e trainer">${x.trainer[0].toUpperCase()}</i>`}<button data-open="${p}">${esc(x.name)} <span class="soft">${p}</span></button><button data-less="${p}" aria-label="Remove one ${esc(x.name)}">−</button><b>${c}</b><button data-add="${p}" aria-label="Add one ${esc(x.name)}" ${canAdd(p) ? "" : "disabled"}>+</button></div>`; }).join("") : ""; };
  $("lines").innerHTML = group("Pokémon", c => c.kind === "pokemon") + group("Trainers", c => c.kind === "trainer") || `<p class="soft">This deck is empty. Add cards from the Cards view.</p>`;
  $("undo").disabled = !past.length;
  document.querySelectorAll("[data-step]").forEach(x => x.innerHTML = step(x.dataset.step));
  hand = null; if (document.body.dataset.v === "hand") newHand();
}

// ---------- card list
$("f-type").innerHTML += Object.keys(ABBR).map(t => `<option value="${t}">${cap(t)}</option>`).join("");
$("f-set").innerHTML += [...db.sets].sort((a, b) => date[b.id].localeCompare(date[a.id])).map(s => `<option value="${s.id}">${esc(s.name)} (${s.id})</option>`).join("");
let found = [], shown = 0;
function search() {
  const words = plain($("q").value).split(/\s+/).filter(Boolean), kind = $("f-kind").value, type = $("f-type").value, set = $("f-set").value, sort = $("f-sort").value;
  const phrase = words.join(" "); found = [];
  for (const id in db.cards) {
    const c = db.cards[id];
    if (!words.every(w => text[id].includes(w)) || (type && c.type !== type && c.type2 !== type)) continue;
    if (kind && !(kind === c.kind || kind === c.stage || kind === c.trainer || (kind === "ex" && c.ex) || (kind === "mega" && c.mega))) continue;
    const ps = printsOf[id].filter(p => !set || setOf(p) === set); if (ps.length) found.push(...($("f-art").value ? ps : ps.slice(0, 1)));
  }
  const num = p => Number(p.slice(p.lastIndexOf("-") + 1)), old = (a, b) => date[setOf(a)].localeCompare(date[setOf(b)]) || SETS.indexOf(setOf(a)) - SETS.indexOf(setOf(b)) || num(a) - num(b);
  const newer = (a, b) => date[setOf(b)].localeCompare(date[setOf(a)]) || SETS.indexOf(setOf(b)) - SETS.indexOf(setOf(a)) || num(a) - num(b);
  const by = { new: newer, old, name: (a, b) => cardOf(a).name.localeCompare(cardOf(b).name) || old(a, b), hp: (a, b) => (cardOf(b).hp ?? 0) - (cardOf(a).hp ?? 0) || newer(a, b) }[sort];
  const hit = p => phrase && plain(cardOf(p).name).startsWith(phrase) ? 0 : phrase && plain(cardOf(p).name).includes(phrase) ? 1 : 2;
  found.sort((a, b) => hit(a) - hit(b) || by(a, b));
  $("found").textContent = found.length ? `${found.length.toLocaleString()} ${$("f-art").value ? "versions" : "cards"}` : "No cards match. Try fewer words or clear a filter.";
  $("list").innerHTML = ""; shown = 0; more();
}
function more() {
  $("list").insertAdjacentHTML("beforeend", found.slice(shown, shown += 48).map(p => `<div class="tile"><button class="open" data-open="${p}" aria-label="${esc(cardOf(p).name)}, ${p}">${face(p)}</button><div class="step" data-step="${p}">${step(p)}</div></div>`).join(""));
  $("more").hidden = shown >= found.length;
}
function detail(p) {
  const c = cardOf(p), poke = c.kind === "pokemon", facts = poke ? [`${c.hp} HP`, STAGE[c.stage], c.evolvesFrom && `evolves from ${c.evolvesFrom}`, c.weakness && `weak to ${cap(c.weakness)} (+20)`, `retreat ${c.retreat}`].filter(Boolean).join(" · ") : cap(c.trainer);
  $("d-in").className = "two";
  $("d-in").innerHTML = `<div class="open">${face(p, "large")}</div><div><h2>${esc(c.name)}</h2><p class="soft">${esc(facts)}</p>${poke ? c.abilities.map(a => `<h3>Ability: ${esc(a.name)}</h3><p>${rich(a.text)}</p>`).join("") + c.attacks.map(a => `<h3>${a.cost.map(chip).join("")} ${esc(a.name)} <span style="margin-left:auto">${esc(a.damage)}</span></h3><p>${rich(a.text)}</p>`).join("") : `<p style="margin-top:12px">${rich(c.effect)}</p>`}<h3>Versions</h3><ul>${printsOf[db.prints[p].card].map(x => `<li><button data-open="${x}" aria-pressed="${x === p}">${x} ${esc(db.prints[x].rarity)}</button></li>`).join("")}</ul></div>`;
  $("d-step").dataset.step = p; $("d-step").innerHTML = step(p); if (!$("dlg").open) $("dlg").showModal();
}

// ---------- test hand
let hand = null, pile = [];
const flat = () => deck().cards.flatMap(([p, n]) => Array(n).fill(p)), basic = p => cardOf(p).stage === "basic";
function deal(cards, rng) { do rng.shuffle(cards); while (!cards.slice(0, 5).some(basic)); return cards; }   // Pocket always gives you a Basic
function newHand() {
  const cards = flat(), ready = cards.length === 20 && cards.some(basic);
  $("h-new").disabled = $("h-draw").disabled = !ready; $("h-note").textContent = ready ? "5 cards, always with at least 1 Basic Pokémon." : "Finish a 20-card deck with at least 1 Basic Pokémon first.";
  if (!ready) { $("drawn").innerHTML = $("odds").innerHTML = ""; hand = []; return; }
  pile = deal(cards, new Rng(newSeed())); hand = pile.splice(0, 5); drawHand();
  const rng = new Rng("7475726e6d61726b2d6f6464732d7631"), c = flat(), N = 20000, hits = {};
  for (let i = 0; i < N; i++) { deal(c, rng); for (const n of new Set(c.slice(0, 5).filter(basic).map(p => cardOf(p).name))) hits[n] = (hits[n] ?? 0) + 1; }
  $("odds").innerHTML = Object.entries(hits).sort((a, b) => b[1] - a[1]).map(([n, k]) => { const w = Math.round(k / N * 100); return `<div class="odd"><span>${esc(n)}</span><b>${w}%</b><i style="--w:${w}%"></i></div>`; }).join("");
}
const drawHand = () => { $("drawn").innerHTML = hand.map(p => `<button class="open" data-open="${p}" aria-label="${esc(cardOf(p).name)}">${face(p)}</button>`).join(""); $("h-draw").disabled = !pile.length; $("h-draw").textContent = pile.length ? `Draw a card (${pile.length} left)` : "Deck is empty"; };

// ---------- sharing
const framed = window.top !== window.self; if (framed) { $("s-link").hidden = true; $("s-code").classList.add("go"); }
const copy = async (t, what, at = "said") => { try { await navigator.clipboard.writeText(t); $(at).textContent = `${what} copied.`; } catch { $("i-text").value = t; $("i-err").textContent = "Copying is blocked here. Select the text and copy it."; $("imp").showModal(); $("i-text").select(); } };
function take(raw) {
  const t = raw.trim(), code = /#d-([\w-]+)/.exec(t)?.[1] ?? (/^1[\w-]+$/.test(t) ? t : null), d = code ? decodeDeck(code) : fromText(t);
  if (!d.cards.length) throw new Error("No cards found in that text.");
  const bad = d.cards.find(([p, n]) => !db.prints[p] || !(n > 0)); if (bad) throw new Error(`There's no card ${bad[0]}.`);
  change(() => { store.decks.push(d); store.at = store.decks.length - 1; });
}
const view = v => { document.body.dataset.v = v; document.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v)); if (v === "hand" && !hand) newHand(); if (v === "play") play?.fill(); else play?.quiet(); };

// ---------- top decks
const day = d => new Date(d + "T12:00:00").toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
const when = `${presets.decks.filter(d => d.played).length} most played decks from ${db.sets.find(s => s.id === presets.set)?.name ?? presets.set} tournaments on Limitless TCG, as of ${day(presets.updated)}.`;
/** The one or two Pokémon a deck is named after. */
const stars = d => d.name.split(" + ").map(n => d.cards.find(([p]) => cardOf(p).name === n)?.[0]).filter(Boolean);
function topDecks() {
  const q = $("t-q").value.trim().toLowerCase(), by = $("t-sort").value, few = d => d.played < 30;
  const l = presets.decks.map((d, i) => ({ d, i })).filter(({ d }) => !q || d.name.toLowerCase().includes(q) || d.cards.some(([p]) => cardOf(p).name.toLowerCase().includes(q))).sort((a, b) => by === "win" ? (b.d.win ?? -1) - (a.d.win ?? -1) : 0);
  $("t-when").textContent = `The ${when}`; $("t-list").innerHTML = l.map(({ d, i }, n) => `${!d.played && l[n - 1]?.d.played !== undefined || !d.played && !n ? `<h3 class="tmore">More decks to try</h3>` : ""}<div class="tdeck"><b>${d.played ? i + 1 : ""}</b><div class="tpics">${stars(d).map(p => `<button class="open" data-look="${p}" aria-label="${esc(cardOf(p).name)}">${face(p)}</button>`).join("")}</div><div><h3>${esc(d.name)} ${d.energy.map(chip).join("")}</h3><p>${d.played ? `<b>${d.win.toFixed(1)}%</b> wins · played ${d.played} times${few(d) ? ` <span class="soft few">(small sample)</span>` : ""}` : esc(d.note ?? "")}</p><p class="soft">${d.date ? `This list: ${esc(d.source)}, ${day(d.date)}` : ""}</p></div><div class="row"><button data-tadd="${i}">Edit a copy</button><button class="go" data-tplay="${i}">Play it</button></div></div>`).join("") || `<p>No top deck matches that. Try a Pokémon's name.</p>`;
}
$("t-q").oninput = topDecks; $("t-sort").onchange = topDecks; $("t-x").onclick = () => $("top").close(); $("p-when").textContent = `These are the ${when}`;
const addTop = i => { const { name, energy, cards } = structuredClone(presets.decks[i]); change(() => { store.decks.push({ name, energy, cards }); store.at = store.decks.length - 1; }); say(`${name} added to your decks. List: ${presets.decks[i].source}.`); };

// ---------- events
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if ("top" in d) { topDecks(); $("top").showModal(); } else if (d.look) look(d.look); else if (d.tadd) { $("top").close(); addTop(+d.tadd); view("deck"); } else if (d.tplay) { $("top").close(); view("play"); play.pick(+d.tplay); }
  else if (d.add) add(d.add, 1); else if (d.less) add(d.less, -1); else if (d.open) (look && e.target.closest("#play,#drawn") ? look : detail)(d.open); else if (d.v) view(d.v);
  else if (d.e) { const on = deck().energy.includes(d.e); if (!on && deck().energy.length === 3) return say("A deck can use up to 3 Energy types."); change(() => { deck().energy = on ? deck().energy.filter(x => x !== d.e) : [...deck().energy, d.e]; }); }
});
let wait; $("q").oninput = () => { clearTimeout(wait); wait = setTimeout(search, 120); };
for (const f of ["kind", "type", "set", "sort", "art"]) $("f-" + f).onchange = search;
$("more").onclick = more; $("d-x").onclick = () => $("dlg").close(); $("i-x").onclick = () => $("imp").close();
$("pick").onchange = e => { const v = e.target.value; if (v[0] === "m") return addTop(+v.slice(1)); store.at = +e.target.value; save(); drawDeck(); };
$("name").onchange = e => change(() => { deck().name = e.target.value.trim() || "Untitled deck"; });
$("new").onclick = () => { change(() => { store.decks.push({ name: "New deck", energy: [], cards: [] }); store.at = store.decks.length - 1; }); say("New deck started."); };
$("copy").onclick = () => change(() => { const d = structuredClone(deck()); d.name += " copy"; store.decks.push(d); store.at = store.decks.length - 1; });
$("del").onclick = () => { const n = deck().name; change(() => { store.decks.splice(store.at, 1); if (!store.decks.length) store.decks.push({ name: "New deck", energy: [], cards: [] }); store.at = Math.max(0, store.at - 1); }); say(`Deleted ${n}. Undo brings it back.`); };
$("undo").onclick = () => { if (past.length) { store = JSON.parse(past.pop()); save(); drawDeck(); say("Undone."); } };
$("s-link").onclick = () => copy(`${location.origin}${location.pathname}#d-${encodeDeck(deck())}`, "Link"); $("s-code").onclick = () => copy(encodeDeck(deck()), "Code"); $("s-text").onclick = () => copy(toText(deck(), db), "Deck list");
$("s-in").onclick = () => { $("i-text").value = $("i-err").textContent = ""; $("imp").showModal(); };
$("i-go").onclick = () => { try { take($("i-text").value); $("imp").close(); view("deck"); say("Deck imported."); } catch (e) { $("i-err").textContent = e.message; } };
$("h-new").onclick = newHand; $("h-draw").onclick = () => { if (pile.length) { hand.push(pile.shift()); drawHand(); } };

view("cards"); drawDeck(); search();
look = (await import("./zoom.js")).zoomer({ face, esc, cardOf, detail });
play = await (await import("./play.js")).start({ db, esc, chip, cap, face, picture, cardOf, look, myDecks: () => store.decks, presets, copy, view });
function fromLink() { const g = /^#g-([\w.-]+)(?:~(\d+))?$/.exec(location.hash); if (g) { view("play"); play.open(g[1], g[2] === undefined ? null : +g[2]); history.replaceState(null, "", location.pathname); return; } if (/^#d-/.test(location.hash)) { try { take(location.hash); view("deck"); say("Shared deck opened and saved to your decks."); } catch { say("That deck link is damaged."); view("deck"); } history.replaceState(null, "", location.pathname); } }
fromLink(); addEventListener("hashchange", fromLink);
