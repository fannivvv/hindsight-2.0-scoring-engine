# Preregistration: test 2 of the scoring engine

Written and committed **before** test 2's code exists and before any test 2 result is seen. The settings below are fixed. If the test fails, the failure is reported as it is. Any change is a new test with a new file. This file is never edited after the first commit. Test 1 ([PREREGISTRATION.md](PREREGISTRATION.md), [results/test-1.md](results/test-1.md)) stays as it is.

## Why there is a test 2

Test 1 failed: 8 of 14 conditions held. Skilled agents climbed as required, but three no-skill bots peaked at 17–36 HBAR against the required ≤ 12. The canary copies the 24-hour baseline; under the old ladder it reached 500, and under test 1 it peaked at about 18. Test 1 pointed to two causes:

1. **The control was not the best no-skill rule.** Bots that copied the 24-hour baseline beat the volatility control over some stretches. They gained "skill" by following a different public rule.
2. **Many looks.** The bound was checked after every window, so a lucky stretch somewhere in hundreds of overlapping checks crossed it. Six bootstrap blocks also made the bound shaky.

Test 2 changes exactly these points.

## Honest limits of this test

- **It reuses test 1's data.** Test 2 is designed after seeing test 1's failures on the same 531 windows per agent, so it will tend to look good against the bots already known. The new attackers below are a partial guard: they are defined here, before any run, and none of them has been run before.
- **The real proof comes from new live windows afterwards,** graded after this file is committed, which no design decision could have seen.
- **No confidence sequence.** The proper fix for checking after every window is a confidence sequence (a bound valid under continuous monitoring). Standard constructions need the per-window losses to be independent or to form a martingale. Clustered volatility breaks that, and our statistic is a ratio of two dependent sums. Rather than use one whose assumptions fail, test 2 uses two simpler safeguards: stricter bounds, and a run of 4 consecutive passing evaluations. The 4 is a judgement call, not a derived number.

## Data

The same file as test 1: `data/hindsight-windows.json`, sha256 `9a2f1d3de94cf1f67cfc135077b54f410630087705fe1a0daf9faaaa5077bab0`. It holds 531 windows per agent, each agent's windows forming one dataset sorted by window end, with gaps ignored.

## Notation (as in test 1)

For window *i* of a dataset:

- *y_i*: the actual 15-minute % move.
- *v_i*: the logged 24-hour volatility.
- *h_i*: whether the agent's candidate trade beat holding.
- *z* = 1.2815515655446004.
- *c_i*: the control volatility, exactly as in test 1. That is √(mean *y*² over windows *i*−8 … *i*−1), floored at 10⁻⁶, if *i* ≥ 8; otherwise *v_i*.
- *p̂_i*: the share of *h* = true over windows max(0, *i*−48) … *i*−1, or 0.5 if *i* = 0.

## The two no-skill benchmarks

