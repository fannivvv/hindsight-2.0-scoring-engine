# Erratum to test 4 (live windows)

Found on 19 Dec 2026, **after the run ended and before any test 4 result existed**. The export stopped at its own check, before writing a dataset. The test 4 script has not run. PREREGISTRATION-4.md and AMENDMENT-4.md are not edited.

## What happened

The run completed all 420 rounds (14 Dec 00:00:42 to 19 Dec 06:12 UTC). On export, the check "windows strictly ordered, no duplicates" failed for Opus.

The topic holds **two score messages for one Opus forecast** (forecast `0.0.11712167@1797357109.027869860`, window 15 Dec 2026 17:51:56 to 18:06:56 UTC):

- `0.0.11712167@1797358826.293342833`, consensus 15 Dec 18:20:33 UTC;
- `0.0.11712167@1797360406.793541227`, consensus 15 Dec 18:46:52 UTC.

The two message bodies are **identical**, field by field: the same forecast, window, outcome and score. The Mac was losing its connection at the time. Hindsight's loop sent the first score, which reached consensus, but the call timed out on the loop's side ("SCORING ERROR: timeout exceeded", 18:30:57 UTC), so the loop logged it as not sent and sent it again at 18:46 UTC. This is a retry quirk in Hindsight, not a second grading. Sonnet has no duplicates.

To diagnose it, only message ids, timestamps and a field-by-field equality check were printed. No score values were looked at.

## Change to `scripts/export-live.ts`

Before building the windows, the export groups score messages by the forecast they grade:

- if a forecast has more than one score message, and they are all identical, it keeps the earliest by consensus time and drops the rest;
- if they differ in any way, the export stops.

The number of dropped duplicates is printed and written into the dataset's `source` line, which appears in `results/test-4.md`. Nothing else in the export or in `scripts/run-test-4.ts` changes.

## Why this cannot change the verdict

The dropped message is a byte-for-byte copy of the one kept. Each graded window still enters the test exactly once, with the score it was given. Which windows count (the first 384 per agent), the engine, the agents, the stopping rules and the pass bar are unchanged.

## Not changed by this erratum

Round 138 (15 Dec 18:17 UTC) logged one failed forecast for each agent (`forecast_failed`). A failed forecast has no score, so it is not a graded window. That is how the export already treated it, so this erratum changes nothing there. It is noted here only for completeness.
