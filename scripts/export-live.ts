// Test 4: export the live windows from the test 4 topic (PREREGISTRATION-4.md), with the same reader and checks
// as export-hindsight.ts. Run once, after the run ends; the output is committed and never edited.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { check, checksPassed } from "../src/check.js";
import { brier, pinball3 } from "../src/scoring.js";
import type { Dataset, Window } from "../src/data.js";

const MIRROR = "https://testnet.mirrornode.hedera.com/api/v1";
const TOPIC = "0.0.11856789"; // the test 4 topic (empty when PREREGISTRATION-4.md was committed)
const PER_AGENT = 384; // the first 384 graded windows per agent
const PROMPT_VERSION = "b080bc32f373"; // the hackathon prompt, unchanged for test 4

interface M { consensus_timestamp: string; sequence_number: number; message: string; chunk_info: { initial_transaction_id: { account_id: string; transaction_valid_start: string }; number: number; total: number } | null }
async function readTopic() {
  const all: M[] = [];
  let next: string | null = `/topics/${TOPIC}/messages?limit=100&order=asc`;
  while (next) {
    const r = await fetch(MIRROR + next.replace(/^\/api\/v1/, ""));
    check(r.ok, `mirror node HTTP ${r.status}`);
    const d = (await r.json()) as { messages: M[]; links: { next: string | null } };
    all.push(...d.messages);
    next = d.links.next;
  }
  const groups = new Map<string, M[]>();
  for (const m of all) {
    const id = m.chunk_info ? `${m.chunk_info.initial_transaction_id.account_id}@${m.chunk_info.initial_transaction_id.transaction_valid_start}` : `seq-${m.sequence_number}`;
    groups.set(id, [...(groups.get(id) ?? []), m]);
  }
  const out: { id: string; ts: string; body: any }[] = [];
  for (const [id, chunks] of groups) {
    chunks.sort((a, b) => (a.chunk_info?.number ?? 1) - (b.chunk_info?.number ?? 1));
    if (chunks.length !== (chunks[0]!.chunk_info?.total ?? 1)) continue;
    const bytes = chunks.flatMap((c) => Array.from(atob(c.message), (ch) => ch.charCodeAt(0)));
    try { out.push({ id, ts: chunks.at(-1)!.consensus_timestamp, body: JSON.parse(new TextDecoder().decode(new Uint8Array(bytes))) }); } catch { /* not JSON */ }
  }
  return out;
}

const read = await readTopic();
console.log(`messages read: ${read.length}`);
// ERRATA-4.md: Hindsight's loop can log the same score twice when an HCS submit times out on its side after
// reaching consensus, then is retried. Keep the earliest of several score messages for the same forecast, but only
// if they are identical; any difference stops the export.
const scoreGroups = new Map<string, typeof read>();
for (const m of read) if (m.body.type === "score") scoreGroups.set(m.body.forecastMessageId, [...(scoreGroups.get(m.body.forecastMessageId) ?? []), m]);
const dropped = new Set<string>();
for (const [fid, g] of scoreGroups) if (g.length > 1) {
  g.sort((a, b) => Number(a.ts) - Number(b.ts));
  for (const m of g.slice(1)) {
    check(JSON.stringify(m.body) === JSON.stringify(g[0]!.body), `duplicate scores for ${fid} are identical`);
    dropped.add(m.id);
    console.log(`identical duplicate score dropped: ${m.id} (kept ${g[0]!.id}, forecast ${fid})`);
  }
}
const msgs = read.filter((m) => !dropped.has(m.id));
check(msgs.length === read.length - dropped.size, "only duplicates dropped");
const firstTs = msgs.map((m) => m.ts).sort((a, b) => Number(a) - Number(b))[0];
console.log(`first message on the topic: ${firstTs} (${new Date(Number(firstTs) * 1000).toISOString()})`);
const NOT_BEFORE = Date.UTC(2026, 11, 14) / 1000; // 14 Dec 2026 00:00 UTC (AMENDMENT-4.md)
const forecasts = new Map(msgs.filter((m) => m.body.type === "forecast").map((m) => [m.id, m]));
const ds: Dataset = { source: `Hedera testnet HCS topic ${TOPIC} (test 4 live run), prompt version ${PROMPT_VERSION}, first message ${firstTs}; identical duplicate score messages dropped: ${dropped.size} (ERRATA-4.md)`, exportedAt: new Date().toISOString(), promptVersion: PROMPT_VERSION, windows: {} };
for (const agent of ["opus", "sonnet"]) {
  const rows: Window[] = [];
  for (const s of msgs.filter((m) => m.body.type === "score" && m.body.agent === agent)) {
    const f = forecasts.get(s.body.forecastMessageId);
    check(!!f, "score has its forecast");
    if (f.body.template !== "standard" || f.body.promptVersion !== PROMPT_VERSION) continue;
    const sc = s.body.score, fc = f.body.forecast;
    const w: Window = {
      agent, forecastMessageId: f.id, scoreMessageId: s.id, forecastConsensusTs: f.ts,
      windowEndTs: sc.windowEndTargetTs, actualPct: sc.actualPct, volPct24h: f.body.snapshot.volPct, beatHold: sc.beatHold,
      p10: fc.p10_pct, p50: fc.p50_pct, p90: fc.p90_pct, pBeatHold: fc.p_beat_hold,
      pinballMean: sc.pinball.mean, brier: sc.brier, insideP10P90: sc.insideP10P90,
    };
    // AMENDMENT-4.md: every live window must start after 13 Dec 2026, so none overlaps test 5's data (which ends 13 Dec 12:00 UTC).
    check(sc.windowStartTs >= NOT_BEFORE && sc.windowStartTs + 900 === sc.windowEndTargetTs, `window starts on/after 14 Dec 00:00 UTC (${s.id})`);
    // Recompute every logged score from the logged forecast and outcome.
    check(Math.abs(pinball3(w.p10, w.p50, w.p90, w.actualPct) - w.pinballMean) < 1e-9, `pinball reproduces (${s.id})`);
    check(Math.abs(brier(w.pBeatHold, w.beatHold) - w.brier) < 1e-12, `brier reproduces (${s.id})`);
    check(w.insideP10P90 === (w.actualPct >= w.p10 && w.actualPct <= w.p90), `inside reproduces (${s.id})`);
    check(w.volPct24h > 0 && Number.isFinite(w.actualPct), "sane numbers");
    rows.push(w);
  }
  rows.sort((a, b) => a.windowEndTs - b.windowEndTs);
  if (rows.length > PER_AGENT) rows.splice(PER_AGENT);
  if (rows.length < PER_AGENT) console.log(`${agent}: only ${rows.length} graded windows: the run was CUT SHORT`);
  for (let i = 1; i < rows.length; i++) check(rows[i]!.windowEndTs > rows[i - 1]!.windowEndTs, `${agent}: windows strictly ordered, no duplicates`);
  check(new Set(rows.map((r) => r.scoreMessageId)).size === rows.length, "one row per score");
  ds.windows[agent] = rows;
  console.log(`${agent}: ${rows.length} windows, ${new Date(rows[0]!.windowEndTs * 1000).toISOString()} .. ${new Date(rows.at(-1)!.windowEndTs * 1000).toISOString()}`);
}
const json = JSON.stringify(ds, null, 1) + "\n";
writeFileSync("data/live-test-4.json", json);
console.log(`sha256 ${createHash("sha256").update(json).digest("hex")}`);
console.log(`checks passed: ${checksPassed()}`);
