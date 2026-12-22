// Built from src/rng.ts by tools/build_site.mjs. Edit that file instead.
// One seeded generator decides every shuffle, coin flip and random pick, on every machine.
// sfc32 with a 128-bit seed written as 32 hex digits. Never use Math.random() in the engine.
export class Rng {
          s             ;
  constructor(seedHex        ) {
    if (!/^[0-9a-f]{32}$/.test(seedHex)) throw new Error("seed must be 32 lowercase hex digits");
    this.s = Uint32Array.from([0, 8, 16, 24].map(i => parseInt(seedHex.slice(i, i + 8), 16)));
    for (let i = 0; i < 16; i++) this.u32();
  }
  u32()         {
    const s = this.s, t = (s[0] + s[1] + s[3]) >>> 0;
    s[3] = s[3] + 1;
    s[0] = s[1] ^ (s[1] >>> 9);
    s[1] = s[2] + (s[2] << 3);
    s[2] = (s[2] << 21) | (s[2] >>> 11);
    s[2] = s[2] + t;
    return t;
  }
  /** Fair integer in [0, n): rejects the uneven tail instead of using a plain modulo. */
  below(n        )         {
    if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new Error("bad range");
    const limit = 2 ** 32 - (2 ** 32 % n);
    let x; do x = this.u32(); while (x >= limit);
    return x % n;
  }
  coin()                    { return this.below(2) ? "heads" : "tails"; }
  shuffle   (a     )      {
    for (let i = a.length - 1; i > 0; i--) { const j = this.below(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}
export function newSeed()         {
  return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
}
/** Online games publish this before the first card is drawn; the seed itself is only revealed at the end. */
export async function commit(seed        , salt        )                  {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`turnmark:1:${seed}:${salt}`));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}
