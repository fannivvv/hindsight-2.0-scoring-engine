# Amendment to test 6 (seed robustness)

Made 13 Dec 2026, **before any test 6 result was seen**. PREREGISTRATION-6.md is not edited.

## What happened before this amendment

The runner (commit a48e4ec) was started once and stopped by hand partway through. Its console log was deleted unread, and it had not written `results/test-6.md`. No test 6 number has been seen.

## Change: report final and median limits as well as the peak

The peak alone flatters an agent that reaches a high limit once and then drops back. Test 5 showed the strong agent doing exactly that, when it failed the Brier condition. For each agent and dataset, the report now also gives:

- **final limit:** the limit after the last window;
- **median limit:** the median of the limit over all windows of the run.

Each is shown as min / median / max over the 20 runs, next to the peak.

## Unchanged

The 28 conditions (all on the peak), the seeds, the agents, the equivalence check and the robust/fragile criterion are unchanged. Final and median limits are reported, not judged.
