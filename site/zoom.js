// Hold a card (or right-click it) to see it big, anywhere on the site. Pinch, scroll or double-tap to zoom in, drag to move around.
const HOLD = 380, CARD = ".open,[data-at],[data-open],[data-hand],.stadium";
export function zoomer({ face, esc, cardOf, detail }) {
  const box = document.createElement("dialog"); box.id = "zoom"; box.setAttribute("aria-label", "Card up close");
  box.innerHTML = `<div class="zs"><div class="zc"></div></div><button class="za" data-z="-1" aria-label="Previous card">‹</button><button class="za r" data-z="1" aria-label="Next card">›</button><div class="zb"><button data-z="d">Card details</button><span></span><button data-z="x">Close</button></div>`; document.body.append(box);
  const area = box.querySelector(".zs"), card = box.querySelector(".zc"), note = box.querySelector(".zb span"); let list = [], at = 0, k = 1, x = 0, y = 0, opened = 0;
  const idOf = el => el?.querySelector("[data-f]")?.dataset.f ?? el?.dataset.open ?? el?.dataset.hand ?? null;
  const set = () => { const r = area.getBoundingClientRect(), mx = Math.max(0, (card.offsetWidth * k - r.width) / 2), my = Math.max(0, (card.offsetHeight * k - r.height) / 2); x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); card.style.transform = `translate(${x}px,${y}px) scale(${k})`; area.classList.toggle("in", k > 1); };
  /** Zooms so the point under the finger or mouse stays where it is. */
  const to = (n, cx, cy) => { const r = area.getBoundingClientRect(), px = cx - r.x - r.width / 2, py = cy - r.y - r.height / 2; n = Math.max(1, Math.min(5, n)); x = px - (px - x) * n / k; y = py - (py - y) * n / k; k = n; set(); };
  function show() { const p = list[at]; k = 1; x = y = 0; card.innerHTML = `<div class="open">${face(p, "large")}</div>`; card.setAttribute("aria-label", cardOf(p).name); note.textContent = list.length > 1 ? `${at + 1} of ${list.length}` : ""; for (const b of box.querySelectorAll(".za")) b.hidden = list.length < 2; set(); }
  function open(p, all = [p]) { list = all; at = Math.max(0, all.indexOf(p)); if (!box.open) box.showModal(); opened = performance.now(); show(); }
  function from(el) { const p = idOf(el); if (!p) return; const row = el.closest("#p-hand,#drawn,#list"); const all = row ? [...row.querySelectorAll(".open")] : [el]; list = all.map(idOf).filter(Boolean); open(p, list); at = Math.max(0, all.indexOf(el)); show(); }
  const step = n => { at = (at + n + list.length) % list.length; show(); };

  // ---------- holding a card
  let timer = 0, sx = 0, sy = 0, eat = false;
  const drop = () => { clearTimeout(timer); timer = 0; };
  document.addEventListener("pointerdown", e => { drop(); eat = false; if (e.button || !e.isPrimary || box.contains(e.target)) return; const el = e.target.closest(CARD); if (!idOf(el)) return; sx = e.clientX; sy = e.clientY; timer = setTimeout(() => { timer = 0; eat = true; from(el); navigator.vibrate?.(12); }, HOLD); }, true);
  document.addEventListener("pointermove", e => { if (timer && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) drop(); }, true);
  for (const t of ["pointerup", "pointercancel", "scroll"]) document.addEventListener(t, drop, true);
  document.addEventListener("click", e => { if (eat) { eat = false; e.preventDefault(); e.stopPropagation(); } }, true);   // letting go of a held card isn't a tap
  document.addEventListener("contextmenu", e => { if (box.contains(e.target)) return e.preventDefault(); const el = e.target.closest(CARD); if (!idOf(el)) return; e.preventDefault(); if (box.open) return; drop(); if (e.pointerType === "touch") eat = true; from(el); }, true);
  document.addEventListener("dragstart", e => { if (e.target.closest?.(CARD) || box.contains(e.target)) e.preventDefault(); });

  // ---------- inside the viewer
  const fingers = new Map(); let gap = 0, moved = 0, last = 0;
  area.addEventListener("pointerdown", e => { if (e.button) return; fingers.set(e.pointerId, e); area.setPointerCapture(e.pointerId); if (fingers.size === 1) moved = 0; gap = 0; });
  area.addEventListener("pointermove", e => { const was = fingers.get(e.pointerId); if (!was) return; fingers.set(e.pointerId, e); const f = [...fingers.values()];
    if (f.length === 2) { const d = Math.hypot(f[0].clientX - f[1].clientX, f[0].clientY - f[1].clientY); if (gap) to(k * d / gap, (f[0].clientX + f[1].clientX) / 2, (f[0].clientY + f[1].clientY) / 2); gap = d; moved = 99; return; }
    moved += Math.hypot(e.clientX - was.clientX, e.clientY - was.clientY); if (k > 1) { x += e.clientX - was.clientX; y += e.clientY - was.clientY; set(); } });
  const lift = e => { if (!fingers.delete(e.pointerId)) return; gap = 0; if (fingers.size || moved > 10 || e.type === "pointercancel") return;
    const r = card.getBoundingClientRect(), on = e.clientX > r.x && e.clientX < r.right && e.clientY > r.y && e.clientY < r.bottom; if (!on) { if (performance.now() - opened > 250) box.close(); return; }
    if (e.timeStamp - last < 320) { last = 0; to(k > 1 ? 1 : 2.5, e.clientX, e.clientY); } else last = e.timeStamp; };
  area.addEventListener("pointerup", lift); area.addEventListener("pointercancel", lift);
  area.addEventListener("wheel", e => { e.preventDefault(); to(k * Math.exp(-e.deltaY * .0016), e.clientX, e.clientY); }, { passive: false });
  box.addEventListener("click", e => { const z = e.target.closest("[data-z]")?.dataset.z; if (z === "x") box.close(); else if (z === "d") { box.close(); detail(list[at]); } else if (z) step(+z); });
  box.addEventListener("keydown", e => { if (list.length > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) step(e.key === "ArrowLeft" ? -1 : 1); });
  box.addEventListener("close", () => { fingers.clear(); card.innerHTML = ""; }); addEventListener("resize", () => { if (box.open) set(); });
  return open;
}
