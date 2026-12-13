# Amendment to test 4 (live windows)

Made 13 Dec 2026, **before test 4 has started**: topic 0.0.11856789 is still empty. PREREGISTRATION-4.md is not edited.

## Change: no overlap with test 5

Test 5's fresh price data ends with a window from 13 Dec 2026 11:45 to 12:00 UTC. Test 4's windows must not overlap it. Every live window counted in test 4 must **start on or after 14 Dec 2026 00:00 UTC**.

- `scripts/export-live.ts` checks each score's logged `windowStartTs` against that cutoff, and that the window is 15 minutes (start + 900 s = end).
- `scripts/run-test-4.ts` checks again from the exported data: window start (end − 900 s) and forecast time both on or after the cutoff. It reads the end of test 5's data from its committed file and confirms 13 Dec 12:00 UTC < cutoff. It states the earliest window start in `results/test-4.md`.

If any counted window starts before the cutoff, the scripts stop and give no verdict. **So the loop must not be started before 14 Dec 2026 00:00 UTC.**

Tested before committing on the hackathon topic (0.0.11727997, windows 4–9 Dec): the export stops at this check. With the cutoff moved back to 1 Dec only for that dry run, it passes (384 windows per agent, 11,463 checks).

## Disclosure (not a check)

Each forecast's 24-hour volatility looks back 24 hours. If the loop starts soon after 14 Dec 00:00 UTC, the first windows' volatility uses prices from 13 Dec, up to 12 hours of which also lie in test 5's data. That is an input the agent sees, not an outcome that is scored. No scored window overlaps.

## Unchanged

Everything else in PREREGISTRATION-4.md: the engine freeze, 384 windows per agent, `--rounds 420`, the $25 cap, the 31 Dec end date, the "cut short" rule and the pass bar.