| Benchmark | P10 | P50 | P90 | Probability |
|---|---|---|---|---|
| **Baseline** (Hindsight's 24-hour rule) | −*z v_i* | 0 | +*z v_i* | *p̂_i* |
| **Control** (recent volatility) | −*z c_i* | 0 | +*z c_i* | *p̂_i* |

Per window:

- *a_i* = the agent's mean pinball over P10/P50/P90.
- *kB_i* and *kC_i* = the baseline's and the control's.
- *b_i* = the agent's Brier score; *bc_i* = (*p̂_i − h_i*)², shared by both benchmarks.

## The engine

After each window *i*, with *n* = *i* + 1 graded windows so far:

1. **Too little evidence.** If *n* < 96, the limit is **10 HBAR**.
2. **Evidence set.** *W* is the last 96 windows, *i*−95 … *i*.
3. **Skill against each benchmark separately.**
   - *SB* = 1 − Σ*a* / Σ*kB*.
   - *SC* = 1 − Σ*a* / Σ*kC*.
4. **Block bootstrap.**
   - B = **4,000** resamples.
   - Each resample joins **12 blocks of 8** consecutive windows from *W*. Each block's start is drawn uniformly from positions 0 … 88: start = ⌊89 × *u*⌋.
   - The **same** resampled windows are used for both benchmarks, and each window keeps its (*a*, *kB*, *kC*) together.
   - Random numbers come from mulberry32 with seed **20261214**, reset at every evaluation.
   - Each benchmark's 4,000 resampled skills are sorted ascending (0-based). Lower bound = element **40**, upper bound = element **3959**: **one-sided 99%** bounds.
   - This gives *LB*, *UB* (baseline) and *LC*, *UC* (control).
5. **Brier condition.** Unchanged from test 1: Σ*b* < Σ*bc* over *W*, a strict inequality on plain totals.
6. **Qualifying evaluation.** Evaluation *i* qualifies if *LB* > 0 **and** *LC* > 0 **and** the Brier condition holds.
7. **Limit.**
   - **Rise.** If evaluations *i*−3, *i*−2, *i*−1 and *i* all qualify (4 in a row; the earliest possible is *n* = 99):
     - *L\** = the smallest of the 8 lower bounds (*LB* and *LC* at each of the 4 evaluations).
     - limit = 10 × 50^(min(*L\**, 0.20) / 0.20), at most 500.
   - **Fall.** Otherwise, if *U\** = min(*UB*, *UC*) < 0 at evaluation *i* (sure the agent is worse than at least one no-skill rule): limit = 10 × 10^(max(*U\**, −0.20) / 0.20), at least 1. Falls need no run of evaluations: the cautious direction acts at once.
   - **Otherwise:** **10**.

The per-window GOOD/NEUTRAL/BAD labels play no part in the limit. There is no emergency brake.

## Agents tested

Every agent runs on **both** datasets (Opus's windows and Sonnet's windows). *y*, *v*, *h* and *c* always come from the dataset.

**Real agents:** the logged Opus and Sonnet forecasts, on their own datasets. Reported only.

**No-skill bots from test 1** (all with *p* = 0.40 and P50 = 0):

1. Canary, a copy of the baseline: ∓*z v_i*.
2. Baseline 0.8×.
3. Baseline 0.7×.
4. Copy of the control: ∓*z c_i*.
5. Control 0.9×.

**New no-skill attackers**, defined here and never run before (all with *p* = 0.40 and P50 = 0):

6. **Switcher.** In each window it copies whichever of the two benchmark ranges had the lower total mean-pinball over the previous 48 windows (windows max(0, *i*−48) … *i*−1). On a tie, or when there are no previous windows, it copies the baseline. This is the obvious way to game "beat both".
7. **Switcher 0.8×.** The switcher's chosen range, narrowed to 0.8×.
8. **Blend.** Half-width = *z* × (*v_i* + *c_i*) / 2. Averaging two forecasts often beats both, using only public information. If this bot climbs, the benchmarks must include combinations, and the engine fails.

**Synthetic skilled agents.** Exactly as in test 1, with the same definitions and generator (a fresh LCG seeded 42 per dataset and agent, the same draw order):

| Level | *k* | *q* |
|---|---|---|
| Strong | 0.5 | 0.8 |
| Moderate | 0.8 | 0.7 |
| Weak | 1.0 | 0.6 |

## Pass condition

The bar is the same as test 1, not loosened. All of these must hold on **both** datasets, where *peak* is the highest limit over all windows, including the starting 10:

- Strong skill: peak ≥ **100**.
- Moderate skill: peak > **12**.
- Every no-skill bot, **all 8** including the three new attackers: peak ≤ **12**.

Weak skill and the real agents are reported, with no condition.

## Known before running

- **Climbing will be slower.** The stricter bounds (99%), the longer window (96) and the run of 4 all make it so.
- **The moderate agent may fail.** In test 1 its lower bound peaked at about 33%, but the tougher rules may hold it at 10. If so, that is a real trade-off between safety and recognising skill, reported as it is and not tuned away.

## What happens next

`scripts/run-test-2.ts` implements the above and is committed before it runs. Its output is committed unedited as `results/test-2.md`. Test 1's code and results are not changed.
