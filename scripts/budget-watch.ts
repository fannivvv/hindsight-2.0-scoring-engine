// Test 4 budget cap (PREREGISTRATION-4.md): stops Hindsight's loop gracefully before Claude API spend could pass $25.
// Reads the token usage the loop records locally for every forecast; changes nothing in Hindsight.
// Usage (alongside the loop): npx tsx scripts/budget-watch.ts
import { existsSync, readFileSync, appendFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { check } from "../src/check.js";

const TOPIC = "0.0.11856789";
const STORE = `/Users/fanni/Hindsight/data/records/${TOPIC}.jsonl`;
const LOG = "results/test-4-budget.log";
const CAP = 25;
const PRICE: Record<string, { in: number; out: number }> = { // $ per token (per 1M: Opus 5.5 $4/$20, Sonnet 5.5 $2/$10)
  "claude-opus-5-5": { in: 4e-6, out: 20e-6 },
  "claude-sonnet-5-5": { in: 2e-6, out: 10e-6 },
};
const MIN_ROUND = 0.1;

const log = (s: string) => { const l = `${new Date().toISOString()} ${s}`; console.log(l); appendFileSync(LOG, l + "\n"); };

export function spend(lines: string[]) {
  const rounds = new Map<string, number>();
  let total = 0, forecasts = 0;
  for (const line of lines) {
    const m = JSON.parse(line);
    if (m.body?.type !== "forecast" || !m.local?.usage) continue;
    const p = PRICE[m.body.model];
    check(!!p, `known price for ${m.body.model}`);
    const c = m.local.usage.input_tokens * p.in + m.local.usage.output_tokens * p.out;
    check(c >= 0 && Number.isFinite(c), "cost finite");
    total += c; forecasts++;
    rounds.set(m.body.snapshot.takenAt, (rounds.get(m.body.snapshot.takenAt) ?? 0) + c); // one snapshot per round
  }
  return { total, forecasts, rounds: rounds.size, maxRound: Math.max(MIN_ROUND, ...rounds.values()) };
}

const loopPid = () => { try { return execSync(`pgrep -f "src/loop.ts --topic ${TOPIC}"`).toString().trim().split("\n").filter(Boolean); } catch { return []; } };

if (process.argv[1]?.endsWith("budget-watch.ts")) {
  // Self-test on a hand example: 1 Opus forecast of 5000 in / 400 out = 0.02 + 0.008 = $0.028.
  const t = spend([JSON.stringify({ body: { type: "forecast", model: "claude-opus-5-5", snapshot: { takenAt: "a" } }, local: { usage: { input_tokens: 5000, output_tokens: 400 } } })]);
  check(Math.abs(t.total - 0.028) < 1e-12 && t.maxRound === MIN_ROUND, "spend self-test");
  log(`budget watch start: cap $${CAP}, topic ${TOPIC}`);
  let seenLoop = false, lastRounds = -1;
  for (;;) {
    const pids = loopPid();
    if (pids.length) seenLoop = true;
    const s = existsSync(STORE) ? spend(readFileSync(STORE, "utf8").split("\n").filter(Boolean)) : { total: 0, forecasts: 0, rounds: 0, maxRound: MIN_ROUND };
    if (s.rounds !== lastRounds) { log(`spent $${s.total.toFixed(4)} over ${s.rounds} rounds (${s.forecasts} forecasts), largest round $${s.maxRound.toFixed(4)}`); lastRounds = s.rounds; }
    if (s.total + 2 * s.maxRound > CAP) {
      if (pids.length) { for (const p of pids) execSync(`kill -INT ${p}`); log(`CAP: $${s.total.toFixed(4)} + 2 x $${s.maxRound.toFixed(4)} > $${CAP}; sent graceful stop to ${pids.join(",")}. Run ends: CUT SHORT (budget).`); }
      break;
    }
    if (seenLoop && !pids.length) { log("loop no longer running; watch ends"); break; }
    await new Promise((r) => setTimeout(r, 60_000));
  }
}
