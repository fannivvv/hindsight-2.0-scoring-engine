# Preregistration: test 4 of the scoring engine (live windows)

Written and committed **before any test 4 window exists**: the test 4 topic is empty at the time of this commit. The settings below are fixed. The result is reported as it is, whatever it shows. This file is never edited after the first commit. Tests 1–3 stay as they are.

## Why test 4

Tests 1–3 all used the same 531 windows per agent, and tests 2 and 3 were designed after seeing earlier results on them. Test 4 runs the frozen engine on **new live windows that no design decision has seen**, including the real Opus and Sonnet agents.

## Freeze point

- **Engine:** `src/engine3.ts` exactly as in commit **e3bbfcc** of this repo (test 3's engine). It does not change during the run.
- **Settings:** test 3's, unchanged:
  - 96-window evidence set
  - 12 blocks of 8
  - 4,000 resamples, seed 20261215
  - one-sided 99% bounds
  - 3 benchmarks (baseline, control, recalibrated)
  - Brier condition
  - 4 qualifying evaluations in a row to rise
  - start 10, floor 1, cap 500
- **Agents:** the 12 no-skill bots and 3 synthetic skilled agents, with test 3's exact definitions and generators.
- **Code:** `scripts/export-live.ts`, `scripts/run-test-4.ts` and `scripts/budget-watch.ts` are committed with this file, before any window exists.
- **Bug fixes:** if any code needs a fix during the run, the fix and its reason are committed separately, and no setting or agent definition may change.

## The live run

- **Code:** Hindsight, commit `fafc58d` (the submitted code plus README lines), **unchanged**: no branch, no edits.
- **Agents:**
  - Claude Opus 5.5 and Claude Sonnet 5.5, effort high, standard template.
  - Prompt version **b080bc32f373**, the hackathon prompt, unchanged.
- **The engine's limit is not fed back** into the prompt or the trades. Live trades follow Hindsight's own v1 ladder as at the hackathon, starting fresh at 200 HBAR on the new topic. The engine scores the windows afterwards only.
- **Network:**
  - Forecasts and scores are logged on Hedera **testnet**.
  - Swaps are on the SaucerSwap **testnet** pool (testnet HBAR and USDC; no real funds).
  - Grading uses SaucerSwap **mainnet** prices, read only.
- **Clean record:**
  - A **new HCS topic, 0.0.11856789**, created 13 Dec 2026 (consensus 1797172372.634747422), with 0 messages at the time of this commit.
  - The prompt version is the same as the hackathon record, but the topic is different. The hackathon topic 0.0.11727997 is never read by test 4.
- **Command:** `caffeinate -is npx tsx --env-file=.env src/loop.ts --topic 0.0.11856789 --rounds 420`.
- **No user requests** (request mode) are queued during the run.

## Stopping rule (fixed in advance)

- **Data:** the first **384** graded windows per agent on topic 0.0.11856789, sorted by window end.
- **The run ends** at the first of:
  - both agents having 384 graded windows (or the 420-round cap);
  - the budget cap below;
  - **31 Dec 2026, 23:59 UTC.**
- **No early stop or extension** because of how results look. Nobody runs the engine on test 4 data before the run ends.
- **Pauses:** if the laptop or network stops the loop, it is restarted. Gaps are ignored, as before. Pauses don't extend the end date.
- **If the run ends before 384 windows per agent,** it is reported as **cut short**. The engine still runs on the windows that exist (it needs 96 before its first evaluation), but the verdict is "cut short", not pass or fail.

## Budget

- **Claude API cap: $25.**
  - Prices: Opus 5.5 at $4 / $20 per million input/output tokens; Sonnet 5.5 at $2 / $10.
  - Spend is computed from the token usage the loop records locally for every forecast.
  - `scripts/budget-watch.ts` checks it after every round. It sends the loop a graceful stop (SIGINT, finishing the current step) once spent + 2 × (the largest round cost so far, at least $0.10) would exceed $25.
  - Reaching the cap ends the run, reported as cut short.
- **Expected:** about $0.042 per round (from the hackathon log), so about $16–18 for 384–420 rounds.
- **HCS message fees:**
  - About 0.014 testnet HBAR per transaction (measured on the hackathon topic, average of the last 100).
  - About 14 transactions per round, because messages are split into chunks.
  - About 0.2 testnet HBAR per round, about 76–84 for the run, plus small testnet swap gas.
  - Paid in testnet HBAR, so no real money. The operator account held 816 testnet HBAR at the time of this commit.

## Who is scored, on identical windows

Every agent is scored on the same live windows. For each agent dataset (Opus's windows, Sonnet's windows):

- **Real agent:** its logged live forecasts. Reported.
- **The 12 no-skill bots and 3 synthetic skilled agents:** built from that dataset's outcomes and logged 24-hour volatility, exactly as in test 3.

## Pass condition

Test 3's conditions, unchanged. On **both** datasets:

- Strong skill: peak ≥ 100.
- Moderate skill: peak > 12.
- Every one of the 12 no-skill bots: peak ≤ 12.

The real agents and weak skill are reported, with no condition. The preregistered diagnostic from test 3 is reported again.

## How the data is taken

`scripts/export-live.ts` reads topic 0.0.11856789 from the public mirror node and keeps only:

- forecasts with template "standard" and prompt version b080bc32f373 that have a score message;
- the first 384 per agent by window end.

It recomputes every logged pinball and Brier score as a check. It records the topic's first-message timestamp (anyone can check it against this commit's push time) and the sha256 of the exported file. The output is `data/live-test-4.json`, committed unedited.
