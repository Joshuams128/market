/**
 * Prints a backtest of every market to the build log. It runs only on Vercel preview builds of
 * the claude/signal-hub branch (see scripts/postbuild.mjs), using the data keys set in Vercel.
 * It prints results only: no keys, no orders, no broker calls.
 */
import { backtest, statsOf } from "../lib/backtest";
import { getBars } from "../lib/data";
import { INSTRUMENTS } from "../lib/instruments";
import type { Trade } from "../lib/types";

const DAYS = 250;
const f = (n: number, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : "inf");

async function main() {
  const all: Trade[] = [];
  console.log(`[report] Backtest, ${DAYS} trading days requested, split exits (half TP1, half TP2), 2 bps slippage per fill`);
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
      for (const [id, s] of Object.entries(res.byStrategy))
        console.log(`[report]   ${inst.symbol} ${id} trades=${s.trades} win=${f(s.winRate * 100, 0)}% avg=${f(s.expectancyR)}R`);
    } catch (e) {
      console.log(`[report] ${inst.symbol} failed: ${(e as Error).message.slice(0, 160)}`);
    }
  }
  all.sort((a, b) => a.entryTime - b.entryTime);
  const c = statsOf(all);
  console.log(
    `[report] ALL REAL-DATA MARKETS trades=${c.trades} win=${f(c.winRate * 100, 0)}% avg=${f(c.expectancyR)}R avgWin=${f(c.avgWinR)}R avgLoss=${f(c.avgLossR)}R total=${f(c.totalR, 1)}R maxDD=${f(c.maxDrawdownR, 1)}R streak=${c.longestLosingStreak} pf=${f(c.profitFactor)}`,
  );
  for (const id of ["orb", "vwap-pullback"]) {
    const s = statsOf(all.filter((t) => t.strategy === id));
    console.log(`[report] ALL ${id} trades=${s.trades} win=${f(s.winRate * 100, 0)}% avg=${f(s.expectancyR)}R total=${f(s.totalR, 1)}R`);
  }
}

main().catch((e) => console.log(`[report] failed: ${(e as Error).message}`));
