# Hindsight 2.0's scoring engine

An earned limit for AI agents, set from the evidence that the agent forecasts better than a no-skill control, with honest statistics.

[Hindsight](https://github.com/fannivvv/Hindsight) (ETHGlobal Agentic Markets) set the limit with a ladder: ×1.25 after a good window, ×0.5 after a bad one. Replays on its real record showed that a bot with no skill could reach the cap. This repo replaces the ladder with a test over many windows:

- A block bootstrap gives a lower bound on the agent's skill against a no-skill control.
- The limit rises only when that bound is above zero.

Status: **test 1 run once: FAIL** (8 of 14 preregistered conditions). Skilled agents climb as required, but three no-skill bots peaked at 17–36 HBAR against the preregistered ≤ 12. See [results/test-1.md](results/test-1.md) and [PREREGISTRATION.md](PREREGISTRATION.md).

| Path | What it is |
|---|---|
| `PREREGISTRATION.md` | The fixed settings and the pass condition, committed before any engine code or result |
| `data/hindsight-windows.json` | Hindsight's 531 graded windows per agent, exported once from its public HCS log |
| `scripts/export-hindsight.ts` | The export, which recomputes every logged score as a check (`npm run export-hindsight`) |
