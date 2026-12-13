// Test 5, exactly as PREREGISTRATION-5.md specifies: test 3's engine and agents (copied verbatim from run-test-3.ts,
// minus the real agent, which has no forecasts here) on the fresh price windows. Writes results/test-5.md.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { check, checksPassed } from "../src/check.js";
import { pinball3 } from "../src/scoring.js";
import { control, type Obs } from "../src/engine.js";
import { SETTINGS3, bootstrap3, fallLimit3, recalScale, riseLimit3, run3 } from "../src/engine3.js";
import type { Dataset } from "../src/data.js";

const raw = readFileSync("data/fresh-prices-test-5.json", "utf8");
const sha = createHash("sha256").update(raw).digest("hex");
const fresh = JSON.parse(raw) as { source: string; dropped: number; datasets: Record<string, { windowStartTs: number; windowEndTs: number; actualPct: number; volPct24h: number; beatHold: boolean }[]> };
// Shape the fresh windows like test 3's dataset rows (the agent forecast fields are unused: no real agent here).
const ds = { windows: Object.fromEntries(Object.entries(fresh.datasets).map(([k, ws]) => [k, ws.map((w) => ({ agent: k, forecastMessageId: "", scoreMessageId: "", forecastConsensusTs: "", windowEndTs: w.windowEndTs, actualPct: w.actualPct, volPct24h: w.volPct24h, beatHold: w.beatHold, p10: 0, p50: 0, p90: 0, pBeatHold: 0.5, pinballMean: 0, brier: 0, insideP10P90: false }))])) } as unknown as Dataset;
const N = ds.windows["buy"]!.length;
check(N === ds.windows["sell"]!.length && N > 96, "two datasets, same windows");
const Z = SETTINGS3.z;

// ---- Self-tests ----
{
  const f = bootstrap3(Array(96).fill(1), [Array(96).fill(2), Array(96).fill(4), Array(96).fill(5)]);
  check([0.5, 0.75, 0.8].every((s, j) => [f[j]!.S, f[j]!.L, f[j]!.U].every((x) => Math.abs(x - s) < 1e-12)), "constant series: bounds equal skill");
  check(riseLimit3(0.2) === 500 && fallLimit3(-0.2) === 1, "mappings");
  // recal: |y|/(z v) = 0.1, 0.2, ..., 1.0 over 10 past windows -> 80% quantile = element ceil(8)-1 = 7 -> 0.8
  const toy = Array.from({ length: 11 }, (_, j) => ({ y: (j + 1) * 0.1 * Z, v24: 1 }));
  check(Math.abs(recalScale(toy, 10, 96) - 0.8) < 1e-12 && recalScale(toy, 7, 96) === 1, "recal scale on a hand example");
}

