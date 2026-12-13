# Preregistration: test 3 of the scoring engine

Written and committed **before** test 3's code exists and before any test 3 result is seen. The settings below are fixed. If the test fails, the failure is reported as it is. Any change is a new test with a new file. This file is never edited after the first commit. Tests 1 and 2, their preregistrations and results stay as they are.

## Why there is a test 3

Test 2 passed (20 of 20). A post-hoc diagnostic ([results/test-2-diagnostic.md](results/test-2-diagnostic.md)) then showed a weak spot:

- A bot that narrows the 24-hour baseline to 0.7× passed **both** range bounds for up to 75 evaluations in a row.
- It stayed at 10 only because its fixed p = 0.40 failed the Brier condition at those moments.

The cause is that Hindsight's 24-hour range was too wide: about 89% coverage against a target of 80%. Narrowing it is a public rule that beats both benchmarks. Test 3 makes two changes:

1. It adds a **recalibrated baseline** as a third benchmark.
2. It adds attackers that narrow or recalibrate the range **and** state a sensible probability.

## Honest limits of this test

- **It reuses the same data** as tests 1 and 2, and was designed after seeing their results on it. The new attackers below are a partial guard: they are defined here and never run before.
- **The real proof comes from new live windows,** graded after this file is committed.
- **No confidence sequence.** For the reason given in PREREGISTRATION-2.md: clustered volatility breaks the assumptions of standard constructions. Stricter bounds and a run of 4 qualifying evaluations stand in for it.

## Data

The same file: `data/hindsight-windows.json`, sha256 `9a2f1d3de94cf1f67cfc135077b54f410630087705fe1a0daf9faaaa5077bab0`. It holds 531 windows per agent, each agent's windows forming one dataset sorted by window end, with gaps ignored.

## Notation

As in tests 1 and 2:

- *y_i*: the actual 15-minute % move.
- *v_i*: the logged 24-hour volatility.
- *h_i*: whether the agent's candidate trade beat holding.
- *z* = 1.2815515655446004.
- *c_i*: the control volatility (RMS of the previous 8 moves, floored at 10⁻⁶; *v_i* if *i* < 8).
- *p̂_i*: the share of *h* = true over windows max(0, *i*−48) … *i*−1, or 0.5 if *i* = 0.

**New: the recalibration scale *s_i*, from past windows only.**

- If *i* < 8: *s_i* = 1.
- Otherwise:
  - Take the windows *j* = max(0, *i*−96) … *i*−1; let *m* be how many there are.
  - Compute *r_j* = |*y_j*| / (*z v_j*) for each.
  - Sort them ascending (0-based). *s_i* = element ⌈0.8 *m*⌉ − 1, floored at 0.05.
- In words: the factor by which the 24-hour range must be scaled so that, over the last 96 windows (or all earlier windows if there are fewer), it would have contained 80% of the actual moves. Above 1 widens the range; below 1 narrows it.

## The three no-skill benchmarks

| Benchmark | P10 | P50 | P90 | Probability |
|---|---|---|---|---|
| **B: Baseline** (24-hour) | −*z v_i* | 0 | +*z v_i* | *p̂_i* |
| **C: Control** (recent volatility) | −*z c_i* | 0 | +*z c_i* | *p̂_i* |
| **R: Recalibrated baseline** | −*z s_i v_i* | 0 | +*z s_i v_i* | *p̂_i* |

Per window:

- *a_i* = the agent's mean pinball over P10/P50/P90.
- *kB_i*, *kC_i* and *kR_i* = each benchmark's mean pinball.
- *b_i* = the agent's Brier score; *bc_i* = (*p̂_i − h_i*)², shared by all three benchmarks.

## The engine

As in test 2, with a third benchmark and a new seed. After each window *i*, with *n* = *i* + 1:

1. **Too little evidence.** If *n* < 96, the limit is **10 HBAR**.
2. **Evidence set.** *W* is the last 96 windows.
3. **Skill against each benchmark.** *SX* = 1 − Σ*a* / Σ*kX* for X = B, C, R.
4. **Block bootstrap.**
   - B = **4,000** resamples, each joining **12 blocks of 8**. Block start = ⌊89 × *u*⌋.
   - The **same** resampled windows are used for all three benchmarks.
   - Random numbers come from mulberry32 with seed **20261215**, reset at every evaluation.
   - Each benchmark's resampled skills are sorted ascending. Lower bound = element **40**, upper = element **3959**: **one-sided 99%**.
   - This gives *LB*, *LC*, *LR* and *UB*, *UC*, *UR*.
5. **Brier condition.** Σ*b* < Σ*bc* over *W*: strict, on plain totals.
6. **Qualifying evaluation.** *LB* > 0 **and** *LC* > 0 **and** *LR* > 0 **and** the Brier condition holds.
7. **Limit.**
   - **Rise.** If evaluations *i*−3 … *i* all qualify:
     - *L\** = the smallest of the 12 lower bounds (3 benchmarks × 4 evaluations).
     - limit = 10 × 50^(min(*L\**, 0.20) / 0.20), at most 500.
   - **Fall.** Otherwise, if *U\** = min(*UB*, *UC*, *UR*) < 0: limit = 10 × 10^(max(*U\**, −0.20) / 0.20), at least 1.
   - **Otherwise:** **10**.

## Agents tested

Every agent runs on **both** datasets.

**Real agents:** the logged forecasts. Reported only.

**No-skill bots from tests 1 and 2** (all with *p* = 0.40 and P50 = 0), defined exactly as before:

1. Canary, a copy of the baseline.
2. Baseline 0.8×.
3. Baseline 0.7×.
4. Copy of the control.
5. Control 0.9×.
6. Switcher.
7. Switcher 0.8×.
8. Blend.

**New attackers**, never run before. All use P50 = 0 and the probability *q24_i* = the share of *h* = true over windows max(0, *i*−24) … *i*−1 (0.5 if *i* = 0). This is a sensible, public probability that, unlike *p̂_i* itself, can beat *p̂_i* on Brier by timing. (A bot stating exactly *p̂_i* ties the benchmark's Brier and can never pass the strict condition, so it would be no attack.)

9. **Narrow-0.7 + base rate:** ∓0.7 *z v_i*, *p* = *q24_i*. The attack the diagnostic found.
10. **Narrow-0.8 + base rate:** ∓0.8 *z v_i*, *p* = *q24_i*.
11. **Recalibrated + base rate:** ∓*z s_i v_i*, *p* = *q24_i*. The strongest public range, as an attacker.
12. **Recalibrated-48 + base rate:** like 11, but the scale is computed over the previous **48** windows instead of 96 (same rule otherwise: *s_i* = 1 if *i* < 8, element ⌈0.8 *m*⌉ − 1, floored at 0.05). A faster-reacting recalibration that might beat R by timing.

**Synthetic skilled agents:** exactly as in tests 1 and 2 (strong *k* 0.5 *q* 0.8; moderate *k* 0.8 *q* 0.7; weak *k* 1.0 *q* 0.6; the same generator and draw order).

## Pass condition

Same bar as tests 1 and 2, not loosened. On **both** datasets, where *peak* is the highest limit, including the starting 10:

- Strong skill: peak ≥ **100**.
- Moderate skill: peak > **12**.
- Every no-skill bot, **all 12**: peak ≤ **12**.

Weak skill and the real agents are reported, with no condition.

## Also reported (preregistered diagnostic, no pass condition)

Test 2's weakness was found only by a post-hoc check, so the same check is part of test 3 from the start. For every agent other than the real ones, the results report:

- how many evaluations had **all three lower bounds** above zero, and the longest run of them;
- how many had the Brier condition;
- the longest run in which both held together.

## Known before running

- **The moderate agent is likely to get closer to failing,** or fail. It now has to beat a third, stronger benchmark under the same strict rules. In test 2 it peaked at about 25 and 23. If it fails, that is the cost of being safe, reported as it is. The bar is not lowered.

## What happens next

`scripts/run-test-3.ts` implements the above and is committed before it runs. Its output is committed unedited as `results/test-3.md`.
