# Preregistration: test 6, seed robustness of test 3

Written and committed before the robustness code exists and before any result. It is never edited after the first commit.

## Question

Test 3 passed 28 of 28 conditions with one bootstrap seed (20261215) and one seed for the synthetic agents (42). Did that depend on lucky random numbers?

## Data and engine

- **Data:** test 3's dataset, `data/hindsight-windows.json` (sha256 9a2f1d3d…), with its two datasets (Opus's and Sonnet's 531 windows).
- **Engine:** test 3's (`src/engine3.ts` at e3bbfcc), unchanged in every setting except the seed.
- **The copy:**
  - The frozen file is not touched, because test 4 depends on it.
  - The script uses a copy, `src/engine3-seeded.ts`, which differs only in taking the bootstrap seed as a parameter.
  - Before anything else, the script checks that the copy with seed 20261215 gives **exactly** the same per-window results as `src/engine3.ts`, for every agent on both datasets. If it doesn't, the test stops.
- **Agents:** test 3's 12 no-skill bots, 3 synthetic skilled agents and the 2 real agents, with the same definitions. Only the synthetic agents' generator seed changes.

## Seeds (fixed here)

20 runs, *k* = 1 … 20:

- Bootstrap seed: 20261215 + *k*.
- Synthetic-agent LCG seed: 42 + 1000 × *k* (instead of 42).

The no-skill bots and the real agents depend only on the bootstrap seed. The synthetic agents depend on both.

## What is reported

For each run, all 28 of test 3's conditions:

- strong peak ≥ 100;
- moderate peak > 12;
- each of the 12 no-skill bots' peak ≤ 12;

on both datasets.

The summary gives:

- how many of the 20 runs pass all 28 conditions;
- for each condition, how many of the 20 runs it holds in;
- for each agent and dataset, the minimum, median and maximum peak over the 20 runs.

## Criterion (fixed here)

- **Robust:** all 28 conditions hold in at least **19 of the 20** runs.
- **Fragile:** anything less, reported with the conditions that failed and in how many runs.

Either way, test 3's own result stands as it was. This test measures how much it depended on the seeds.
