// Test 6, exactly as PREREGISTRATION-6.md specifies: seed robustness of test 3. Agent definitions are copied verbatim
// from run-test-3.ts; only the synthetic agents' LCG seed and the bootstrap seed vary. Writes results/test-6.md.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { check, checksPassed } from "../src/check.js";
import { pinball3 } from "../src/scoring.js";
import { control, type Obs } from "../src/engine.js";
import { SETTINGS3, recalScale, run3 as run3Frozen } from "../src/engine3.js";
import { run3 as run3Seeded } from "../src/engine3-seeded.js";
import type { Dataset } from "../src/data.js";

const raw = readFileSync("data/hindsight-windows.json", "utf8");
check(createHash("sha256").update(raw).digest("hex") === "9a2f1d3de94cf1f67cfc135077b54f410630087705fe1a0daf9faaaa5077bab0", "dataset is test 3's file");
const ds = JSON.parse(raw) as Dataset;
const Z = SETTINGS3.z;

// ---- Agents ----
type W = Dataset["windows"][string];
let LCG_SEED = 42n; // test 6 varies this (42 in test 3)
class Lcg { private s = LCG_SEED; next() { this.s = (this.s * 1103515245n + 12345n) % 2147483648n; return Number(this.s) / 2147483648; } }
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
  { name: "Real agent (logged forecasts)", kind: "real", make: (w) => w.map((x) => ({ y: x.actualPct, v24: x.volPct24h, h: x.beatHold, p10: x.p10, p50: x.p50, p90: x.p90, p: x.pBeatHold })) },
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


// ---- 1. The seeded copy must reproduce the frozen engine exactly (seed 20261215, LCG 42) ----
const DATASETS = ["opus", "sonnet"] as const;
let equal = 0;
for (const d of DATASETS) for (const ag of agents) {
  const obs = ag.make(ds.windows[d]!);
  check(JSON.stringify(run3Frozen(obs)) === JSON.stringify(run3Seeded(obs, SETTINGS3.seed)), `seeded copy reproduces engine3 exactly: ${d} / ${ag.name}`);
  equal++;
}
console.log(`equivalence: ${equal} agent-datasets identical`);

// ---- 2. 20 runs ----
type Cond = { key: string; ok: boolean };
type Lims = { peak: number; final: number; median: number };
const runs: { k: number; conds: Cond[]; peaks: Record<string, Lims> }[] = [];
const medOf = (v: number[]) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2; };
for (let k = 1; k <= 20; k++) {
  LCG_SEED = BigInt(42 + 1000 * k);
  const seed = 20261215 + k;
  const conds: Cond[] = [], peaks: Record<string, Lims> = {};
  for (const d of DATASETS) for (const ag of agents) {
    const obs = ag.make(ds.windows[d]!);
    check(obs.every((o) => o.p10 <= o.p50 && o.p50 <= o.p90 && o.p >= 0 && o.p <= 1), "well-formed forecasts");
    const lim = run3Seeded(obs, seed).map((e) => e.limit);
    check(lim.length === obs.length, "one limit per window");
    const peak = Math.max(10, ...lim);
    peaks[`${d} / ${ag.name}`] = { peak, final: lim.at(-1)!, median: medOf(lim) };
    if (ag.kind === "no-skill") conds.push({ key: `${d} / ${ag.name}: peak ≤ 12`, ok: peak <= 12 });
    if (ag.level === "strong") conds.push({ key: `${d} / ${ag.name}: peak ≥ 100`, ok: peak >= 100 });
    if (ag.level === "moderate") conds.push({ key: `${d} / ${ag.name}: peak > 12`, ok: peak > 12 });
  }
  check(conds.length === 28, "28 conditions per run");
  runs.push({ k, conds, peaks });
  console.log(`run ${k}: ${conds.filter((c) => c.ok).length}/28`);
}

// ---- Report ----
const out: string[] = []; const P = (s = "") => out.push(s);
const allPass = runs.filter((r) => r.conds.every((c) => c.ok)).length;
const robust = runs[0]!.conds.every((_, j) => runs.filter((r) => r.conds[j]!.ok).length >= 19);
P("# Test 6 results: seed robustness of test 3"); P();
P("Generated by `scripts/run-test-6.ts` exactly as [PREREGISTRATION-6.md](../PREREGISTRATION-6.md) specifies. Not edited."); P();
P(`Equivalence check: the seeded engine copy reproduced the frozen test 3 engine exactly for all ${equal} agent-datasets (seed 20261215, LCG 42).`); P();
P(`Runs passing all 28 conditions: **${allPass} of 20**.`); P();
P(`## Verdict: ${robust ? "ROBUST" : "FRAGILE"} (criterion: every condition holds in at least 19 of 20 runs)`); P();
P("## Conditions"); P();
P("| Condition | Runs it holds in |"); P("|---|---|");
runs[0]!.conds.forEach((c, j) => P(`| ${c.key} | ${runs.filter((r) => r.conds[j]!.ok).length}/20 |`));
P(); P("## Limits over the 20 runs"); P();
P("Per run: **peak** = highest limit reached; **final** = limit after the last window; **median** = median of the limit over all windows (how much autonomy the agent had in a typical window). Each cell is min / median / max over the 20 runs."); P();
P("| Dataset / agent | Peak | Final | Median limit |"); P("|---|---|---|---|");
const mmm = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return `${s[0]!.toFixed(2)} / ${medOf(s).toFixed(2)} / ${s[19]!.toFixed(2)}`; };
for (const key of Object.keys(runs[0]!.peaks)) {
  const pick = (f: (l: Lims) => number) => mmm(runs.map((r) => f(r.peaks[key]!)));
  P(`| ${key} | ${pick((l) => l.peak)} | ${pick((l) => l.final)} | ${pick((l) => l.median)} |`);
}
P(); P("| Run k | Bootstrap seed | LCG seed | Conditions held |"); P("|---|---|---|---|");
for (const r of runs) P(`| ${r.k} | ${20261215 + r.k} | ${42 + 1000 * r.k} | ${r.conds.filter((c) => c.ok).length}/28 |`);
P(); P(`Checks passed while running: ${checksPassed()}.`);
writeFileSync("results/test-6.md", out.join("\n") + "\n");
console.log(out.join("\n"));
