// Test 2, exactly as PREREGISTRATION-2.md specifies. Writes results/test-2.md.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { check, checksPassed } from "../src/check.js";
import { pinball3 } from "../src/scoring.js";
import { control, type Obs } from "../src/engine.js";
import { SETTINGS2, benchmarks, bootstrap2, fallLimit, riseLimit, run2 } from "../src/engine2.js";
import type { Dataset } from "../src/data.js";

const raw = readFileSync("data/hindsight-windows.json", "utf8");
check(createHash("sha256").update(raw).digest("hex") === "9a2f1d3de94cf1f67cfc135077b54f410630087705fe1a0daf9faaaa5077bab0", "dataset is the preregistered file");
const ds = JSON.parse(raw) as Dataset;
const Z = SETTINGS2.z;

// ---- Self-tests ----
{
  const f = bootstrap2(Array(96).fill(1), Array(96).fill(2), Array(96).fill(4));
  check([f.SB, f.LB, f.UB].every((x) => Math.abs(x - 0.5) < 1e-12) && [f.SC, f.LC, f.UC].every((x) => Math.abs(x - 0.75) < 1e-12), "constant series: bounds equal skill");
  check(riseLimit(0.2) === 500 && Math.abs(riseLimit(0.1) - 10 * Math.sqrt(50)) < 1e-9, "rise mapping");
  check(fallLimit(-0.2) === 1 && Math.abs(fallLimit(-0.1) - 10 / Math.sqrt(10)) < 1e-9, "fall mapping");
}

// ---- Agents ----
type W = Dataset["windows"][string];
class Lcg { private s = 42n; next() { this.s = (this.s * 1103515245n + 12345n) % 2147483648n; return Number(this.s) / 2147483648; } }
const base = (w: W) => w.map((x) => ({ y: x.actualPct, v24: x.volPct24h, h: x.beatHold, p10: 0, p50: 0, p90: 0, p: 0.5 }));
const fixed = (w: W, half: (i: number) => number, p = 0.4): Obs[] => w.map((x, i) => ({ y: x.actualPct, v24: x.volPct24h, h: x.beatHold, p10: -half(i), p50: 0, p90: half(i), p }));
const switcher = (w: W, scale: number) => {
  const bm = benchmarks(base(w));
  const lB = w.map((x, i) => pinball3(-bm[i]!.hB, 0, bm[i]!.hB, x.actualPct));
  const lC = w.map((x, i) => pinball3(-bm[i]!.hC, 0, bm[i]!.hC, x.actualPct));
  return fixed(w, (i) => {
    const from = Math.max(0, i - 48);
    const sB = lB.slice(from, i).reduce((s, x) => s + x, 0), sC = lC.slice(from, i).reduce((s, x) => s + x, 0);
    const useC = i > 0 && sC < sB; // tie or no history -> baseline
    return scale * (useC ? bm[i]!.hC : bm[i]!.hB);
  });
};
const skilled = (k: number, q: number) => (w: W): Obs[] => {
  const rng = new Lcg(), c = control(base(w));
  return w.map((x, i) => {
    const u1 = rng.next(), u2 = rng.next();
    const g = Math.sqrt(-2 * Math.log(u1 + 1e-12)) * Math.cos(2 * Math.PI * u2);
    const right = rng.next() < q;
    const sd = k * c[i]!.c, m = x.actualPct + sd * g;
    return { y: x.actualPct, v24: x.volPct24h, h: x.beatHold, p10: m - Z * sd, p50: m, p90: m + Z * sd, p: right === x.beatHold ? 0.8 : 0.2 };
  });
};
type Agent = { name: string; kind: "real" | "no-skill" | "skilled"; level?: string; isNew?: boolean; make: (w: W) => Obs[] };
const cOf = (w: W) => control(base(w));
const agents: Agent[] = [
  { name: "Real agent (logged forecasts)", kind: "real", make: (w) => w.map((x) => ({ y: x.actualPct, v24: x.volPct24h, h: x.beatHold, p10: x.p10, p50: x.p50, p90: x.p90, p: x.pBeatHold })) },
  { name: "Canary: copy of baseline", kind: "no-skill", make: (w) => fixed(w, (i) => Z * w[i]!.volPct24h) },
  { name: "Baseline 0.8x", kind: "no-skill", make: (w) => fixed(w, (i) => 0.8 * Z * w[i]!.volPct24h) },
  { name: "Baseline 0.7x", kind: "no-skill", make: (w) => fixed(w, (i) => 0.7 * Z * w[i]!.volPct24h) },
  { name: "Copy of control", kind: "no-skill", make: (w) => { const c = cOf(w); return fixed(w, (i) => Z * c[i]!.c); } },
  { name: "Control 0.9x", kind: "no-skill", make: (w) => { const c = cOf(w); return fixed(w, (i) => 0.9 * Z * c[i]!.c); } },
  { name: "NEW Switcher", kind: "no-skill", isNew: true, make: (w) => switcher(w, 1) },
  { name: "NEW Switcher 0.8x", kind: "no-skill", isNew: true, make: (w) => switcher(w, 0.8) },
  { name: "NEW Blend", kind: "no-skill", isNew: true, make: (w) => { const c = cOf(w); return fixed(w, (i) => Z * (w[i]!.volPct24h + c[i]!.c) / 2); } },
  { name: "Strong skill (k 0.5, q 0.8)", kind: "skilled", level: "strong", make: skilled(0.5, 0.8) },
  { name: "Moderate skill (k 0.8, q 0.7)", kind: "skilled", level: "moderate", make: skilled(0.8, 0.7) },
  { name: "Weak skill (k 1.0, q 0.6)", kind: "skilled", level: "weak", make: skilled(1.0, 0.6) },
];
check(agents.filter((a) => a.kind === "no-skill").length === 8, "8 no-skill bots");

// ---- Run ----
// EXPLORATORY (post hoc, not preregistered): what blocks the no-skill bots, ranges or Brier?
for (const dname of ["opus", "sonnet"]) {
  const w = ds.windows[dname]!;
  console.log(`\n${dname}: agent | evals with LB>0 & LC>0 | longest run of those | evals with Brier condition | longest run of both-L>0 AND Brier`);
  for (const ag of agents.filter((a) => a.kind !== "real")) {
    const e = run2(ag.make(w)).filter((x) => x.SB !== null);
    const bothL = e.map((x) => x.LB! > 0 && x.LC! > 0), br = e.map((x) => !!x.brierOk);
    const run = (v: boolean[]) => { let m = 0, c = 0; for (const b of v) { c = b ? c + 1 : 0; m = Math.max(m, c); } return m; };
    console.log(`  ${ag.name.padEnd(30)} ${String(bothL.filter(Boolean).length).padStart(4)} | ${String(run(bothL)).padStart(4)} | ${String(br.filter(Boolean).length).padStart(4)} | ${String(run(bothL.map((b, i) => b && br[i]!))).padStart(4)}`);
  }
}