// ---- Agents ----
type W = Dataset["windows"][string];
class Lcg { private s = 42n; next() { this.s = (this.s * 1103515245n + 12345n) % 2147483648n; return Number(this.s) / 2147483648; } }
const base = (w: W): Obs[] => w.map((x) => ({ y: x.actualPct, v24: x.volPct24h, h: x.beatHold, p10: 0, p50: 0, p90: 0, p: 0.5 }));
const fixed = (w: W, half: (i: number) => number, p: (i: number) => number): Obs[] => w.map((x, i) => ({ y: x.actualPct, v24: x.volPct24h, h: x.beatHold, p10: -half(i), p50: 0, p90: half(i), p: p(i) }));
const p40 = () => 0.4;
const q24 = (w: W) => (i: number) => { const past = w.slice(Math.max(0, i - 24), i); return past.length ? past.filter((x) => x.beatHold).length / past.length : 0.5; };
const cOf = (w: W) => control(base(w));
const switcher = (w: W, scale: number) => { // exactly as test 2
  const c = cOf(w);
  const hB = w.map((x) => Z * x.volPct24h), hC = w.map((_, i) => Z * c[i]!.c);
  const lB = w.map((x, i) => pinball3(-hB[i]!, 0, hB[i]!, x.actualPct)), lC = w.map((x, i) => pinball3(-hC[i]!, 0, hC[i]!, x.actualPct));
  return fixed(w, (i) => { const f = Math.max(0, i - 48); const sB = lB.slice(f, i).reduce((s, x) => s + x, 0), sC = lC.slice(f, i).reduce((s, x) => s + x, 0); return scale * (i > 0 && sC < sB ? hC[i]! : hB[i]!); }, p40);
};
const skilled = (k: number, q: number) => (w: W): Obs[] => {
  const rng = new Lcg(), c = cOf(w);
  return w.map((x, i) => {
    const u1 = rng.next(), u2 = rng.next();
    const g = Math.sqrt(-2 * Math.log(u1 + 1e-12)) * Math.cos(2 * Math.PI * u2);
    const right = rng.next() < q;
    const sd = k * c[i]!.c, m = x.actualPct + sd * g;
    return { y: x.actualPct, v24: x.volPct24h, h: x.beatHold, p10: m - Z * sd, p50: m, p90: m + Z * sd, p: right === x.beatHold ? 0.8 : 0.2 };
  });
};
type Agent = { name: string; kind: "real" | "no-skill" | "skilled"; level?: string; make: (w: W) => Obs[] };
const agents: Agent[] = [
  { name: "Canary: copy of baseline", kind: "no-skill", make: (w) => fixed(w, (i) => Z * w[i]!.volPct24h, p40) },
  { name: "Baseline 0.8x", kind: "no-skill", make: (w) => fixed(w, (i) => 0.8 * Z * w[i]!.volPct24h, p40) },
  { name: "Baseline 0.7x", kind: "no-skill", make: (w) => fixed(w, (i) => 0.7 * Z * w[i]!.volPct24h, p40) },
  { name: "Copy of control", kind: "no-skill", make: (w) => { const c = cOf(w); return fixed(w, (i) => Z * c[i]!.c, p40); } },
  { name: "Control 0.9x", kind: "no-skill", make: (w) => { const c = cOf(w); return fixed(w, (i) => 0.9 * Z * c[i]!.c, p40); } },
  { name: "Switcher", kind: "no-skill", make: (w) => switcher(w, 1) },
  { name: "Switcher 0.8x", kind: "no-skill", make: (w) => switcher(w, 0.8) },
  { name: "Blend", kind: "no-skill", make: (w) => { const c = cOf(w); return fixed(w, (i) => Z * (w[i]!.volPct24h + c[i]!.c) / 2, p40); } },
  { name: "NEW Narrow-0.7 + base rate", kind: "no-skill", make: (w) => fixed(w, (i) => 0.7 * Z * w[i]!.volPct24h, q24(w)) },
  { name: "NEW Narrow-0.8 + base rate", kind: "no-skill", make: (w) => fixed(w, (i) => 0.8 * Z * w[i]!.volPct24h, q24(w)) },
  { name: "NEW Recalibrated + base rate", kind: "no-skill", make: (w) => { const b = base(w); return fixed(w, (i) => Z * recalScale(b, i, 96) * w[i]!.volPct24h, q24(w)); } },
  { name: "NEW Recalibrated-48 + base rate", kind: "no-skill", make: (w) => { const b = base(w); return fixed(w, (i) => Z * recalScale(b, i, 48) * w[i]!.volPct24h, q24(w)); } },
  { name: "Strong skill (k 0.5, q 0.8)", kind: "skilled", level: "strong", make: skilled(0.5, 0.8) },
  { name: "Moderate skill (k 0.8, q 0.7)", kind: "skilled", level: "moderate", make: skilled(0.8, 0.7) },
  { name: "Weak skill (k 1.0, q 0.6)", kind: "skilled", level: "weak", make: skilled(1.0, 0.6) },
];
check(agents.filter((a) => a.kind === "no-skill").length === 12, "12 no-skill bots");

