# Hindsight 2.0's scoring engine

An earned limit for AI agents, set from the evidence that the agent forecasts better than a no-skill control, with honest statistics.

[Hindsight](https://github.com/fannivvv/Hindsight) (ETHGlobal Agentic Markets) set the limit with a ladder: ×1.25 after a good window, ×0.5 after a bad one. Replays on its real record showed that a bot with no skill could reach the cap. This repo replaces the ladder with a test over many windows:

- A block bootstrap gives a lower bound on the agent's skill against a no-skill control.
- The limit rises only when that bound is above zero.

Status: **test 3 passed** (28 of 28 preregistered conditions), after test 1 failed and test 2 passed with a weak spot. Caveats: (1) the narrow-0.7 + base-rate attacker did get through the gate in 5 evaluations, but its bound was barely above zero, so it rose only to 10.007 / 10.036 HBAR (bar: ≤ 12); (2) the moderate skilled agent only just passes (peaks 21.8 / 16.5); (3) all three tests reuse the same data. The real proof comes from new live windows. See [results/test-3.md](results/test-3.md) and the earlier results and preregistrations.

| Path | What it is |
|---|---|
| `PREREGISTRATION.md` | The fixed settings and the pass condition, committed before any engine code or result |
| `data/hindsight-windows.json` | Hindsight's 531 graded windows per agent, exported once from its public HCS log |
| `scripts/export-hindsight.ts` | The export, which recomputes every logged score as a check (`npm run export-hindsight`) |
