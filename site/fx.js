// Battle effects, drawn on one canvas over the field. All shapes are drawn here in code; no picture or sound files.
const COL = { grass:["#7be06a","#2f9e44","#e3ffb0"], fire:["#ff7a1a","#ffd23f","#e0301e"], water:["#4db8ff","#d4f1ff","#1766d6"], lightning:["#ffe93b","#fffbd0","#ffb300"], psychic:["#d46bff","#ff9df5","#7a2bd6"], fighting:["#ff9a4d","#c9622a","#ffe2c2"], darkness:["#8d7bd1","#2b2344","#c9b8ff"], metal:["#dfe8ee","#8ea3b0","#ffffff"], dragon:["#e6c229","#3ad1b0","#ff6b3d"], colorless:["#ffffff","#f3d6e2","#d9f24b"] };
const R = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
export function effects(host) {
  const cv = document.createElement("canvas"), c = cv.getContext("2d"); cv.className = "fx"; cv.setAttribute("aria-hidden", "true"); host.append(cv);
  let ps = [], jobs = [], raf = 0, last = 0, W = 0, H = 0;
  const still = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
  const at = (d, f) => { jobs.push({ d, f }); go(); }, add = p => { ps.push({ age: 0, vx: 0, vy: 0, g: 0, drag: 1, spin: 0, a: R(0, TAU), ...p }); };
  function go() { if (!raf) { const k = Math.min(2, devicePixelRatio || 1); W = host.clientWidth; H = host.clientHeight; cv.width = W * k; cv.height = H * k; c.setTransform(k, 0, 0, k, 0, 0); last = performance.now(); raf = requestAnimationFrame(step); } }
  function step(now) {
    const dt = Math.min(40, now - last) / 1000; last = now; c.clearRect(0, 0, W, H);
    jobs = jobs.filter(j => { j.d -= dt; if (j.d <= 0) { j.f(); return false; } return true; });
    ps = ps.filter(p => (p.age += dt) < p.life);
    for (const p of ps) { const t = p.age / p.life; p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.spin * dt; c.save(); c.globalAlpha = p.fade ? p.fade(t) : 1 - t * t; if (p.glow) c.globalCompositeOperation = "lighter"; c.translate(p.x, p.y); c.fillStyle = c.strokeStyle = p.c; draw(p, t); c.restore(); }
    raf = ps.length || jobs.length ? requestAnimationFrame(step) : 0;
  }
  function draw(p, t) {
    const s = p.s; switch (p.k) {
      case "dot": c.beginPath(); c.arc(0, 0, s * (1 - t * .6), 0, TAU); c.fill(); break;
      case "ring": c.lineWidth = p.w * (1 - t); c.beginPath(); c.ellipse(0, 0, s * (.2 + t * .8), s * (.2 + t * .8) * (p.flat ?? 1), 0, 0, TAU); c.stroke(); break;
      case "leaf": c.rotate(p.a); c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * .8, s, 0); c.quadraticCurveTo(0, s * .8, -s, 0); c.fill(); break;
      case "shard": c.rotate(p.a); c.beginPath(); c.moveTo(0, -s); c.lineTo(s * .4, 0); c.lineTo(0, s); c.lineTo(-s * .4, 0); c.fill(); break;
      case "drop": c.rotate(Math.atan2(p.vy, p.vx)); c.beginPath(); c.ellipse(0, 0, s * 1.8, s * .7, 0, 0, TAU); c.fill(); break;
      case "smoke": c.beginPath(); c.arc(0, 0, s * (.5 + t), 0, TAU); c.fill(); break;
      case "bolt": c.lineWidth = p.w; c.lineJoin = "round"; c.shadowColor = p.c; c.shadowBlur = 18; c.beginPath(); p.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); break;
      case "slash": c.rotate(p.a); c.lineWidth = p.w * (1 - t); c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * .3, -s + 2 * s * Math.min(1, t * 3), 0); c.stroke(); break;
      case "wash": c.fillRect(-W, -H, 3 * W, 3 * H); break;
    }
  }
  const bolt = (a, b, col, w) => { const n = 11, pts = []; for (let i = 0; i <= n; i++) { const k = i && i < n ? R(-1, 1) * 26 : 0; pts.push([(b.x - a.x) * i / n + k * .5, (b.y - a.y) * i / n + k]); } add({ x: a.x, y: a.y, k: "bolt", pts, w, c: col, life: .13, glow: true }); };
  const shake = n => { if (!still()) host.animate([0, 1, -1, .7, -.6, .3, 0].map(k => ({ transform: `translate(${k * n}px,${-k * n * .6}px)` })), { duration: 380 }); };
  const KIND = { grass:"leaf", water:"drop", metal:"shard", fighting:"shard", darkness:"smoke", dragon:"shard" };
  function burst(p, type, n, power = 1) {
    const [a, b, d] = COL[type] ?? COL.colorless, k = KIND[type] ?? "dot";
    for (let i = 0; i < n; i++) { const q = R(0, TAU), v = R(60, 420) * power; add({ x: p.x, y: p.y, vx: Math.cos(q) * v, vy: Math.sin(q) * v - (type === "fire" ? 90 : 0), g: type === "fire" ? -160 : type === "psychic" ? 0 : 380, drag: .965, s: R(3, 9) * (k === "smoke" ? 2.4 : 1), k, spin: R(-9, 9), c: [a, b, d][i % 3], life: R(.45, 1.05), glow: k !== "smoke" }); }
    add({ ...p, k: "ring", s: 130 * power, w: 14, c: a, life: .5, glow: true });
  }
  return {
    get busy() { return !!raf; },
    attack(a, b, type, dmg) {
      if (still() || !a) return; const [p, q, r] = COL[type] ?? COL.colorless, pow = Math.min(1.7, .7 + dmg / 150), ang = Math.atan2((b ?? a).y - a.y, (b ?? a).x - a.x);
      for (let i = 0; i < 26; i++) { const z = R(0, TAU), d = R(60, 120); add({ x: a.x + Math.cos(z) * d, y: a.y + Math.sin(z) * d, vx: -Math.cos(z) * d * 3, vy: -Math.sin(z) * d * 3, k: "dot", s: R(2, 5), c: i % 2 ? p : q, life: .32, glow: true }); }
      add({ ...a, k: "ring", s: 90, w: 8, c: q, life: .35, flat: .5, glow: true }); if (!b) return;
      const T = .42, dx = (b.x - a.x) / T, dy = (b.y - a.y) / T;
      at(.28, () => {
        if (type === "lightning") for (let i = 0; i < 7; i++) at(i * .06, () => { bolt(a, b, p, 5); bolt(a, b, q, 2); });
        else if (type === "psychic") for (let i = 0; i < 5; i++) at(i * .08, () => add({ ...a, vx: dx, vy: dy, k: "ring", s: 58 + i * 8, w: 9, c: [p, q, r][i % 3], life: T, glow: true, fade: () => .9 }));
        else if (type === "fighting" || type === "colorless") for (let i = 0; i < 3; i++) at(.2 + i * .09, () => add({ ...b, a: -.9 + i * .9, k: "slash", s: 105 * pow, w: 17, c: [q, p, "#fff"][i], life: .3, glow: true }));
        if (!["lightning", "psychic"].includes(type)) for (let i = 0; i < 46; i++) at(i * .006, () => add({ x: a.x, y: a.y + R(-24, 24), vx: dx + R(-70, 70), vy: dy + R(-90, 90), k: KIND[type] ?? "dot", s: R(4, 10), spin: R(-12, 12), c: [p, q, r][i % 3], life: T, glow: type !== "darkness", fade: () => .95 }));
      });
      at(.7, () => { burst(b, type, Math.round(46 * pow), pow); if (dmg >= 80) { shake(dmg >= 130 ? 14 : 8); add({ x: 0, y: 0, k: "wash", c: p, life: .28, fade: t => .32 * (1 - t) }); } });
    },
    energy(from, to, type) { if (still() || !to) return; const p = COL[type][0], q = COL[type][1], T = .5; for (let i = 0; i < 16; i++) at(i * .012, () => add({ ...from, vx: (to.x - from.x) / T, vy: (to.y - from.y) / T - 150, g: 600, k: "dot", s: 11 - i * .55, c: i % 2 ? p : q, life: T, glow: true, fade: () => .9 })); at(T, () => burst(to, type, 14, .45)); },
    evolve(p, type) { if (still() || !p) return; const [a, b] = COL[type] ?? COL.colorless; for (let i = 0; i < 4; i++) at(i * .1, () => add({ x: p.x, y: p.y + 60 - i * 40, k: "ring", s: 95, w: 9, flat: .32, c: i % 2 ? a : b, life: .55, glow: true })); for (let i = 0; i < 34; i++) at(R(0, .35), () => add({ x: p.x + R(-55, 55), y: p.y + 70, vy: R(-330, -140), k: "dot", s: R(2, 6), c: i % 2 ? a : "#fff", life: .8, glow: true })); },
    heal(p) { if (still() || !p) return; for (let i = 0; i < 18; i++) at(R(0, .3), () => add({ x: p.x + R(-45, 45), y: p.y + 50, vy: R(-150, -70), k: "leaf", s: R(4, 8), spin: 3, c: i % 2 ? "#aef58c" : "#fff", life: .9, glow: true })); },
    spark(p, type) { if (!still() && p) burst(p, type, 18, .5); },
    ko(p, type, d = 0) { if (still() || !p) return; at(d, () => { burst(p, type, 70, 1.35); add({ ...p, k: "ring", s: 230, w: 22, c: "#fff", life: .6, glow: true }); shake(12); }); },
    win() { if (still()) return; for (let i = 0; i < 110; i++) at(R(0, 1.1), () => add({ x: R(0, W), y: -12, vx: R(-40, 40), vy: R(90, 260), g: 60, k: "shard", s: R(6, 12), spin: R(-7, 7), c: ["#d9f24b", "#fff", "#ff7ab8", "#4db8ff"][i % 4], life: R(1.6, 2.6) })); },
    clear() { ps = []; jobs = []; }
  };
}
