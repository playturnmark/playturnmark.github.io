// The Play view: both sides yourself, against the computer, watch, or simulate.
import { Game, ENGINE } from "./lib/engine.js";
import { botPick } from "./lib/bot.js";
import { Rng, newSeed } from "./lib/rng.js";
import { boardAt, lastTurn, toBattleLog } from "./lib/replay.js";
import { encodeDeck, decodeDeck, checkDeck } from "./lib/deck.js";
const $ = id => document.getElementById(id);
export async function start({ db, esc, chip, cap, face, picture, cardOf, detail, myDecks, presets, copy, view }) {
  const fx = (await fetch("effects.json").then(r => r.json())).effects;
  let g = null, mode = "solo", decks = [], names = [], marks = new Set(), seen = null, sel = null, timer = 0, paused = false, botRng = null, flash = 0, stop = false;
  const bot = p => mode === "watch" || (mode === "ai" && p === 1);

  // ---------- setup
  const lists = () => [...myDecks().map((d, i) => ({ v: `d${i}`, d, own: true })), ...presets.decks.map((d, i) => ({ v: `m${i}`, d }))];
  function fill() {
    const l = lists(), opt = (o, x) => o.map(z => `<option value="${z.v}" ${z.v === x ? "selected" : ""}>${esc(z.d.name || "Untitled deck")}</option>`).join("");
    for (const [id, def] of [["p-a", "m1"], ["p-b", "m3"]]) { const x = $(id).value || def; $(id).innerHTML = `<optgroup label="Top decks right now">${opt(l.filter(z => !z.own), x)}</optgroup><optgroup label="Your decks">${opt(l.filter(z => z.own), x)}</optgroup>`; }
    warn();
  }
  const picked = id => lists().find(z => z.v === $(id).value)?.d;
  function warn() {
    const out = []; let bad = false;
    for (const id of ["p-a", "p-b"]) { const d = picked(id); if (!d) continue; const e = checkDeck(d, db); if (e.length) { bad = true; out.push(`${d.name}: ${e[0]}.`); continue; }
      const m = [...new Set(d.cards.filter(([c]) => Game.prototype.missing.call({ card: cardOf, script: x => fx[db.prints[x].card] ?? [], part: (x, k, n) => (fx[db.prints[x].card] ?? []).some(s => s.name === k && s.args[0][1] === n) || null }, c)).map(([c]) => cardOf(c).name))];
      if (m.length) out.push(`${d.name}: not working yet: ${m.join(", ")}. Those attacks only do their printed damage, and those Trainers can't be played.`); }
    $("p-warn").innerHTML = out.map(x => `<li>${esc(x)}</li>`).join(""); for (const b of document.querySelectorAll("[data-mode],#p-sim")) b.disabled = bad;
  }
  const clean = d => ({ name: d.name, energy: d.energy, cards: d.cards });
  function begin(m, seed = newSeed(), ds = [clean(picked("p-a")), clean(picked("p-b"))], answers = null, turn = null) {
    clearTimeout(timer); mode = m; decks = ds; names = m === "ai" ? ["You", "Computer"] : ds[0].name === ds[1].name ? [`${ds[0].name} (1)`, `${ds[1].name} (2)`] : ds.map(d => d.name); marks = new Set(); seen = turn; sel = null; paused = false; flash = 0; botRng = new Rng(newSeed());
    g = new Game(db, fx, decks, seed, names); if (answers) for (const a of answers) { const o = g.ask?.opts[a]; if (!o) throw new Error("bad replay"); g.answer(o.k); }
    flash = g.events.length; $("p-setup").hidden = true; $("p-game").hidden = false; draw(); tick();
  }
  // ---------- running
  const speed = () => +$("p-speed").value;
  function tick() { clearTimeout(timer); if (!g?.ask || seen !== null || paused || !bot(g.ask.p)) return; timer = setTimeout(() => { if (document.body.dataset.v === "play") { flash = g.events.length; g.answer(botPick(g, botRng)); draw(); } tick(); }, mode === "ai" ? 650 : speed()); }
  function answer(k) { flash = g.events.length; sel = null; g.answer(k); draw(); tick(); }
  function rebuild(n) { const a = g.answers.slice(0, n); g = Game.replay(db, fx, decks, g.seed, a, names); flash = g.events.length; seen = null; sel = null; draw(); tick(); }
  function undo() { let n = g.answers.length; if (!n) return; if (mode === "ai") { const h = Game.replay(db, fx, decks, g.seed, [], names); let last = 0; for (let i = 0; i < n; i++) { if (h.ask.p === 0) last = i; h.answer(g.answers[i]); } n = last; } else n--; rebuild(n); }
  function fromHere() { const h = Game.replay(db, fx, decks, g.seed, [], names); let n = 0; while (n < g.answers.length && !(h.turn > seen)) { if (h.turn === seen && seen && h.ask.kind === "turn") break; h.answer(g.answers[n]); n++; } if (mode === "watch") { mode = "solo"; } rebuild(n); }

  // ---------- drawing
  const live = () => g.log ? past(999) : ({ stadium: g.stadium?.id, toPlay: g.ask ? g.ask.p + 1 : 0, sides: g.side.map((s, p) => ({ ...s, n: s.deck.length, act: s.act && { ...s.act, max: g.maxHp(s.act) }, bench: s.bench.map(m => m && { ...m, max: g.maxHp(m) }) })) });
  const past = t => { const b = boardAt(g.events, t), c = m => m && { id: m.card, dmg: m.damage, en: m.energy, tool: m.tool, st: m.status, max: m.hp }; return { stadium: b.stadium, toPlay: 0, sides: b.sides.map(s => ({ act: c(s.active), bench: s.bench.map(c), hand: s.hand, discard: s.discard, pts: s.points })) }; };
  function slot(m, p, w, hits) {
    const at = `${p}:${w}`, can = seen === null && g.ask && !bot(g.ask.p) && g.ask.opts.some(o => o.at?.join(":") === at || (o.do === "bench" && w !== "active" && !m && g.ask.p === p && sel === `hand:${o.card}`));
    if (!m) return `<div class="slot none"></div>`; const c = cardOf(m.id), d = hits[at], left = Math.max(0, m.max - m.dmg);
    return `<button class="slot ${can ? "can" : ""} ${sel === at ? "sel" : ""} ${d ? "hurt" : ""}" data-at="${at}" aria-label="${esc(c.name)}, ${left} of ${m.max} HP"><span class="pic open">${face(m.id)}</span><span class="hp"><i style="width:${left / m.max * 100}%"></i><b>${left}</b></span><span class="en">${m.en.map(chip).join("")}${m.tool ? `<i class="e trainer" title="${esc(cardOf(m.tool).name)}">T</i>` : ""}</span>${m.st.length ? `<span class="st">${m.st.map(cap).map(esc).join(" ")}</span>` : ""}${d ? `<em>${d > 0 ? "−" + d : "+" + -d}</em>` : ""}</button>`;
  }
  const ribbons = n => [0, 1, 2].map(i => `<i class="${i < n ? "on" : ""}"></i>`).join("");
  const bar = (s, p) => `<div class="who ${g.ask && seen === null && g.who === p && g.turn ? "now" : ""}"><b>${esc(names[p])}</b><span class="pts" aria-label="${s.pts} points">${ribbons(s.pts)}</span><small>${s.n === undefined ? "" : `Deck ${s.n} · `}Hand ${s.hand.length} · Discard ${s.discard.length}</small>${s.next ? `<span class="zone" title="Energy now, then next">${s.cur ? chip(s.cur) : ""}<span class="nx">${chip(s.next)}</span></span>` : ""}</div>`;
  function words(e) {
    const n = e.p ? esc(names[e.p - 1]) : "", c = e.card && e.card !== "?" ? esc(cardOf(e.card).name) : "";
    switch (e.t) { case "turn": return null; case "active": return `${n} starts with ${c}`; case "bench": return `${n} benches ${c}`; case "evolve": return `${n} evolves into ${c}`; case "energy": return `${n} attaches ${chip(e.type)}`; case "attack": return `<b>${c ? c + ": " : ""}${esc(e.name)}</b>`; case "ability": return `${c} uses ${esc(e.name)}`; case "supporter": case "item": case "tool": case "stadium": return `${n} plays ${c}`;
      case "damage": return `${e.amount} damage to ${n}`; case "heal": return `${n} heals ${e.amount}`; case "ko": return `<b>${n}'s Pokémon is Knocked Out</b>`; case "point": return `<b>${n} gets ${e.amount} point${e.amount > 1 ? "s" : ""}</b>`; case "coin": return `Coin: ${e.results.join(", ")}`; case "switch": case "promote": return `${n} changes Active Pokémon`; case "status": return e.now.length ? `${n}'s Pokémon is ${e.now.map(esc).join(", ")}` : null; case "miss": return "The attack fails"; case "discard": return `${n} discards ${c}`; case "win": return `<b>${e.p ? `${n} wins: ` : "Tie: "}${esc(e.why)}</b>`; } return null;
  }
  function draw() {
    const b = seen === null ? live() : past(seen), hits = {}, T = lastTurn(g.events), at = seen ?? T, mover = g.events.filter(e => e.t === "turn")[at - 1]?.p, me = mode === "ai" ? 0 : seen === null && g.ask ? g.ask.p : mover ? mover - 1 : 0;
    if (seen === null && !g.log) for (const e of g.events.slice(flash)) if (e.t === "damage" || e.t === "heal") { const k = `${e.p - 1}:${e.target}`; hits[k] = (hits[k] ?? 0) + (e.t === "damage" ? e.amount : -e.amount); }
    const row = (p, r) => `<div class="bench ${r}">${b.sides[p].bench.map((m, i) => slot(m, p, `bench${i}`, hits)).join("")}</div>`;
    $("p-table").innerHTML = bar(b.sides[1], 1) + row(1, "top") + `<div class="arena"><div class="l">${slot(b.sides[0].act, 0, "active", hits)}</div><div class="mid"><span>Turn</span><b>${seen === null ? g.turn : seen}</b>${b.stadium ? `<button data-open="${b.stadium}">${esc(cardOf(b.stadium).name)}</button>` : ""}</div><div class="r">${slot(b.sides[1].act, 1, "active", hits)}</div></div>` + row(0, "low") + bar(b.sides[0], 0);
    const hand = b.sides[me].hand, show = mode !== "watch" || $("p-hands").checked, use = c => seen === null && g.ask && !bot(g.ask.p) && g.ask.opts.some(o => o.card === c && o.hand !== undefined);
    $("p-hand").innerHTML = show ? hand.filter(c => c !== "?").map(c => `<button class="open ${use(c) ? "can" : ""} ${sel === `hand:${c}` ? "sel" : ""}" ${use(c) ? `data-hand="${c}"` : `data-open="${c}"`} aria-label="${esc(cardOf(c).name)}">${face(c)}</button>`).join("") : "";
    $("p-handof").textContent = show ? `${names[me]}'s hand` : ""; actions();
    $("p-line").innerHTML = Array.from({ length: T + 1 }, (_, i) => `<button data-turn="${i}" aria-label="Turn ${i}${marks.has(i) ? ", marked" : ""}" aria-pressed="${(seen ?? T) === i}" class="${marks.has(i) ? "mk" : ""}">${i || "Start"}</button>`).join("");
    const on = $("p-line").querySelector("[aria-pressed=true]"); if (on) $("p-line").scrollLeft = on.offsetLeft - $("p-line").clientWidth / 2;
    let html = "", t = 0; const upto = seen ?? 999, rows = []; for (const e of g.events) { if (e.t === "turn") { t++; if (t > upto) break; rows.push(`<h4>Turn ${t}: ${esc(names[e.p - 1])}</h4>`); } const w = words(e); if (w) rows.push(`<p>${w}</p>`); } $("p-log").innerHTML = rows.join(""); $("p-log").scrollTop = 1e6;
    $("p-pause").hidden = mode !== "watch" || !g.ask; $("p-pause").textContent = paused ? "Resume" : "Pause"; $("p-speedbox").hidden = mode !== "watch"; $("p-link").hidden = !!g.log; $("p-undo").disabled = g.log || mode === "watch" || !g.answers.length; $("p-mark").textContent = marks.has(seen ?? T) ? "Unmark turn" : "Mark turn";
  }
  function actions() {
    const box = $("p-do"), T = lastTurn(g.events), t = seen ?? T, nav = `<button data-turn="${t - 1}" ${t ? "" : "disabled"}>Previous turn</button><button data-turn="${t + 1}" ${t < T ? "" : "disabled"}>Next turn</button>`;
    if (g.log) { box.innerHTML = `<p>${t === T && g.winner !== null ? (g.winner ? `${esc(names[g.winner - 1])} wins.` : "It ended in a tie.") : `Showing ${t ? `the end of turn ${t}` : "the start"}.`}</p>${nav}<button data-new>Close replay</button>`; return; }
    if (seen !== null) { box.innerHTML = `<p>Looking back at ${seen ? `the end of turn ${seen}` : "the start"}.</p><button class="go" data-back>Back to now</button>${nav}<button data-from>Play from here</button>`; return; }
    if (!g.ask) { box.innerHTML = `<p class="big">${g.winner ? `${esc(names[g.winner - 1])} wins!` : "It's a tie."} <span class="soft">${esc(g.why)}, turn ${g.turn}</span></p><button class="go" data-again>Play again</button>${nav}<button data-new>Change decks</button>`; return; }
    if (bot(g.ask.p)) { box.innerHTML = `<p>${esc(names[g.ask.p])} is playing…</p>`; return; }
    const a = g.ask, main = a.kind === "turn", hit = o => sel && (sel.startsWith("hand:") ? o.hand !== undefined && o.card === sel.slice(5) : o.at?.join(":") === sel), list = sel ? a.opts.filter(hit) : a.opts.filter(o => !main || ["attack", "ability", "retreat", "end", "stadiumUse"].includes(o.do));
    const dup = {}; for (const o of list) dup[o.label] = (dup[o.label] ?? 0) + 1; const spot = o => dup[o.label] > 1 && o.at ? ` (${o.at[1] === "active" ? "Active" : `Bench ${+o.at[1][5] + 1}`})` : "";
    box.innerHTML = `<p>${esc(main ? (sel ? "Choose what to do" : `${names[a.p]}: tap a card, or`) : `${names[a.p]}: ${a.prompt}`)}</p>` + list.map(o => `<button data-k="${esc(o.k)}" class="${o.do === "attack" ? "go" : ""}">${esc(o.label + spot(o))}</button>`).join("") + (sel ? `<button data-info>See card</button><button data-clear>Cancel</button>` : "");
  }

  // ---------- links and logs
  const code = () => { const h = new Game(db, fx, decks, g.seed, names); let s = ""; for (const k of g.answers) { const i = h.ask.opts.findIndex(o => o.k === k); s += i < 35 ? i.toString(36) : "z" + i.toString(36).padStart(2, "0"); h.answer(k); } return [ENGINE.replace(/\./g, "_"), encodeDeck(decks[0]), encodeDeck(decks[1]), g.seed, s].join("."); };
  function open(c, turn) { const [v, a, b, seed, s = ""] = c.split("."), ans = []; for (let i = 0; i < s.length; i++) if (s[i] === "z") { ans.push(parseInt(s.slice(i + 1, i + 3), 36)); i += 2; } else ans.push(parseInt(s[i], 36));
    const nm = x => presets.decks.find(d => encodeDeck(d) === x)?.name; try { begin("solo", seed, [decodeDeck(a, nm(a) ?? "Deck 1"), decodeDeck(b, nm(b) ?? "Deck 2")], ans, turn); $("p-said").textContent = "Shared game opened."; } catch { $("p-setup").hidden = false; $("p-game").hidden = true; $("p-res").innerHTML = `<p>${v !== ENGINE.replace(/\./g, "_") ? "This game was saved with an older version of the rules, so it can't be replayed." : "That game link is damaged."}</p>`; } }
  // Card codes can hold different prints, so encode sorts them. Sort here too, so a link shuffles the same way.
  const sorted = d => ({ ...decodeDeck(encodeDeck(d), d.name) });

  /** A saved log. Turnmark's own logs carry the game code, so they reopen as a full game. Other logs open to look through. */
  const saved = () => { let c = ""; try { if (!g.log) c = `# replay ${code()}\n`; } catch { } return `# Turnmark battle log: ${names.join(" vs ")}\n${c}${toBattleLog({ events: g.events })}`; };
  function load(raw) {
    const t = raw.trim(), say = m => { $("o-err").textContent = m; }, link = /#g-([\w.-]+)(?:~(\d+))?/.exec(t) ?? /^([\d_]+\.[\w-]+\.[\w-]+\.[0-9a-f]{32}\.\w*)(?:~(\d+))?$/.exec(t); say("");
    if (!t) return say("Paste a link or a log first, or choose a file."); if (link) return open(link[1], link[2] === undefined ? null : +link[2]);
    const own = /^# replay ([\w.-]+)$/m.exec(t); if (own && own[1].startsWith(ENGINE.replace(/\./g, "_") + ".")) return open(own[1], 0);
    let ev = []; try { for (const l of t.split(/\r?\n/)) if (l.trim() && l.trim()[0] !== "#") { const e = JSON.parse(l); if (typeof e.t !== "string") throw 0; ev.push(e); } } catch { return say("That isn't a Turnmark link or battle log."); }
    if (!ev.some(e => e.t === "turn")) return say("That log has no turns in it.");
    for (const e of ev) for (const c of [e.card, ...(Array.isArray(e.cards) ? e.cards.map(z => z?.card ?? z) : [])]) if (typeof c === "string" && c !== "?" && !db.prints[c]) return say(`That log uses a card Turnmark doesn't have: ${c}.`);
    if (!ev.some(e => e.t === "damage")) ev = ev.flatMap(e => e.t === "attack" && e.damage ? [e, { t: "damage", p: 3 - e.p, target: "active", amount: e.damage }] : [e]);   // logs written by hand only list the attack
    try { for (let i = 0; i <= lastTurn(ev); i++) boardAt(ev, i); } catch (x) { return say(`That log doesn't add up: ${x.message}.`); }
    clearTimeout(timer); const v = /^# Turnmark battle log: (.+) vs (.+)$/m.exec(t); names = v ? [v[1], v[2]] : ["Player 1", "Player 2"]; mode = "log"; marks = new Set(); sel = null; seen = 0; const end = ev.find(e => e.t === "win");
    g = { log: true, events: ev, answers: [], ask: null, winner: end ? end.p : null, why: end?.why ?? "", turn: lastTurn(ev), who: -1 };
    for (const e of ev) if (e.t === "win") e.why ??= "game over"; $("p-setup").hidden = true; $("p-game").hidden = false; $("p-said").textContent = ""; draw();
  }

  // ---------- simulate
  async function simulate() {
    const n = +$("p-games").value, d = [sorted(picked("p-a")), sorted(picked("p-b"))], r = new Rng(newSeed()), w = [0, 0, 0]; let first = 0, turns = 0, i = 0, t = performance.now(); stop = false; $("p-sim").textContent = "Stop";
    const show = () => { const q = x => i ? Math.round(x / i * 100) : 0; $("p-res").innerHTML = `<div class="vs"><b>${esc(d[0].name)}<span>${q(w[1])}%</span></b><b>${esc(d[1].name)}<span>${q(w[2])}%</span></b></div><div class="split"><i style="width:${i ? w[1] / i * 100 : 50}%"></i></div><p class="soft">${i} of ${n} games${w[0] ? ` · ${w[0]} tied` : ""} · average ${i ? (turns / i).toFixed(1) : 0} turns · going first wins ${q(first)}%</p><p class="soft">The computer plays both sides and it's a simple player, so use this as a rough guide.</p>`; };
    while (i < n && !stop) { const h = new Game(db, fx, d, newSeed()); while (h.ask) h.answer(botPick(h, r)); w[h.winner]++; if (h.winner && h.winner - 1 === h.first) first++; turns += h.turn; i++; if (performance.now() - t > 60) { show(); await new Promise(z => setTimeout(z)); t = performance.now(); } }
    show(); $("p-sim").textContent = "Simulate";
  }

  // ---------- events
  $("play").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.mode) return begin(d.mode, newSeed(), [sorted(picked("p-a")), sorted(picked("p-b"))]);
    if (d.k !== undefined) return answer(d.k); if (d.turn !== undefined) { seen = +d.turn === lastTurn(g.events) ? null : +d.turn; sel = null; draw(); return tick(); }
    if ("back" in d) { seen = null; draw(); return tick(); } if ("from" in d) return fromHere(); if ("clear" in d) { sel = null; return draw(); } if ("again" in d) return begin(mode, newSeed(), decks);
    if ("new" in d) { clearTimeout(timer); $("p-game").hidden = true; $("p-setup").hidden = false; return fill(); }
    if ("info" in d) return detail(sel.startsWith("hand:") ? sel.slice(5) : g.mon(+sel[0], sel.slice(2)).id);
    if (d.hand) { const os = g.ask.opts.filter(o => o.hand !== undefined && o.card === d.hand); if (g.ask.kind !== "turn" && os.length === 1) return answer(os[0].k); sel = sel === `hand:${d.hand}` ? null : `hand:${d.hand}`; return draw(); }
    if (d.at) { const [p, w] = d.at.split(":"), os = seen === null && g.ask && !bot(g.ask.p) ? g.ask.opts.filter(o => o.at?.join(":") === d.at) : []; const m = seen === null ? g.mon(+p, w) : null;
      if (sel?.startsWith("hand:")) { const o = os.find(z => z.card === sel.slice(5)); if (o) return answer(o.k); }
      if (os.length === 1 && g.ask.kind !== "turn") return answer(os[0].k); if (os.length) { sel = sel === d.at ? null : d.at; return draw(); } const s = past(seen ?? 999).sides[p]; return detail(m?.id ?? (w === "active" ? s.act : s.bench[+w[5]]).id); }
  });
  $("p-a").onchange = $("p-b").onchange = warn; $("p-sim").onclick = () => { if ($("p-sim").textContent === "Stop") stop = true; else simulate(); };
  $("p-undo").onclick = undo; $("p-pause").onclick = () => { paused = !paused; draw(); tick(); }; $("p-hands").onchange = () => draw();
  $("p-mark").onclick = () => { const t = seen ?? lastTurn(g.events); marks.has(t) ? marks.delete(t) : marks.add(t); draw(); };
  $("p-link").onclick = () => copy(`${location.origin}${location.pathname}#g-${code()}${seen === null ? "" : `~${seen}`}`, seen === null ? "Link to this game" : `Link to turn ${seen}`, "p-said");
  $("p-copy").onclick = () => copy(saved(), "Battle log", "p-said");
  $("p-save").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([saved()], { type: "application/x-ndjson" })); a.download = `turnmark-${names.map(n => n.replace(/[^A-Za-z0-9]+/g, "-")).join("-vs-")}.battlelog.jsonl`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); $("p-said").textContent = "Log saved to your downloads."; };
  $("o-go").onclick = () => load($("o-text").value); $("o-file").onchange = async e => { const f = e.target.files[0]; if (f) load(f.size > 5e6 ? "too big" : await f.text()); e.target.value = ""; };
  fill(); return { fill: () => { if ($("p-game").hidden) fill(); tick(); }, open };
}
