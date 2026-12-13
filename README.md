# Hindsight 2.0's scoring engine

An earned limit for AI agents, set from the evidence that the agent forecasts better than a no-skill control, with honest statistics.

[Hindsight](https://github.com/fannivvv/Hindsight) (ETHGlobal Agentic Markets) set the limit with a ladder: ×1.25 after a good window, ×0.5 after a bad one. Replays on its real record showed that a bot with no skill could reach the cap. This repo replaces the ladder with a test over many windows:

- A block bootstrap gives a lower bound on the agent's skill against a no-skill control.
- The limit rises only when that bound is above zero.

Status: **test 2 passed** (20 of 20 preregistered conditions) after test 1 failed (8 of 14). Caveats: test 2 reuses test 1's data, and a post-hoc diagnostic shows the narrowed-baseline bots were stopped only by the Brier condition, not by the range bounds. See [results/test-2.md](results/test-2.md), [results/test-2-diagnostic.md](results/test-2-diagnostic.md), [results/test-1.md](results/test-1.md), and the two preregistrations. The real proof comes from new live windows.

| Path | What it is |
|---|---|
| `PREREGISTRATION.md` | The fixed settings and the pass condition, committed before any engine code or result |
| `data/hindsight-windows.json` | Hindsight's 531 graded windows per agent, exported once from its public HCS log |
| `scripts/export-hindsight.ts` | The export, which recomputes every logged score as a check (`npm run export-hindsight`) |
