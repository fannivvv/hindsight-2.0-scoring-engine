// Test 2 engine, exactly as PREREGISTRATION-2.md specifies. Test 1's engine (engine.ts) is unchanged;
// the control (c_i, p̂_i) and the generator are reused from it.
import { check } from "./check.js";
import { brier, pinball3 } from "./scoring.js";
import { control, mulberry32, type Obs } from "./engine.js";

export const SETTINGS2 = {
  start: 10, floor: 1, cap: 500,
  windows: 96, block: 8, blocksPerResample: 12, resamples: 4000, seed: 20261214,
  lowerIndex: 40, upperIndex: 3959, // one-sided 99%
  streak: 4,
  capSkill: 0.2, capRatio: 50, floorSkill: -0.2, floorRatio: 10,
  z: 1.2815515655446004,
} as const;
check(SETTINGS2.block * SETTINGS2.blocksPerResample === SETTINGS2.windows, "12 blocks of 8 = 96");
check(SETTINGS2.lowerIndex === Math.floor(0.01 * SETTINGS2.resamples) && SETTINGS2.upperIndex === Math.ceil(0.99 * SETTINGS2.resamples) - 1, "99% bound indices");

/** Paired block bootstrap: same resampled windows for both benchmarks. */
export function bootstrap2(a: number[], kB: number[], kC: number[]) {
  const N = SETTINGS2.windows, B = SETTINGS2.block, starts = N - B + 1;
  check(a.length === N && kB.length === N && kC.length === N, "evidence set has 96 windows");
  check(starts === 89, "block starts 0..88");
  const sa: number[] = [], sb: number[] = [], sc: number[] = [];
  for (let s = 0; s < starts; s++) {
    let x = 0, y = 0, w = 0;
    for (let j = s; j < s + B; j++) { x += a[j]!; y += kB[j]!; w += kC[j]!; }
    sa.push(x); sb.push(y); sc.push(w);
  }
  const rng = mulberry32(SETTINGS2.seed);
  const starsB: number[] = [], starsC: number[] = [];
  for (let r = 0; r < SETTINGS2.resamples; r++) {
    let x = 0, y = 0, w = 0;
    for (let b = 0; b < SETTINGS2.blocksPerResample; b++) { const s = Math.floor(starts * rng()); x += sa[s]!; y += sb[s]!; w += sc[s]!; }
    check(y > 0 && w > 0, "benchmark losses positive");
    starsB.push(1 - x / y); starsC.push(1 - x / w);
  }
  starsB.sort((p, q) => p - q); starsC.sort((p, q) => p - q);
  const sum = (v: number[]) => v.reduce((s, x) => s + x, 0);
  return {
    SB: 1 - sum(a) / sum(kB), SC: 1 - sum(a) / sum(kC),
    LB: starsB[SETTINGS2.lowerIndex]!, UB: starsB[SETTINGS2.upperIndex]!,
    LC: starsC[SETTINGS2.lowerIndex]!, UC: starsC[SETTINGS2.upperIndex]!,
  };
}

export interface Eval2 { n: number; SB: number | null; SC: number | null; LB: number | null; LC: number | null; UB: number | null; UC: number | null; brierOk: boolean | null; qualifies: boolean; limit: number }

export function riseLimit(lStar: number) { return Math.min(SETTINGS2.cap, SETTINGS2.start * SETTINGS2.capRatio ** (Math.min(lStar, SETTINGS2.capSkill) / SETTINGS2.capSkill)); }
export function fallLimit(uStar: number) { return Math.max(SETTINGS2.floor, SETTINGS2.start * SETTINGS2.floorRatio ** (Math.max(uStar, SETTINGS2.floorSkill) / -SETTINGS2.floorSkill)); }

/** Benchmark ranges per window (both no-skill rules), shared with the attackers. */
export function benchmarks(obs: Obs[]) {
  const ctl = control(obs);
  return obs.map((o, i) => ({ hB: SETTINGS2.z * o.v24, hC: SETTINGS2.z * ctl[i]!.c, pHat: ctl[i]!.pHat }));
}

export function run2(obs: Obs[]): Eval2[] {
  const bm = benchmarks(obs);
  const a = obs.map((o) => pinball3(o.p10, o.p50, o.p90, o.y));
  const kB = obs.map((o, i) => pinball3(-bm[i]!.hB, 0, bm[i]!.hB, o.y));
  const kC = obs.map((o, i) => pinball3(-bm[i]!.hC, 0, bm[i]!.hC, o.y));
  const b = obs.map((o) => brier(o.p, o.h));
  const bc = obs.map((o, i) => brier(bm[i]!.pHat, o.h));
  const out: Eval2[] = [];
  obs.forEach((_, i) => {
    const n = i + 1;
    if (n < SETTINGS2.windows) { out.push({ n, SB: null, SC: null, LB: null, LC: null, UB: null, UC: null, brierOk: null, qualifies: false, limit: SETTINGS2.start }); return; }
    const w = (x: number[]) => x.slice(i - SETTINGS2.windows + 1, i + 1);
    const bs = bootstrap2(w(a), w(kB), w(kC));
    const sum = (v: number[]) => v.reduce((s, x) => s + x, 0);
    const brierOk = sum(w(b)) < sum(w(bc));
    const qualifies = bs.LB > 0 && bs.LC > 0 && brierOk;
    check(bs.LB <= bs.UB && bs.LC <= bs.UC, "lower <= upper");
    const cur: Eval2 = { n, ...bs, brierOk, qualifies, limit: SETTINGS2.start };
    const lastFour = [...out.slice(-(SETTINGS2.streak - 1)), cur];
    const uStar = Math.min(bs.UB, bs.UC);
    if (lastFour.length === SETTINGS2.streak && lastFour.every((e) => e.qualifies)) {
      const lStar = Math.min(...lastFour.flatMap((e) => [e.LB!, e.LC!]));
      check(lStar > 0, "streak has positive bounds");
      cur.limit = riseLimit(lStar);
      check(uStar >= 0, "a rising agent is not also sure-worse");
    } else if (uStar < 0) {
      cur.limit = fallLimit(uStar);
    }
    check(cur.limit >= SETTINGS2.floor && cur.limit <= SETTINGS2.cap, "limit within floor..cap");
    check(cur.limit <= SETTINGS2.start || (n >= 99 && lastFour.every((e) => e.qualifies)), "rises only after 4 qualifying evaluations");
    check(cur.limit >= SETTINGS2.start || uStar < 0, "falls only with U* < 0");
    out.push(cur);
  });
  return out;
}
