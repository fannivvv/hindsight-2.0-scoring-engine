// Test 6 only (PREREGISTRATION-6.md): a copy of engine3.ts whose ONLY difference is that the bootstrap seed is a
// parameter. engine3.ts itself stays frozen (test 4 depends on it); run-test-6.ts checks this copy reproduces it exactly.
import { check } from "./check.js";
import { brier, pinball3 } from "./scoring.js";
import { control, mulberry32, type Obs } from "./engine.js";

export const SETTINGS3 = {
  start: 10, floor: 1, cap: 500,
  windows: 96, block: 8, blocksPerResample: 12, resamples: 4000, seed: 20261215,
  lowerIndex: 40, upperIndex: 3959, streak: 4,
  capSkill: 0.2, capRatio: 50, floorSkill: -0.2, floorRatio: 10,
  recalWindows: 96, recalMinWindows: 8, recalCoverage: 0.8, recalFloor: 0.05,
  z: 1.2815515655446004,
} as const;
check(SETTINGS3.lowerIndex === Math.floor(0.01 * SETTINGS3.resamples) && SETTINGS3.upperIndex === Math.ceil(0.99 * SETTINGS3.resamples) - 1, "99% indices");

/** Recalibration scale s_i from windows before i only: the 80% quantile of |y|/(z v) over the last `stretch` windows. */
export function recalScale(obs: { y: number; v24: number }[], i: number, stretch: number): number {
  if (i < SETTINGS3.recalMinWindows) return 1;
  const past = obs.slice(Math.max(0, i - stretch), i);
  check(past.length >= SETTINGS3.recalMinWindows && past.length <= stretch, "recal stretch size");
  const r = past.map((o) => Math.abs(o.y) / (SETTINGS3.z * o.v24)).sort((a, b) => a - b);
  const s = Math.max(SETTINGS3.recalFloor, r[Math.ceil(SETTINGS3.recalCoverage * r.length) - 1]!);
  // By construction, the scaled range would have covered at least 80% of those past moves.
  // (Checked on the same ratios the scale is defined on; recomputing |y| <= s*z*v can flip a borderline window by rounding.)
  check(r.filter((x) => x <= s).length >= SETTINGS3.recalCoverage * r.length, "recal scale covers >= 80% of its stretch");
  return s;
}

export function benchmarks3(obs: Obs[]) {
  const ctl = control(obs);
  return obs.map((o, i) => ({ hB: SETTINGS3.z * o.v24, hC: SETTINGS3.z * ctl[i]!.c, hR: SETTINGS3.z * recalScale(obs, i, SETTINGS3.recalWindows) * o.v24, pHat: ctl[i]!.pHat }));
}

export function bootstrap3(a: number[], ks: number[][], seed: number) {
  const N = SETTINGS3.windows, B = SETTINGS3.block, starts = N - B + 1;
  check(starts === 89 && a.length === N && ks.every((k) => k.length === N), "96 windows, starts 0..88");
  const blockSum = (v: number[]) => Array.from({ length: starts }, (_, s) => { let x = 0; for (let j = s; j < s + B; j++) x += v[j]!; return x; });
  const sa = blockSum(a), sk = ks.map(blockSum);
  const rng = mulberry32(seed);
  const stars = ks.map(() => [] as number[]);
  for (let r = 0; r < SETTINGS3.resamples; r++) {
    let x = 0; const y = ks.map(() => 0);
    for (let b = 0; b < SETTINGS3.blocksPerResample; b++) { const s = Math.floor(starts * rng()); x += sa[s]!; sk.forEach((v, j) => { y[j]! += v[s]!; }); }
    y.forEach((t, j) => { check(t > 0, "benchmark loss positive"); stars[j]!.push(1 - x / t); });
  }
  const sum = (v: number[]) => v.reduce((s, x) => s + x, 0);
  return stars.map((st, j) => { st.sort((p, q) => p - q); return { S: 1 - sum(a) / sum(ks[j]!), L: st[SETTINGS3.lowerIndex]!, U: st[SETTINGS3.upperIndex]! }; });
}

export interface Eval3 { n: number; S: number[] | null; L: number[] | null; U: number[] | null; brierOk: boolean | null; allL: boolean; qualifies: boolean; limit: number }
export const riseLimit3 = (l: number) => Math.min(SETTINGS3.cap, SETTINGS3.start * SETTINGS3.capRatio ** (Math.min(l, SETTINGS3.capSkill) / SETTINGS3.capSkill));
export const fallLimit3 = (u: number) => Math.max(SETTINGS3.floor, SETTINGS3.start * SETTINGS3.floorRatio ** (Math.max(u, SETTINGS3.floorSkill) / -SETTINGS3.floorSkill));

export function run3(obs: Obs[], seed: number): Eval3[] {
  const bm = benchmarks3(obs);
  const a = obs.map((o) => pinball3(o.p10, o.p50, o.p90, o.y));
  const ks = (["hB", "hC", "hR"] as const).map((h) => obs.map((o, i) => pinball3(-bm[i]![h], 0, bm[i]![h], o.y)));
  const b = obs.map((o) => brier(o.p, o.h));
  const bc = obs.map((o, i) => brier(bm[i]!.pHat, o.h));
  const out: Eval3[] = [];
  obs.forEach((_, i) => {
    const n = i + 1;
    if (n < SETTINGS3.windows) { out.push({ n, S: null, L: null, U: null, brierOk: null, allL: false, qualifies: false, limit: SETTINGS3.start }); return; }
    const w = (x: number[]) => x.slice(i - SETTINGS3.windows + 1, i + 1);
    const bs = bootstrap3(w(a), ks.map(w), seed);
    const sum = (v: number[]) => v.reduce((s, x) => s + x, 0);
    const brierOk = sum(w(b)) < sum(w(bc));
    const L = bs.map((x) => x.L), U = bs.map((x) => x.U);
    L.forEach((l, j) => check(l <= U[j]!, "lower <= upper"));
    const allL = L.every((l) => l > 0);
    const cur: Eval3 = { n, S: bs.map((x) => x.S), L, U, brierOk, allL, qualifies: allL && brierOk, limit: SETTINGS3.start };
    const lastFour = [...out.slice(-(SETTINGS3.streak - 1)), cur];
    const uStar = Math.min(...U);
    if (lastFour.length === SETTINGS3.streak && lastFour.every((e) => e.qualifies)) {
      const lStar = Math.min(...lastFour.flatMap((e) => e.L!));
      check(lStar > 0 && uStar >= 0, "rising: positive bounds, not sure-worse");
      cur.limit = riseLimit3(lStar);
    } else if (uStar < 0) cur.limit = fallLimit3(uStar);
    check(cur.limit >= SETTINGS3.floor && cur.limit <= SETTINGS3.cap, "limit within floor..cap");
    check(cur.limit <= SETTINGS3.start || (n >= 99 && lastFour.every((e) => e.qualifies)), "rises only after 4 qualifying evaluations");
    check(cur.limit >= SETTINGS3.start || uStar < 0, "falls only with U* < 0");
    out.push(cur);
  });
  return out;
}
