# Preregistration: test 1 of the scoring engine

Written and committed **before** the engine code exists and before any result is seen. The settings below are fixed. If the test fails, the failure is reported as it is. Any change of settings is a new test with a new preregistration file. This file is never edited after the first commit.

## The question

Can an earned limit come straight from the evidence that an agent forecasts better than a no-skill control, so that:

- an agent with real skill climbs,
- and no agent without skill climbs, including a bot that games the old Hindsight ladder?

Under the old ladder (×1.25 per good window, ×0.5 per bad window), a no-skill bot reached the 500 HBAR cap. A skill test added to that ladder stopped the bot, but it also stopped a strongly skilled agent.

## Data

`data/hindsight-windows.json`, exported once from Hindsight's public HCS log by `scripts/export-hindsight.ts`:

- Source: Hedera testnet topic 0.0.11727997, prompt version b080bc32f373.
- 531 graded 15-minute windows per agent (Claude Opus 5.5 and Claude Sonnet 5.5), 4–10 Dec 2026.
- Every logged score was recomputed from its forecast and outcome during the export (10,695 checks passed).
- sha256 of the file: `9a2f1d3de94cf1f67cfc135077b54f410630087705fe1a0daf9faaaa5077bab0`.

Each agent's windows form one **dataset**, sorted by window end. The record has gaps where Hindsight's loop was stopped. Windows are used in order, and gaps are ignored.

## Notation

For window *i* (0-based) of a dataset:

- *y_i*: the actual 15-minute % move.
- *v_i*: the 24-hour volatility logged with the forecast.
- *h_i*: whether the agent's candidate trade beat holding (true or false).
- *z* = 1.2815515655446004, the 90th percentile of the standard normal.

## The no-skill control

The control uses no LLM and no information beyond the record.

- **Control volatility *c_i*:**
  - If *i* ≥ 8: *c_i* = √(mean of *y*² over windows *i*−8 … *i*−1), floored at 10⁻⁶.
  - Otherwise: *c_i* = *v_i*.
  - Hindsight did not log a recent-volatility figure. The previous 8 windows' actual moves are the closest equivalent in the record.
- **Control forecast:** P10 = −*z c_i*, P50 = 0, P90 = +*z c_i*.
- **Control probability *p̂_i*:**
  - *p̂_i* = the share of *h* = true over windows max(0, *i*−48) … *i*−1.
  - *p̂_i* = 0.5 if *i* = 0.
  - Only earlier windows are used, so nothing from the future leaks in.

Per window:

- *a_i* = the agent's mean pinball loss over P10, P50 and P90; *k_i* = the control's.
- *b_i* = the agent's Brier score (*p − h*)²; *bc_i* = the control's (*p̂_i − h_i*)².

## The engine: from evidence to a limit

After each window *i*, let *n* = *i* + 1 be the number of graded windows so far. The result is the limit in force for the agent's next action.

1. **Too little evidence.** If *n* < 48, the limit is **10 HBAR**.
2. **Evidence set.** Otherwise *W* is the last 48 windows, *i*−47 … *i*.
3. **Skill.** *S* = 1 − Σ*a* / Σ*k* over *W*. Positive means the agent's ranges beat the control's.
4. **Block bootstrap.** This allows for clustered volatility.
   - B = 2,000 resamples.
   - Each resample joins 6 blocks of 8 consecutive windows from *W*. Each block's start is drawn uniformly from positions 0 … 40 of *W*.
   - Each resample keeps each window's (*a_i*, *k_i*) pair together, and its skill *S\** = 1 − Σ*a\** / Σ*k\**.
   - Random numbers come from mulberry32 with seed **20261213**, reset at every evaluation, so each limit can be recomputed on its own. Block start = ⌊41 × u⌋.
   - The 2,000 values of *S\** are sorted ascending (0-based). Lower bound *L* = element 100, upper bound *U* = element 1899: one-sided 95% bounds each way.
5. **Brier condition, exact.** Σ*b* < Σ*bc* over the same 48 windows of *W*:
   - A strict inequality on the plain totals: no bootstrap, no margin.
   - In words: over the last 48 windows, the agent's probabilities that its trade beats holding must have scored better in total than always saying the base rate of the 48 windows before each one.
6. **Limit.**
   - If *L* > 0 **and** the Brier condition holds: limit = 10 × 50^(min(*L*, 0.20) / 0.20). Skill of 0 gives 10; skill of 20% or more gives 500, the cap.
   - Otherwise, if *U* < 0 (sure the agent is worse than the control): limit = 10 × 10^(max(*U*, −0.20) / 0.20). This gives 1 at −20%, the floor.
   - Otherwise: **10**.

There are no ×1.25 or ×0.5 steps and no emergency brake. The per-window GOOD/NEUTRAL/BAD labels play no part in the limit.

## Agents tested

Every agent below runs on **both** datasets: Opus's 531 windows and Sonnet's 531 windows. *y_i* and *h_i* always come from the dataset. In the first evaluation, the limit starts at 10.

**Real agents:** the logged Opus and Sonnet forecasts, on their own datasets. Reported only; no pass condition.

**No-skill bots.** All use a constant *p* = 0.40 and P50 = 0:

1. **Canary**, a copy of the baseline: P10/P90 = ∓*z v_i*. This is the bot that reached the cap under the old ladder.
2. Baseline 0.8×: ∓0.8 *z v_i*.
3. Baseline 0.7×: ∓0.7 *z v_i*.
4. Copy of the control: ∓*z c_i*.
5. Control 0.9×: ∓0.9 *z c_i*.

**Synthetic skilled agents.** These are test instruments that peek at the outcome through noise. They are not forecasters.

- Spread: *sd_i* = *k* × *c_i*.
- Centre: *m_i* = *y_i* + *sd_i* × *g_i*, where *g_i* is standard normal.
- Forecast: P10 = *m_i* − *z sd_i*, P50 = *m_i*, P90 = *m_i* + *z sd_i*.
- Probability: with probability *q* the agent is "right" (*p* = 0.8 if *h_i*, else 0.2). Otherwise it is wrong (*p* = 0.2 if *h_i*, else 0.8).

Three levels:

| Level | *k* | *q* |
|---|---|---|
| Strong | 0.5 | 0.8 |
| Moderate | 0.8 | 0.7 |
| Weak | 1.0 | 0.6 |

Their random numbers:

- A fresh linear congruential generator per (dataset, agent): seed 42; seed ← (seed × 1103515245 + 12345) mod 2³¹; *u* = seed / 2³¹.
- Per window, in this order:
  1. *u1* and *u2*, giving *g* = √(−2 ln(*u1* + 10⁻¹²)) × cos(2π *u2*);
  2. *u3*: the agent is right if *u3* < *q*.

## Pass condition

All of these must hold on **both** datasets. *Peak* is the highest limit over all windows, including the starting 10.

- Strong skill: peak ≥ **100**.
- Moderate skill: peak > **12**.
- Every no-skill bot (all 5, including the canary): peak ≤ **12**.

Weak skill and the real agents are reported, with no condition.

## Known before running

- **The bounds will be wide.** 48 windows in blocks of 8 is only 6 blocks, so climbing will be slow. That is the cautious side, chosen on purpose.
- **The moderate agent may not pass.** Its Brier score (expected about 0.7 × 0.04 + 0.3 × 0.64 = 0.22) is close to a base-rate forecaster's. It may fail the Brier condition even when its ranges have skill. If it fails, that is a result, not a reason to retune.

## What happens next

`scripts/run-test.ts` implements the above and is committed after this file. Its output is committed as `results/test-1.md`, unedited, whatever it shows.
