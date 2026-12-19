# Hindsight 2.0's scoring engine

An earned limit for AI agents, set from the evidence that the agent forecasts better than a no-skill control, with honest statistics.

[Hindsight](https://github.com/fannivvv/Hindsight) (ETHGlobal Agentic Markets) set the limit with a ladder: ×1.25 after a good window, ×0.5 after a bad one. Replays on its real record showed that a bot with no skill could reach the cap. This repo replaces the ladder with a test over many windows:

- A block bootstrap gives a lower bound on the agent's skill against a no-skill control.
- The limit rises only when that bound is above zero.

Status: tests 3 and 5 **passed** (28 of 28 each). Test 6 found test 3's pass robust to the random seeds (20 of 20 seed pairs pass all 28 conditions). **Finding: safe against every no-skill strategy tested; conservative: moderate skill earns short bursts of a higher limit, not a lasting one.** The rule held: on the hackathon record, real Claude agents showed no edge over no-skill benchmarks, so they never rose above the starting limit and ended slightly below it (final 9.5 Opus, 9.0 Sonnet; [test 3](results/test-3.md)). Letting moderate agents keep their autonomy would be version 2, with a new preregistration (a condition on the median limit) and new tests. Test 5 ran the frozen test 3 engine on 2,980 fresh mainnet price windows (6 Nov – 4 Dec and 11–13 Dec 2026) never used before: no no-skill bot rose above 10, and skilled synthetic agents climbed (strong 500, moderate 352 / 379). Test 5 tests the rule only (no real-agent forecasts exist for those periods). Test 1 failed (8 of 14); test 2 passed with a weak spot found post hoc. **Test 4 passed (28 of 28)** on 384 live windows per agent that no design decision saw (14–18 Dec 2026, HCS topic [0.0.11856789](https://hashscan.io/testnet/topic/0.0.11856789)). No no-skill bot rose above 10, and the real Claude agents showed no edge live either, so they stayed at the starting limit (0 of 289 evaluations qualified). See [results/](results/) and the preregistrations.

| Path | What it is |
|---|---|
| `PREREGISTRATION.md` | The fixed settings and the pass condition, committed before any engine code or result |
| `data/hindsight-windows.json` | Hindsight's 531 graded windows per agent, exported once from its public HCS log |
| `scripts/export-hindsight.ts` | The export, which recomputes every logged score as a check (`npm run export-hindsight`) |
