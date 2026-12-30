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
 */
export function trackTrade(t: TradeIdea, bars: Bar[]): Tracked {
  const inst = bySymbol(t.symbol);
  const cfg = inst?.session;
  const after = bars.filter((b) => b.t > t.time);
  const last = bars.at(-1)?.c ?? null;
  const day = nyDay(t.time);
  const long = t.side === "long";
  let filled = t.orderType === "market";
  let tp1Hit = false;
  let status: TrackStatus = filled ? "open" : "pending";

  for (const b of after) {
    const sameDay = nyDay(b.t) === day;
    const m = nyMinutes(b.t);
    if (!filled) {
      if (!sameDay || (cfg && m > cfg.lastEntry)) { status = "expired"; break; }
      if (long ? b.l <= t.entry : b.h >= t.entry) { filled = true; status = "open"; }
      else continue;
    }
    if (long ? b.l <= t.stop : b.h >= t.stop) { status = "stopped"; break; }
    if (long ? b.h >= t.tp2 : b.l <= t.tp2) { status = "tp2"; tp1Hit = true; break; }
    if (!tp1Hit && (long ? b.h >= t.tp1 : b.l <= t.tp1)) { tp1Hit = true; status = "tp1"; }
    if (!sameDay || (cfg && m >= cfg.eod)) { status = "closed"; break; }
  }

  const span = t.tp2 - t.stop;
  const ref = last ?? t.entry;
  const progress = span !== 0 ? Math.max(0, Math.min(1, (ref - t.stop) / span)) : 0.5;
  const label = status === "stopped" && tp1Hit ? "Stopped after TP1" : LABEL[status];
  return { status, label, last, progress, tp1Hit };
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
