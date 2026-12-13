// The two proper scoring rules, identical to Hindsight's src/rules.ts.
import { check } from "./check.js";

/** Pinball (quantile) loss of quantile q at level tau, for outcome y. */
export function pinball(tau: number, q: number, y: number): number {
  check(tau > 0 && tau < 1, "tau in (0,1)");
  const d = y - q;
  return Math.max(tau * d, (tau - 1) * d);
}

/** Mean pinball over P10, P50, P90. */
export const pinball3 = (p10: number, p50: number, p90: number, y: number) =>
  (pinball(0.1, p10, y) + pinball(0.5, p50, y) + pinball(0.9, p90, y)) / 3;

/** Brier score of probability p for a yes/no outcome. */
export function brier(p: number, outcome: boolean): number {
  check(p >= 0 && p <= 1, "probability in [0,1]");
  return (p - (outcome ? 1 : 0)) ** 2;
}
