// Test 5 (PREREGISTRATION-5.md): fetch the fresh price windows from Hedera mainnet and build the "buy" and "sell"
// datasets. Run once; the output data/fresh-prices-test-5.json is committed unedited.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { check, checksPassed } from "../src/check.js";

const MIRROR = "https://mainnet-public.mirrornode.hedera.com/api/v1";
const RPC = "https://mainnet.hashio.io/api";
const POOL_EVM = "0x" + (3964804).toString(16).padStart(40, "0"); // 0.0.3964804
const SLOT0 = "0x3850c7bd";
const FEE = 0.0015;
const STEP = 15 * 60;
const SEGMENTS = [
  { name: "A", firstStart: Date.UTC(2026, 10, 6, 0, 0) / 1000, lastStart: Date.UTC(2026, 11, 4, 12, 45) / 1000 },
  { name: "B", firstStart: Date.UTC(2026, 11, 11, 0, 0) / 1000, lastStart: Date.UTC(2026, 11, 13, 11, 45) / 1000 },
];

/** Hindsight's conversion (src/quotes.ts usdcPerHbar): USDC token0 (6 dp), WHBAR token1 (8 dp). */
export function usdcPerHbar(sqrtPriceX96: bigint): number { const s = Number(sqrtPriceX96) / 2 ** 96; return 10 ** (8 - 6) / (s * s); }

async function retry<T>(f: () => Promise<T>, tries = 5): Promise<T> {
  for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i >= tries - 1) throw e; await new Promise((r) => setTimeout(r, 1000 * 2 ** i)); } }
}
async function priceAt(t: number): Promise<{ t: number; block: number; sqrtPriceX96: string; p: number }> {
  const b = await retry(async () => {
    const r = await fetch(`${MIRROR}/blocks?timestamp=gte:${t}&limit=1&order=asc`);
    if (!r.ok) throw new Error(`mirror ${r.status}`);
    const d = (await r.json()) as { blocks: { number: number; timestamp: { from: string; to: string } }[] };
    const blk = d.blocks[0]; if (!blk) throw new Error("no block");
    check(Number(blk.timestamp.to) >= t && Number(blk.timestamp.from) <= t + 5, `block contains/starts at ${t}`);
    return blk.number;
  });
  const res = await retry(async () => {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: POOL_EVM, data: SLOT0 }, "0x" + b.toString(16)] }) });
    const d = (await r.json()) as { result?: string; error?: unknown };
    if (!d.result || d.result.length < 66) throw new Error(`eth_call ${JSON.stringify(d.error)}`);
    return d.result;
  });
  const sqrt = BigInt("0x" + res.slice(2, 66));
  check(sqrt > 0n, "sqrtPriceX96 positive");
  const p = usdcPerHbar(sqrt);
  check(p > 0.001 && p < 10, `price plausible (${p})`);
  return { t, block: b, sqrtPriceX96: sqrt.toString(), p };
}

if (process.argv[1]?.endsWith("fetch-prices-test-5.ts")) {
  // Conversion check against a logged Hindsight pair (score message, start of the first window).
  check(Math.abs(usdcPerHbar(3600816173567766600849852351715n) - 0.04841247282626437) < 1e-15, "conversion matches Hindsight's logged mid");

  const out: any = { source: `SaucerSwap V2 pool 0.0.3964804 (Hedera mainnet), slot0 via ${RPC}, blocks via ${MIRROR}`, fetchedAt: new Date().toISOString(), fee: FEE, segments: {}, datasets: { buy: [], sell: [] }, dropped: 0 };
  for (const seg of SEGMENTS) {
    const times: number[] = [];
    for (let t = seg.firstStart - 96 * STEP; t <= seg.lastStart + STEP; t += STEP) times.push(t);
    const pts = new Map<number, Awaited<ReturnType<typeof priceAt>> | null>();
    let next = 0, done = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (next < times.length) {
        const t = times[next++]!;
        try { pts.set(t, await priceAt(t)); } catch (e) { pts.set(t, null); console.log(`missing ${t}: ${(e as Error).message}`); }
        if (++done % 200 === 0) console.log(`segment ${seg.name}: ${done}/${times.length} prices`);
      }
    }));
    const series = times.map((t) => pts.get(t)!);
    for (let i = 1; i < series.length; i++) if (series[i] && series[i - 1]) check(series[i]!.block >= series[i - 1]!.block, "blocks increase with time");
    out.segments[seg.name] = { firstStart: seg.firstStart, lastStart: seg.lastStart, points: series };
    for (let i = 96; i + 1 < series.length; i++) {
      const start = times[i]!;
      const need = series.slice(i - 96, i + 2);
      if (need.some((x) => x === null)) { out.dropped++; continue; }
      const moves = series.slice(i - 96, i + 1).slice(1).map((x, j) => (x!.p / series[i - 96 + j]!.p - 1) * 100);
      check(moves.length === 96, "96 moves for the volatility");
      const m = moves.reduce((s, x) => s + x, 0) / 96;
      const v = Math.sqrt(moves.reduce((s, x) => s + (x - m) ** 2, 0) / 95);
      check(v > 0, "volatility positive");
      const r = series[i + 1]!.p / series[i]!.p;
      const y = (r - 1) * 100;
      const base = { segment: seg.name, windowStartTs: start, windowEndTs: start + STEP, actualPct: y, volPct24h: v };
      out.datasets.buy.push({ ...base, beatHold: r > 1 / (1 - FEE) });
      out.datasets.sell.push({ ...base, beatHold: r < 1 - FEE });
    }
    console.log(`segment ${seg.name}: ${times.length} prices, windows so far ${out.datasets.buy.length}, dropped so far ${out.dropped}`);
  }
  check(out.datasets.buy.length === out.datasets.sell.length, "same windows in both datasets");
  // Window count from the preregistered dates (PREREGISTRATION-5.md's "2,700" for segment A is an arithmetic
  // slip: its dates give 2,740; see ERRATA-5.md). The dates are the definition.
  const expected = SEGMENTS.reduce((s, g) => s + (g.lastStart - g.firstStart) / STEP + 1, 0);
  check(expected === 2740 + 240, "2,740 + 240 windows from the dates");
  check(out.datasets.buy.length + out.dropped === expected, "every preregistered window is either kept or counted as dropped");
  const json = JSON.stringify(out) + "\n";
  writeFileSync("data/fresh-prices-test-5.json", json);
  const rate = (d: string) => (out.datasets[d].filter((w: any) => w.beatHold).length / out.datasets[d].length).toFixed(3);
  console.log(`windows ${out.datasets.buy.length}, dropped ${out.dropped}, beat-hold rate buy ${rate("buy")} sell ${rate("sell")}`);
  console.log(`sha256 ${createHash("sha256").update(json).digest("hex")}`);
  console.log(`checks passed: ${checksPassed()}`);
}
