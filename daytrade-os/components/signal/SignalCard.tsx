"use client";
import { useState } from "react";
import type { TradeIdea } from "@/lib/generate";
import { ticketText, type Tracked } from "@/lib/track";
import { copyText, fmtTime, money } from "./shared";

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-400/15 text-amber-200 border-amber-300/30",
  open: "bg-blue-500/20 text-blue-200 border-blue-300/30",
  tp1: "bg-emerald-500/20 text-emerald-200 border-emerald-300/30",
  tp2: "bg-emerald-500/25 text-emerald-100 border-emerald-300/40",
  stopped: "bg-red-500/20 text-red-200 border-red-300/30",
  expired: "bg-white/10 text-violet-200 border-white/15",
  closed: "bg-white/10 text-violet-200 border-white/15",
};

export default function SignalCard({
  t,
  track,
  tz,
  onDelete,
  onToast,
  onHowTo,
  tracked,
  onTrack,
}: {
  t: TradeIdea;
  track: Tracked | null;
  tz: string;
  onDelete: () => void;
  onToast: (msg: string, sub?: string) => void;
  onHowTo: () => void;
  tracked: boolean;
  onTrack: () => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const sell = t.side === "short";
  const dp = t.decimals ?? 2;
  const px = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const status = track?.status ?? (t.orderType === "limit" ? "pending" : "open");
  const label = track?.label ?? (t.orderType === "limit" ? "Pending" : "Open");

  async function copy(key: string, name: string, value: string) {
    const ok = await copyText(value);
    if (ok) {
      setCopied(key);
      onToast(`${name} copied`, value);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 2500);
    } else onToast("Couldn't copy", "Press and hold the number to copy it instead");
  }

  const levels: { key: string; name: string; value: number; tone: string }[] = [
    { key: "entry", name: "Entry", value: t.entry, tone: "text-white" },
    { key: "stop", name: "Stop", value: t.stop, tone: "text-red-300" },
    { key: "tp1", name: "TP1", value: t.tp1, tone: "text-emerald-300" },
    { key: "tp2", name: "TP2", value: t.tp2, tone: "text-emerald-300" },
  ];
  const entryPos = t.tp2 !== t.stop ? (t.entry - t.stop) / (t.tp2 - t.stop) : 0.33;

  return (
    <article className={`glass rounded-2xl p-3 border-l-2 ${sell ? "border-l-red-400/70" : "border-l-emerald-400/70"}`}>
      <div className="flex items-start gap-2">
        <span className="mt-0.5 h-8 w-8 shrink-0 rounded-lg bg-violet-500/25 grid place-items-center text-violet-200">◆</span>
        <div className="flex-1 min-w-0">
          <p className="flex items-center gap-2 font-semibold">
            {t.display}
            <span className={`text-xs font-bold ${sell ? "text-red-400" : "text-emerald-400"}`}>{sell ? "↘ SELL" : "↗ BUY"}</span>
          </p>
          <p className="text-[10px] uppercase tracking-[0.12em] text-violet-200/70 truncate">{t.category} · {t.strategyName}</p>
        </div>
        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[status]}`}>{label}</span>
        <button aria-label={`Delete ${t.display} signal`} onClick={onDelete} className="h-7 w-7 rounded-md grid place-items-center text-violet-200/70 hover:bg-white/10">🗑</button>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1.5">
        {levels.map((l) => (
          <button
            key={l.key}
            onClick={() => copy(l.key, l.name, l.value.toFixed(dp))}
            className="rounded-lg bg-black/25 border border-white/10 px-1.5 py-2 text-center active:scale-95 transition"
            aria-label={`Copy ${l.name} ${l.value.toFixed(dp)}`}
          >
            <span className="block text-[9px] uppercase tracking-wider text-violet-200/70">{l.name} {copied === l.key ? "✓" : ""}</span>
            <span className={`block text-[13px] font-bold tabular-nums ${l.tone}`}>{px(l.value)}</span>
          </button>
        ))}
      </div>

      <button
        onClick={() => copy("size", "Size", String(t.size))}
        className="mt-1.5 w-full flex items-center justify-between rounded-lg bg-black/25 border border-white/10 px-3 py-2 text-sm active:scale-[0.99]"
      >
        <span className="text-violet-200/80">{t.orderType === "limit" ? "Limit order" : "Market order"} · size {copied === "size" ? "✓" : ""}</span>
        <span className="font-bold tabular-nums">{t.size} {t.sizeUnit}</span>
      </button>
      <p className="mt-1 text-xs text-violet-200/70">
        Risks ${money(t.riskAmount)} if the stop is hit
        {t.capped
          ? `, less than your $${money(t.riskRequested)} because the size can't cost more than your balance.`
          : t.riskAmount < t.riskRequested - 0.5
            ? ` (rounded down from $${money(t.riskRequested)}).`
            : "."}
      </p>

      {t.tooSmall && <p className="mt-2 rounded-lg bg-amber-400/10 p-2 text-xs text-amber-200">Your risk amount is too small for the smallest size at this stop. Raise it or skip this one.</p>}
      {t.replay && <p className="mt-2 rounded-lg bg-amber-400/10 p-2 text-xs text-amber-200">Demo data: this replays a past setup from {fmtTime(t.time, tz)} so you can try the app. Don&apos;t trade it.</p>}
      {t.orderType === "market" && !t.replay && Math.abs(t.driftR) > 0.5 && (
        <p className="mt-2 rounded-lg bg-amber-400/10 p-2 text-xs text-amber-200">Price has moved {Math.abs(t.driftR).toFixed(1)}R from the entry since the signal. A limit at the entry is safer than a market order now.</p>
      )}

      <button onClick={() => setOpen(!open)} className="mt-2 flex w-full gap-2 text-left text-xs text-violet-100/90">
        <span className="text-violet-300">✦</span>
        <span className={open ? "" : "line-clamp-2"}>{t.reason}</span>
      </button>

      <div className="relative mt-3 h-1.5 rounded-full bg-linear-to-r from-red-500/70 via-violet-400/50 to-emerald-400/80">
        <span className="absolute -top-1 h-3.5 w-0.5 bg-white/70" style={{ left: `${entryPos * 100}%` }} title="Entry" />
        {track?.last != null && (
          <span className="absolute -top-1 h-3.5 w-3.5 -ml-1.5 rounded-full border-2 border-white bg-violet-500 shadow" style={{ left: `${track.progress * 100}%` }} title="Current price" />
        )}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-violet-200/60">
        <span>Stop</span>
        <span>{track?.last != null ? `Now ${px(track.last)}` : ""}</span>
        <span>TP2</span>
      </div>
      <p className="mt-1 text-[10px] text-violet-200/50">Signal {fmtTime(t.time, tz)} · checklist {t.score}/100 (not a win chance)</p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => copy("all", "Trade ticket", ticketText(t))} className="rounded-xl bg-white/10 border border-white/15 py-2 text-sm font-semibold">
          {copied === "all" ? "✓ Copied" : "Copy full ticket"}
        </button>
        <button onClick={onHowTo} className="rounded-xl bg-linear-to-r from-amber-300 to-pink-400 py-2 text-sm font-semibold text-violet-950">
          How to enter it
        </button>
      </div>
      <button
        onClick={onTrack}
        disabled={tracked}
        className="mt-2 w-full rounded-xl border border-violet-300/30 bg-violet-500/15 py-2 text-sm font-semibold disabled:opacity-70"
      >
        {tracked ? "✓ Tracking in Mock trades" : "Track it with fake money"}
      </button>
    </article>
  );
}
