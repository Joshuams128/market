import { nyMinutes, nyDay } from "./indicators";
import { bySymbol } from "./instruments";
import type { Bar } from "./types";
import type { TradeIdea } from "./generate";

export type TrackStatus = "pending" | "open" | "tp1" | "tp2" | "stopped" | "expired" | "closed";

export type Tracked = {
  status: TrackStatus;
  label: string;
  last: number | null;
  progress: number; // 0 at the stop, 1 at TP2
  tp1Hit: boolean;
  /** Result in R using the split plan: half closes at TP1, half at TP2 or the stop. Open trades are marked to the last price. */
  r: number;
  done: boolean;
};

const LABEL: Record<TrackStatus, string> = {
  pending: "Pending",
  open: "Open",
  tp1: "TP1 hit",
  tp2: "TP2 hit",
  stopped: "Stopped",
  expired: "Expired",
  closed: "Session over",
};

/**
 * Follows a saved trade against the bars that came after it, the same way the backtester does:
 * if a bar touches both the stop and a target, the stop is assumed first (conservative).
 * Market trades count as filled on the signal bar; limit trades wait until price comes back to entry.
 * Fake money only: nothing here talks to a broker.
 */
export function trackTrade(t: TradeIdea, bars: Bar[]): Tracked {
  const inst = bySymbol(t.symbol);
  const cfg = inst?.session;
  const after = bars.filter((b) => b.t > t.time);
  const last = bars.at(-1)?.c ?? null;
  const day = nyDay(t.time);
  const long = t.side === "long";
  const risk = Math.abs(t.entry - t.stop) || 1;
  const rAt = (px: number) => ((long ? 1 : -1) * (px - t.entry)) / risk;
  let filled = t.orderType === "market";
  let tp1Hit = false;
  let status: TrackStatus = filled ? "open" : "pending";
  let exitPx: number | null = null;

  for (const b of after) {
    const sameDay = nyDay(b.t) === day;
    const m = nyMinutes(b.t);
    if (!filled) {
      if (!sameDay || (cfg && m > cfg.lastEntry)) { status = "expired"; break; }
      if (long ? b.l <= t.entry : b.h >= t.entry) { filled = true; status = "open"; }
      else continue;
    }
    if (!sameDay) { status = "closed"; break; }
    if (long ? b.l <= t.stop : b.h >= t.stop) { status = "stopped"; exitPx = t.stop; break; }
    if (!tp1Hit && (long ? b.h >= t.tp1 : b.l <= t.tp1)) { tp1Hit = true; status = "tp1"; }
    if (tp1Hit && (long ? b.h >= t.tp2 : b.l <= t.tp2)) { status = "tp2"; exitPx = t.tp2; break; }
    if (cfg && m >= cfg.eod) { status = "closed"; exitPx = b.c; break; }
  }
  if (status === "closed" && exitPx === null) {
    const sameDayBars = after.filter((b) => nyDay(b.t) === day);
    exitPx = sameDayBars.at(-1)?.c ?? last;
  }

  const done = status === "stopped" || status === "tp2" || status === "closed" || status === "expired";
  const ref = exitPx ?? last ?? t.entry;
  let r = 0;
  if (status !== "pending" && status !== "expired") {
    const rest = status === "tp2" ? 2 : rAt(ref);
    r = tp1Hit ? 0.5 * 1 + 0.5 * rest : rest;
  }

  const span = t.tp2 - t.stop;
  const progress = span !== 0 ? Math.max(0, Math.min(1, ((last ?? t.entry) - t.stop) / span)) : 0.5;
  const label = status === "stopped" && tp1Hit ? "Stopped after TP1" : LABEL[status];
  return { status, label, last, progress, tp1Hit, r: Math.round(r * 100) / 100, done };
}

/** Plain-text ticket for pasting into a trading app or notes. */
export function ticketText(t: TradeIdea): string {
  const sym = t.symbol;
  const size = `${t.size} ${t.sizeUnit}`;
  const type = t.orderType === "limit" ? `${t.action} LIMIT @ ${t.entry}` : `${t.action} at market (signal ${t.entry})`;
  return [
    `${sym} ${type}`,
    `Size: ${size}`,
    `Stop loss: ${t.stop}`,
    `TP1: ${t.tp1}`,
    `TP2: ${t.tp2}`,
    `Risk: $${t.riskAmount}`,
  ].join("\n");
}
