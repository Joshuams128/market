import { atr, ema, groupByDay, nyMinutes, vwap } from "./indicators";
import { goldTicket } from "./gold";
import type { Instrument } from "./instruments";
import { sizePosition } from "./risk";
import { STRATEGIES, scanDay, scanLatest } from "./strategies";
import type { Bar, Signal } from "./types";
import type { DataSource } from "./data";

/**
 * Runs the real scanner for one instrument and records each step it took, so the
 * "Generating..." checklist in the UI shows what the engine actually did.
 * Every trade comes from lib/strategies.ts; sizing comes from lib/risk.ts / lib/gold.ts.
 */

export type OrderType = "market" | "limit";

export type GenOptions = {
  balance: number;
  riskAmount: number; // USD the trader is willing to lose if the stop is hit
  orderType: OrderType;
};

export type StepTrace = { id: string; label: string; detail: string; found?: boolean };

export type TradeIdea = {
  id: string;
  symbol: string;
  display: string; // e.g. XAU/USD
  category: "Commodity" | "ETF" | "Stock";
  side: "long" | "short";
  action: "BUY" | "SELL";
  strategy: string;
  strategyName: string;
  orderType: OrderType;
  time: number; // signal bar open, unix ms
  entry: number;
  stop: number;
  tp1: number; // 1R
  tp2: number; // engine target (2R)
  size: number; // lots (gold) or shares
  sizeUnit: "lots" | "shares";
  halfSize: number; // size per order if split across TP1 / TP2
  riskAmount: number; // actual $ at risk at this size
  riskRequested: number;
  stopDistance: number;
  tooSmall: boolean;
  capped: boolean; // stock size limited by account balance (no leverage)
  score: number;
  reasons: string[];
  reason: string;
  lastPrice: number;
  driftR: number; // how far price has moved from entry, in R
  source: DataSource;
  replay: boolean; // demo data only: most recent past setup, not a live one
  createdAt: number;
};

export type GenResult = {
  steps: StepTrace[];
  trade: TradeIdea | null;
  source: DataSource;
  asOf: number | null;
  message?: string;
  riskCapped: boolean;
};

const MAX_RISK_PCT = 2; // same ceiling as the order endpoint
const r2 = (n: number) => Math.round(n * 100) / 100;
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export const displaySymbol = (s: string) => (s === "XAUUSD" ? "XAU/USD" : s);
const categoryOf = (inst: Instrument): TradeIdea["category"] =>
  inst.kind === "gold" ? "Commodity" : inst.symbol === "GLD" ? "ETF" : "Stock";

function sourceLabel(s: DataSource) {
  return s === "alpaca" ? "Alpaca market data" : s === "twelvedata" ? "Twelve Data" : "demo data (synthetic prices)";
}

/** Most recent signal on any past day. Used only on demo data so the screens can be tried out. */
function lastHistoricSignal(inst: Instrument, bars: Bar[]): Signal | null {
  const days = groupByDay(bars);
  let end = bars.length;
  for (let d = days.length - 1; d >= 0; d--) {
    const history = bars.slice(0, end);
    const sigs = scanDay(inst.symbol, days[d], history, inst.session);
    end -= days[d].length;
    if (sigs.length) return sigs.sort((a, b) => b.time - a.time || b.score - a.score)[0];
  }
  return null;
}

