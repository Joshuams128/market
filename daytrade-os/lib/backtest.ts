import { groupByDay, nyMinutes } from "./indicators";
import { SESSIONS, scanDay, type SessionCfg } from "./strategies";
import type { Bar, BacktestStats, Signal, Trade } from "./types";

export type BacktestOptions = {
  slippageBps?: number; // each side
  strategy?: string; // filter to one strategy id
  minScore?: number;
  session?: SessionCfg;
  /** "tp2": whole position to the 2R target (original). "split": half at TP1 (1R), half at TP2 (2R). */
  exits?: "tp2" | "split";
};

function simulate(sig: Signal, day: Bar[], slipBps: number, eod: number): Trade | null {
  const idx = day.findIndex((b) => b.t === sig.time);
  if (idx < 0) return null;
  const slip = (slipBps / 10_000) * sig.entry;
  const dir = sig.side === "long" ? 1 : -1;
  const entry = sig.entry + dir * slip; // worse fill
  const risk = Math.abs(sig.entry - sig.stop);
  if (risk <= 0) return null;

  for (let i = idx + 1; i < day.length; i++) {
    const b = day[i];
    const hitStop = sig.side === "long" ? b.l <= sig.stop : b.h >= sig.stop;
    const hitTarget = sig.side === "long" ? b.h >= sig.target : b.l <= sig.target;
    // If both are touched inside one bar we can't know the order: assume the stop (conservative).
    if (hitStop || hitTarget || nyMinutes(b.t) >= eod || i === day.length - 1) {
      let exit: number;
      let reason: Trade["reason"];
      if (hitStop) {
        exit = sig.stop - dir * slip;
        reason = "stop";
      } else if (hitTarget) {
        exit = sig.target - dir * slip;
        reason = "target";
      } else {
        exit = b.c - dir * slip;
        reason = "eod";
      }
      return {
        strategy: sig.strategy,
        side: sig.side,
        entryTime: sig.time,
        exitTime: b.t,
        entry,
        exit,
        r: (dir * (exit - entry)) / risk,
        risk,
        reason,
      };
    }
  }
  return null;
}

/** Half the position closes at TP1 (1R), the rest at TP2 (2R) or the stop. Stop assumed first inside a bar. */
function simulateSplit(sig: Signal, day: Bar[], slipBps: number, eod: number): Trade | null {
  const idx = day.findIndex((b) => b.t === sig.time);
  if (idx < 0) return null;
  const slip = (slipBps / 10_000) * sig.entry;
  const dir = sig.side === "long" ? 1 : -1;
  const entry = sig.entry + dir * slip;
  const risk = Math.abs(sig.entry - sig.stop);
  if (risk <= 0) return null;
  const tp1 = sig.entry + dir * risk;
  let half1: number | null = null; // R of the first half once TP1 fills
  const rOf = (px: number) => (dir * (px - entry)) / risk;
  for (let i = idx + 1; i < day.length; i++) {
    const b = day[i];
    const hitStop = sig.side === "long" ? b.l <= sig.stop : b.h >= sig.stop;
    const hitT1 = sig.side === "long" ? b.h >= tp1 : b.l <= tp1;
    const hitT2 = sig.side === "long" ? b.h >= sig.target : b.l <= sig.target;
    const end = nyMinutes(b.t) >= eod || i === day.length - 1;
    const out = (exit: number, reason: Trade["reason"], r: number): Trade => ({
      strategy: sig.strategy, side: sig.side, entryTime: sig.time, exitTime: b.t, entry, exit, r, reason, risk,
    });
    if (hitStop) {
      const stopR = rOf(sig.stop - dir * slip);
      return half1 === null ? out(sig.stop, "stop", stopR) : out(sig.stop, "tp1-stop", 0.5 * half1 + 0.5 * stopR);
    }
    if (half1 === null && hitT1) half1 = rOf(tp1 - dir * slip);
    if (half1 !== null && hitT2) return out(sig.target, "target", 0.5 * half1 + 0.5 * rOf(sig.target - dir * slip));
    if (end) {
      const mtm = rOf(b.c - dir * slip);
      return half1 === null ? out(b.c, "eod", mtm) : out(b.c, "tp1-eod", 0.5 * half1 + 0.5 * mtm);
    }
  }
  return null;
}

export function statsOf(trades: Trade[]): BacktestStats {
  const n = trades.length;
  if (!n)
    return { trades: 0, winRate: 0, avgR: 0, expectancyR: 0, profitFactor: 0, totalR: 0, maxDrawdownR: 0, avgWinR: 0, avgLossR: 0, longestLosingStreak: 0 };
  const wins = trades.filter((t) => t.r > 0);
  const grossWin = wins.reduce((s, t) => s + t.r, 0);
  const grossLoss = Math.abs(trades.filter((t) => t.r <= 0).reduce((s, t) => s + t.r, 0));
  let eq = 0;
  let peak = 0;
  let dd = 0;
  for (const t of trades) {
    eq += t.r;
    peak = Math.max(peak, eq);
    dd = Math.max(dd, peak - eq);
  }
  const total = trades.reduce((s, t) => s + t.r, 0);
  const losses = trades.filter((t) => t.r <= 0);
  let streak = 0;
  let longest = 0;
  for (const t of trades) {
    streak = t.r <= 0 ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  }
  return {
    trades: n,
    winRate: wins.length / n,
    avgR: total / n,
    expectancyR: total / n,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    totalR: total,
    maxDrawdownR: dd,
    avgWinR: wins.length ? grossWin / wins.length : 0,
    avgLossR: losses.length ? -grossLoss / losses.length : 0,
    longestLosingStreak: longest,
  };
}

export function backtest(symbol: string, bars: Bar[], opts: BacktestOptions = {}) {
  const slip = opts.slippageBps ?? 2;
  const cfg = opts.session ?? SESSIONS.us;
  const trades: Trade[] = [];
  for (const day of groupByDay(bars)) {
    // history up to and including this day, so ATR has warm-up without look-ahead
    const hist = bars.filter((b) => b.t <= day[day.length - 1].t);
    for (const sig of scanDay(symbol, day, hist, cfg)) {
      if (opts.strategy && sig.strategy !== opts.strategy) continue;
      if (opts.minScore && sig.score < opts.minScore) continue;
      const t = opts.exits === "split" ? simulateSplit(sig, day, slip, cfg.eod) : simulate(sig, day, slip, cfg.eod);
      if (t) trades.push(t);
    }
  }
  const byStrategy: Record<string, BacktestStats> = {};
  for (const id of new Set(trades.map((t) => t.strategy)))
    byStrategy[id] = statsOf(trades.filter((t) => t.strategy === id));
  return { overall: statsOf(trades), byStrategy, trades };
}
