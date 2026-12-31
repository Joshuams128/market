/**
 * Prints a backtest to the build log. It runs only on Vercel preview builds of the
 * claude/signal-hub branch (see scripts/postbuild.mjs), using the data keys set in Vercel.
 * It prints results only: no keys, no orders, no broker calls.
 */
import { backtest, statsOf } from "../lib/backtest";
import { getBars } from "../lib/data";
import { bySymbol, INSTRUMENTS } from "../lib/instruments";
import type { Trade } from "../lib/types";

const DAYS = 250;
const START = 100; // small-account case
const RISKS = [1, 5];
const f = (n: number, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : "inf");

/** Fixed dollar risk per trade, no size limits: the "R times dollars" view. */
function ideal(trades: Trade[], risk: number) {
  let bal = START;
  let low = START;
  let bustAt = 0; // trade number where the account reached $0, if it did
  for (let i = 0; i < trades.length; i++) {
    bal += trades[i].r * risk;
    low = Math.min(low, bal);
    if (bal <= 0) { bustAt = i + 1; bal = 0; break; }
  }
  return { end: bal, low: Math.max(0, low), bustAt };
}

/**
 * What a $100 account could really have done. Stocks/ETFs: fractional shares, never costing more
 * than the balance (cash account, no margin). Gold spot: 0.01 lot steps of 100 oz; a trade whose
 * smallest size would risk more than the chosen amount is skipped. Stops trading at $0.
 */
function realistic(symbol: string, trades: Trade[], risk: number) {
  const inst = bySymbol(symbol)!;
  let bal = START;
  let low = START;
  let skipped = 0;
  let capped = 0;
  for (const t of trades) {
    if (bal <= 0) break;
    const R = t.risk ?? 0;
    if (!R) { skipped++; continue; }
    let pnlPerR: number;
    if (inst.kind === "gold") {
      const lots = Math.floor((risk / (R * 100)) * 100) / 100;
      if (lots < 0.01) { skipped++; continue; }
      pnlPerR = lots * 100 * R;
    } else {
      const want = risk / R;
      const max = bal / t.entry;
      if (want > max) capped++;
      pnlPerR = Math.min(want, max) * R;
    }
    bal += t.r * pnlPerR;
    low = Math.min(low, bal);
  }
  return { end: bal, low, skipped, capped };
}

async function main() {
  console.log(`[report] Backtest, ${DAYS} trading days requested, split exits (half TP1, half TP2), 2 bps slippage per fill, no commissions`);
  const all: Trade[] = [];
  for (const inst of INSTRUMENTS) {
    try {
      const { bars, source } = await getBars(inst, DAYS);
      const res = backtest(inst.symbol, bars, { session: inst.session, exits: "split", slippageBps: 2 });
      const o = res.overall;
      const from = bars[0] ? new Date(bars[0].t).toISOString().slice(0, 10) : "-";
      const to = bars.at(-1) ? new Date(bars.at(-1)!.t).toISOString().slice(0, 10) : "-";
      if (source !== "mock") all.push(...res.trades);
      console.log(
        `[report] ${inst.symbol} source=${source} ${from}..${to} trades=${o.trades} win=${f(o.winRate * 100, 0)}% avg=${f(o.expectancyR)}R avgWin=${f(o.avgWinR)}R avgLoss=${f(o.avgLossR)}R total=${f(o.totalR, 1)}R maxDD=${f(o.maxDrawdownR, 1)}R streak=${o.longestLosingStreak} pf=${f(o.profitFactor)}`,
      );
      if (["QQQ", "SPY", "GLD", "XAUUSD"].includes(inst.symbol)) {
        const tr = [...res.trades].sort((a, b) => a.entryTime - b.entryTime);
        for (const risk of RISKS) {
          const i = ideal(tr, risk);
          const r = realistic(inst.symbol, tr, risk);
          console.log(
            `[report]   $100 ${inst.symbol} risk=$${risk} ideal end=$${f(i.end)} low=$${f(i.low)}${i.bustAt ? ` hit $0 at trade ${i.bustAt} of ${tr.length}` : ""} | real-size end=$${f(r.end)} low=$${f(r.low)} skipped=${r.skipped} sizeLimitedByBalance=${r.capped}`,
          );
        }
      }
    } catch (e) {
      console.log(`[report] ${inst.symbol} failed: ${(e as Error).message.slice(0, 160)}`);
    }
  }
  all.sort((a, b) => a.entryTime - b.entryTime);
  const c = statsOf(all);
  console.log(
    `[report] ALL REAL-DATA MARKETS trades=${c.trades} win=${f(c.winRate * 100, 0)}% avg=${f(c.expectancyR)}R avgWin=${f(c.avgWinR)}R avgLoss=${f(c.avgLossR)}R total=${f(c.totalR, 1)}R maxDD=${f(c.maxDrawdownR, 1)}R streak=${c.longestLosingStreak} pf=${f(c.profitFactor)}`,
  );
}

main().catch((e) => console.log(`[report] failed: ${(e as Error).message}`));