export function generateTrade(inst: Instrument, bars: Bar[], source: DataSource, opts: GenOptions): GenResult {
  const steps: StepTrace[] = [];
  const last = bars.at(-1);
  if (!last) {
    return { steps, trade: null, source, asOf: null, message: "No price data came back.", riskCapped: false };
  }
  const cfg = inst.session;
  const days = groupByDay(bars);
  const today = days.at(-1)!;

  steps.push({
    id: "data",
    label: "Loading live 5-minute prices",
    detail: `${bars.length} bars from ${sourceLabel(source)}, last close ${last.c.toFixed(2)}`,
  });

  const closes = today.map((b) => b.c);
  const e9 = ema(closes, 9).at(-1)!;
  const e21 = ema(closes, 21).at(-1)!;
  const vw = vwap(today).at(-1)!;
  const a = atr(bars, 14).at(-1)!;
  steps.push({
    id: "indicators",
    label: "Calculating VWAP, 9/21 EMA and ATR",
    detail: `VWAP ${vw.toFixed(2)} · 9 EMA ${e9.toFixed(2)} · 21 EMA ${e21.toFixed(2)} · ATR ${a.toFixed(2)}`,
  });

  const m = nyMinutes(last.t);
  const inWindow = m >= cfg.open && m <= cfg.lastEntry;
  steps.push({
    id: "session",
    label: "Checking the trading session",
    detail: `${inst.sessionLabel}: entries ${hm(cfg.open)}–${hm(cfg.lastEntry)} New York time. Last bar ${inWindow ? "is inside" : "is outside"} that window.`,
  });

  const live = scanLatest(inst.symbol, bars, 6, cfg);
  const orb = live.find((s) => s.strategy === "orb");
  const pb = live.find((s) => s.strategy === "vwap-pullback");
  steps.push({
    id: "orb",
    label: "Scanning for an opening range breakout",
    detail: orb ? `Found a ${orb.side === "long" ? "buy" : "sell"} setup, checklist ${orb.score}/100` : "No fresh breakout in the last 30 minutes",
    found: !!orb,
  });
  steps.push({
    id: "pullback",
    label: "Scanning for a VWAP / EMA pullback",
    detail: pb ? `Found a ${pb.side === "long" ? "buy" : "sell"} setup, checklist ${pb.score}/100` : "No fresh pullback in the last 30 minutes",
    found: !!pb,
  });

  let sig: Signal | null = live[0] ?? null;
  let replay = false;
  if (!sig && source === "mock") {
    sig = lastHistoricSignal(inst, bars);
    replay = !!sig;
    steps.push({
      id: "replay",
      label: "Demo mode: replaying the latest past setup",
      detail: sig
        ? `Using the setup from ${new Date(sig.time).toLocaleDateString("en-CA", { timeZone: "America/New_York" })} so you can try the screens`
        : "No past setup found in the demo data",
      found: !!sig,
    });
  }

  const balance = Math.max(100, opts.balance);
  const maxRisk = balance * (MAX_RISK_PCT / 100);
  const riskCapped = opts.riskAmount > maxRisk;
  const riskAmount = Math.max(1, Math.min(opts.riskAmount, maxRisk));

  if (!sig) {
    steps.push({ id: "risk", label: "Sizing the trade to your risk", detail: "Skipped: no setup to size" });
    const next = inWindow
      ? "The scanner checks again every time you tap Generate Signal."
      : `The next entry window opens at ${hm(cfg.open)} New York time.`;
    return {
      steps,
      trade: null,
      source,
      asOf: last.t,
      message: `No ${displaySymbol(inst.symbol)} setup right now. ${next} Waiting is a valid position.`,
      riskCapped,
    };
  }

  const R = Math.abs(sig.entry - sig.stop);
  const dir = sig.side === "long" ? 1 : -1;
  const tp1 = sig.entry + dir * R;
  let size: number;
  let halfSize: number;
  let actualRisk: number;
  let tooSmall: boolean;
  let capped = false;
  if (inst.kind === "gold") {
    // goldTicket sizes from balance × risk%; passing riskAmount as a 100% "balance" sizes to that exact amount.
    const t = goldTicket(sig, riskAmount, 100);
    size = t.lots;
    halfSize = Math.floor((t.lots / 2) * 100) / 100;
    actualRisk = t.lots * R * 100;
    tooSmall = t.tooSmall;
  } else {
    const s = sizePosition(sig.entry, sig.stop, { equity: balance, riskPct: (riskAmount / balance) * 100, maxPositionPct: 100 });
    size = s.qty;
    halfSize = Math.floor(s.qty / 2);
    actualRisk = s.qty * R;
    tooSmall = s.qty < 1;
    capped = s.capped;
  }

  steps.push({
    id: "risk",
    label: "Sizing the trade to your risk",
    detail: tooSmall
      ? `$${riskAmount.toFixed(0)} is too small for the smallest size at a ${R.toFixed(2)} stop`
      : `${size} ${inst.kind === "gold" ? "lots" : "shares"} risks $${actualRisk.toFixed(2)} at a ${R.toFixed(2)} stop${capped ? " (size limited by your balance)" : ""}`,
  });

  const driftR = R > 0 ? (dir * (last.c - sig.entry)) / R : 0;
  const strategyName = STRATEGIES.find((s) => s.id === sig.strategy)?.name ?? sig.strategy;
  const trade: TradeIdea = {
    id: `${sig.symbol}-${sig.strategy}-${sig.time}-${Date.now()}`,
    symbol: sig.symbol,
    display: displaySymbol(sig.symbol),
    category: categoryOf(inst),
    side: sig.side,
    action: sig.side === "long" ? "BUY" : "SELL",
    strategy: sig.strategy,
    strategyName,
    orderType: opts.orderType,
    time: sig.time,
    entry: r2(sig.entry),
    stop: r2(sig.stop),
    tp1: r2(tp1),
    tp2: r2(sig.target),
    size,
    sizeUnit: inst.kind === "gold" ? "lots" : "shares",
    halfSize,
    riskAmount: r2(actualRisk),
    riskRequested: r2(riskAmount),
    stopDistance: r2(R),
    tooSmall,
    capped,
    score: sig.score,
    reasons: sig.reasons,
    reason: `${strategyName}: ${sig.reasons.join("; ")}.`,
    lastPrice: r2(last.c),
    driftR: Math.round(driftR * 100) / 100,
    source,
    replay,
    createdAt: Date.now(),
  };
  return { steps, trade, source, asOf: last.t, riskCapped };
}
