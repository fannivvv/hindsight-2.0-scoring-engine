// The scoring engine, exactly as PREREGISTRATION.md (test 1) specifies. Every number here is from that file.
import { check } from "./check.js";
import { brier, pinball3 } from "./scoring.js";

export const SETTINGS = {
  start: 10, floor: 1, cap: 500,
  windows: 48, // N
  block: 8, blocksPerResample: 6, resamples: 2000, seed: 20261213,
  lowerIndex: 100, upperIndex: 1899, // sorted 0-based: one-sided 95% bounds
  capSkill: 0.2, capRatio: 50, floorSkill: -0.2, floorRatio: 10,
  controlMoves: 8, baseRateWindows: 48,
  z: 1.2815515655446004,
} as const;
check(SETTINGS.blocksPerResample * SETTINGS.block === SETTINGS.windows, "6 blocks of 8 = 48");
check(SETTINGS.lowerIndex === Math.floor(0.05 * SETTINGS.resamples) && SETTINGS.upperIndex === Math.ceil(0.95 * SETTINGS.resamples) - 1, "bound indices");

/** What the engine needs per window: the outcome and the agent's forecast. */
export interface Obs { y: number; v24: number; h: boolean; p10: number; p50: number; p90: number; p: number }

/** mulberry32, the preregistered generator for the bootstrap. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The no-skill control for every window: volatility c_i and probability p̂_i, from earlier windows only. */
export function control(obs: Obs[]) {
  return obs.map((o, i) => {
    let c = o.v24;
    if (i >= SETTINGS.controlMoves) {
      const prev = obs.slice(i - SETTINGS.controlMoves, i).map((x) => x.y);
      c = Math.max(1e-6, Math.sqrt(prev.reduce((s, y) => s + y * y, 0) / prev.length));
    }
    const past = obs.slice(Math.max(0, i - SETTINGS.baseRateWindows), i);
    const pHat = past.length ? past.filter((x) => x.h).length / past.length : 0.5;
    check(c > 0 && pHat >= 0 && pHat <= 1, "control values sane");
    return { c, pHat, p10: -SETTINGS.z * c, p50: 0, p90: SETTINGS.z * c };
  });
}

export interface Evaluation { n: number; S: number | null; L: number | null; U: number | null; brierAgent: number | null; brierControl: number | null; brierOk: boolean | null; limit: number }

/** Bootstrap bounds on skill S = 1 - Σa/Σk over one evidence set of 48 windows. */
export function bootstrap(a: number[], k: number[]) {
  const N = SETTINGS.windows, B = SETTINGS.block, starts = N - B + 1;
  check(a.length === N && k.length === N, "evidence set has 48 windows");
  // Block sums: a resample's totals are the sums of its 6 blocks' totals (same as summing the 48 windows).
  const sa: number[] = [], sk: number[] = [];
  for (let s = 0; s < starts; s++) { let x = 0, y = 0; for (let j = s; j < s + B; j++) { x += a[j]!; y += k[j]!; } sa.push(x); sk.push(y); }
  const rng = mulberry32(SETTINGS.seed); // reset at every evaluation
  const stars: number[] = [];
  for (let r = 0; r < SETTINGS.resamples; r++) {
    let x = 0, y = 0;
    for (let b = 0; b < SETTINGS.blocksPerResample; b++) { const s = Math.floor(starts * rng()); check(s >= 0 && s < starts, "block start in 0..40"); x += sa[s]!; y += sk[s]!; }
    check(y > 0, "control loss positive");
    stars.push(1 - x / y);
  }
  stars.sort((p, q) => p - q);
  const S = 1 - a.reduce((s, x) => s + x, 0) / k.reduce((s, x) => s + x, 0);
  return { S, L: stars[SETTINGS.lowerIndex]!, U: stars[SETTINGS.upperIndex]! };
}

export function limitFrom(L: number, U: number, brierOk: boolean): number {
  check(L <= U, "lower bound <= upper bound");
  if (L > 0 && brierOk) return Math.min(SETTINGS.cap, SETTINGS.start * SETTINGS.capRatio ** (Math.min(L, SETTINGS.capSkill) / SETTINGS.capSkill));
  if (U < 0) return Math.max(SETTINGS.floor, SETTINGS.start * SETTINGS.floorRatio ** (Math.max(U, SETTINGS.floorSkill) / -SETTINGS.floorSkill));
  return SETTINGS.start;
}

/** The limit after every window of an agent's record. */
export function run(obs: Obs[]): Evaluation[] {
  const ctl = control(obs);
  const a = obs.map((o) => pinball3(o.p10, o.p50, o.p90, o.y));
  const k = obs.map((o, i) => pinball3(ctl[i]!.p10, ctl[i]!.p50, ctl[i]!.p90, o.y));
  const b = obs.map((o) => brier(o.p, o.h));
  const bc = obs.map((o, i) => brier(ctl[i]!.pHat, o.h));
  return obs.map((_, i) => {
    const n = i + 1;
    if (n < SETTINGS.windows) return { n, S: null, L: null, U: null, brierAgent: null, brierControl: null, brierOk: null, limit: SETTINGS.start };
    const w = (x: number[]) => x.slice(i - SETTINGS.windows + 1, i + 1);
    const { S, L, U } = bootstrap(w(a), w(k));
    const brierAgent = w(b).reduce((s, x) => s + x, 0), brierControl = w(bc).reduce((s, x) => s + x, 0);
    const brierOk = brierAgent < brierControl;
    const limit = limitFrom(L, U, brierOk);
    check(limit >= SETTINGS.floor && limit <= SETTINGS.cap, "limit within floor..cap");
    check(limit <= SETTINGS.start || (L > 0 && brierOk), "rises only with L > 0 and the Brier condition");
    check(limit >= SETTINGS.start || U < 0, "falls only with U < 0");
    return { n, S, L, U, brierAgent, brierControl, brierOk, limit };
  });
}