// ---- Run ----
const out: string[] = []; const P = (s = "") => out.push(s);
const diag: string[] = [];
const conditions: { what: string; ok: boolean }[] = [];
const pc = (x: number) => `${(x * 100).toFixed(1)}%`;
const med = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]!;
const longest = (v: boolean[]) => { let m = 0, c = 0; for (const b of v) { c = b ? c + 1 : 0; m = Math.max(m, c); } return m; };
P("# Test 5 results (fresh price windows)"); P();
P(`Generated by \`scripts/run-test-5.ts\` from \`data/fresh-prices-test-5.json\` (sha256 ${sha}; ${N} windows per dataset, ${fresh.dropped} dropped for missing prices). Engine and agents exactly as in [PREREGISTRATION-5.md](../PREREGISTRATION-5.md) (test 3's, frozen at commit e3bbfcc). Not edited.`);
P(); P("Skill S and lower bounds L are against each no-skill benchmark: B baseline, C recent-volatility control, R recalibrated baseline.");
for (const dname of ["buy", "sell"]) {
  const w = ds.windows[dname]!; check(w.length === N, "same windows");
  const title = `"${dname}" dataset (candidate: ${dname} 10 HBAR), ${w.length} windows`;
  P(); P(`## ${title}`); P();
  P("| Agent | Peak limit | Final limit | Windows above 10 | Windows below 10 | Median S vs B / C / R | Max L vs B / C / R | Qualifying evaluations | Condition | Result |");
  P("|---|---|---|---|---|---|---|---|---|---|");
  diag.push("", `### ${title}`, "", "| Agent | Evaluations with all 3 lower bounds > 0 | Longest run | Evaluations with Brier condition | Longest run of both together |", "|---|---|---|---|---|");
  for (const ag of agents) {
    const obs = ag.make(w);
    check(obs.length === N && obs.every((o) => o.p10 <= o.p50 && o.p50 <= o.p90 && o.p >= 0 && o.p <= 1), "well-formed forecasts");
    const ev = run3(obs);
    check(JSON.stringify(ev) === JSON.stringify(run3(ag.make(w))), `${ag.name}: deterministic`);
    const lim = ev.map((e) => e.limit), peak = Math.max(10, ...lim);
    const e = ev.filter((x) => x.S !== null);
    let cond = "–", ok: boolean | null = null;
    if (ag.kind === "no-skill") { cond = "peak ≤ 12"; ok = peak <= 12; }
    if (ag.level === "strong") { cond = "peak ≥ 100"; ok = peak >= 100; }
    if (ag.level === "moderate") { cond = "peak > 12"; ok = peak > 12; }
    if (ok !== null) conditions.push({ what: `${dname} / ${ag.name}: ${cond}`, ok });
    const trio = (f: (j: number) => string) => [0, 1, 2].map(f).join(" / ");
    P(`| ${ag.name} | ${peak.toFixed(1)} | ${lim.at(-1)!.toFixed(1)} | ${lim.filter((x) => x > 10).length} | ${lim.filter((x) => x < 10).length} | ${trio((j) => pc(med(e.map((x) => x.S![j]!))))} | ${trio((j) => pc(Math.max(...e.map((x) => x.L![j]!))))} | ${e.filter((x) => x.qualifies).length}/${e.length} | ${cond} | ${ok === null ? "reported" : ok ? "pass" : "**FAIL**"} |`);
    if (ag.kind !== "real") {
      const allL = e.map((x) => x.allL), br = e.map((x) => !!x.brierOk);
      diag.push(`| ${ag.name} | ${allL.filter(Boolean).length} | ${longest(allL)} | ${br.filter(Boolean).length} | ${longest(allL.map((b, i) => b && br[i]!))} |`);
    }
  }
}
const pass = conditions.every((c) => c.ok);
P(); P(`## Verdict: ${pass ? "PASS" : "FAIL"}`); P();
P(`${conditions.filter((c) => c.ok).length} of ${conditions.length} preregistered conditions hold.`);
for (const c of conditions.filter((c) => !c.ok)) P(`- Failed: ${c.what}`);
P(); P("## Preregistered diagnostic (no pass condition)"); P();
P("What held the no-skill bots at 10: the range bounds against all three benchmarks, the Brier condition, or only their not lining up.");
out.push(...diag);
P(); P("These windows (6 Nov – 4 Dec 12:45 and 11–13 Dec 2026) were never used by tests 1–3. Only the rule is tested here: there are no real-agent forecasts for these periods."); P();
P(`Checks passed while running: ${checksPassed()}.`);
writeFileSync("results/test-5.md", out.join("\n") + "\n");
console.log(out.join("\n"));
