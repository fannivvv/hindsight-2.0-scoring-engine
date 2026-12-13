# Preregistration: test 5 of the scoring engine (fresh price windows)

Written and committed **before any test 5 price is fetched**. The settings below are fixed. The result is reported as it is. This file is never edited after the first commit. Tests 1–4 are unaffected. Test 4, the live run, is preregistered separately and has not started.

## Why test 5

Tests 1–3 used the same 531 windows per agent from Hindsight's record (4–10 Dec 2026), and their attackers were designed after seeing results on them. Test 5 runs the frozen engine on **price windows from periods those tests never used**. It needs no LLM, so it can run while test 4 waits for API credits.

What it can and cannot show:

- **It tests the rule, not the real agents.** Only the no-skill bots and the synthetic skilled agents are scored. There are no Opus or Sonnet forecasts for these periods.
- **Disclosure:** Hindsight's horizon study (3 Dec 2026) looked at 7 days of 5-minute prices from about 26 Nov to 3 Dec, which overlaps segment A below. That study chose the 15-minute window length. It did not shape the engine, its settings or the attackers, which were designed on the 4–10 Dec record.

## Freeze point

- **Engine:** `src/engine3.ts` as in commit **e3bbfcc** (test 3's), unchanged. Settings as in test 3:
  - 96-window evidence set
  - 12 blocks of 8
  - 4,000 resamples, seed 20261215
  - one-sided 99% bounds
  - baseline, control and recalibrated benchmarks
  - Brier condition
  - 4 qualifying evaluations in a row
  - start 10, floor 1, cap 500
- **Agents:** test 3's 12 no-skill bots and 3 synthetic skilled agents, with the same definitions, generators and seeds. The real agents are left out because no forecasts exist.

## Data: two segments of fresh windows

The pool is the SaucerSwap V2 USDC/WHBAR pool 0.0.3964804 on Hedera **mainnet** (fee 0.15%), the one Hindsight grades on.

**Windows** are 15 minutes long, starting at UTC times on the quarter hour:

- **Segment A:** window starts from **6 Nov 2026 00:00** through **4 Dec 2026 12:45** UTC (2,700 windows). The last one ends at 13:00, before Hindsight's first logged forecast at 13:20.
- **Segment B:** window starts from **11 Dec 2026 00:00** through **13 Dec 2026 11:45** UTC (240 windows), after Hindsight's loop stopped on 10 Dec.

Segment A comes first, then segment B. The gap between them is ignored, as gaps were before. Neither segment overlaps tests 1–3's windows (4 Dec 13:35 to 10 Dec 18:45) or test 4's topic, which is empty.

**Prices**, for each grid time *t* (window starts and ends, plus a 24-hour warm-up of 96 grid points before each segment):

- **Block:** the block the public mainnet mirror node returns for `/api/v1/blocks?timestamp=gte:t&limit=1&order=asc`.
- **Price *p(t)*:** the pool's mid price in USDC per HBAR, from `slot0().sqrtPriceX96` at that block via `eth_call` on https://mainnet.hashio.io/api. This uses Hindsight's conversion (USDC is token0 with 6 decimals, WHBAR is token1 with 8). The fetch script checks it against one of Hindsight's logged (sqrtPriceX96, mid) pairs.

**Per window *k*** (start *t_k*, end *t_k* + 15 min):

- *y_k* = (*p*(end) / *p*(start) − 1) × 100.
- *v_k* = the sample standard deviation (n − 1) of the 96 consecutive 15-minute % moves over the 24 hours before *t_k*: 97 grid points ending at *t_k*. This is Hindsight's logged volatility definition.
- **Beat-hold for a 10 HBAR candidate**, with fee *f* = 0.0015 and price impact ignored:
  - buy: *h* = *p*(end) / *p*(start) > 1 / (1 − *f*)
  - sell: *h* = *p*(end) / *p*(start) < 1 − *f*
  - This closed form agreed with Hindsight's exact scorer (fee plus price impact) on **1,062 of 1,062** logged hackathon windows (candidates of 50–100 HBAR). That check was run before this file, on old data only.

**Missing data:**

- Reads are retried up to 5 times.
- If a grid point still can't be read, it is missing, and every window that needs it (as start, end, or in its 24-hour volatility) is dropped.
- The number dropped is reported.

**Two datasets** share the same windows, *y* and *v*, and differ only in *h*:

- **"Buy"**: the candidate is always "buy 10 HBAR".
- **"Sell"**: the candidate is always "sell 10 HBAR".

The fetched data is committed unedited as `data/fresh-prices-test-5.json`, with its sha256 recorded in the results.

## Who is scored

Test 3's agents, exactly as defined there, on each dataset:

- 12 no-skill bots: the canary, baseline 0.8× and 0.7×, a copy of the control, control 0.9×, switcher, switcher 0.8×, blend, narrow-0.7 + base rate, narrow-0.8 + base rate, recalibrated + base rate, recalibrated-48 + base rate.
- 3 synthetic skilled agents: strong, moderate and weak.

In test 3's code, *h* was the real agent's own candidate outcome. Here it is the fixed candidate's.

## Pass condition

Test 3's, unchanged. On **both** datasets:

- Strong skill: peak ≥ 100.
- Moderate skill: peak > 12.
- Every one of the 12 no-skill bots: peak ≤ 12.

Weak skill is reported, with no condition. The test 3 diagnostic (runs of all three lower bounds above zero, the Brier condition, and both together) is reported again.

## Order

1. This file is committed and pushed.
2. `scripts/fetch-prices-test-5.ts` and `scripts/run-test-5.ts` are committed.
3. The prices are fetched and committed.
4. The test runs once, and `results/test-5.md` is committed unedited.
