"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Tabs from "@/components/signal/Tabs";
import { DEFAULT_SETTINGS, JOURNAL_KEY, SETTINGS_KEY, fmtTime, loadJSON, money, saveJSON, type JournalEntry, type Settings } from "@/components/signal/shared";
import { trackTrade, type Tracked } from "@/lib/track";
import type { Bar } from "@/lib/types";

export default function Journal() {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [live, setLive] = useState<Record<string, Tracked>>({});
  const [loaded, setLoaded] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from localStorage (must run after hydration) */
    setEntries(loadJSON<JournalEntry[]>(JOURNAL_KEY, []));
    setSettings({ ...DEFAULT_SETTINGS, ...loadJSON<Partial<Settings>>(SETTINGS_KEY, {}) });
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const save = useCallback((next: JournalEntry[]) => {
    setEntries(next);
    saveJSON(JOURNAL_KEY, next);
  }, []);

  const refresh = useCallback(async () => {
    const open = entries.filter((e) => !e.final);
    const symbols = [...new Set(open.map((e) => e.trade.symbol))];
    const out: Record<string, Tracked> = {};
    await Promise.all(
      symbols.map(async (sym) => {
        try {
          const j = (await (await fetch(`/api/price?symbol=${sym}`)).json()) as { bars: Bar[] };
          for (const e of open.filter((x) => x.trade.symbol === sym)) out[e.trade.id] = trackTrade(e.trade, j.bars);
        } catch {}
      }),
    );
    setLive(out);
    // Freeze finished trades so the result survives after the bars roll off.
    if (open.some((e) => out[e.trade.id]?.done)) {
      save(entries.map((e) => (!e.final && out[e.trade.id]?.done ? { ...e, final: out[e.trade.id] } : e)));
    }
  }, [entries, save]);

  useEffect(() => {
    if (!loaded || !entries.some((e) => !e.final)) return;
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 30_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [loaded, refresh, entries]);

  const rows = useMemo(
    () => entries.map((e) => ({ e, s: e.final ?? live[e.trade.id] ?? null })),
    [entries, live],
  );
  const finished = rows.filter((x) => x.s?.done && x.s.status !== "expired");
  const wins = finished.filter((x) => (x.s?.r ?? 0) > 0).length;
  const pnl = rows.reduce((sum, x) => sum + (x.s ? x.s.r * x.e.trade.riskAmount : 0), 0);
  const realized = finished.reduce((sum, x) => sum + (x.s ? x.s.r * x.e.trade.riskAmount : 0), 0);
  const anyDemo = entries.some((e) => e.trade.source === "mock" || e.trade.replay);

  return (
    <main className="hub-bg min-h-dvh">
      <div className="mx-auto max-w-md px-4 pt-[max(env(safe-area-inset-top),16px)] pb-16">
        <header className="glass rounded-2xl p-4">
          <h1 className="font-semibold">Mock trades</h1>
          <p className="text-xs text-violet-200/70">Fake money. Each tracked signal is followed against live prices. No broker, no orders.</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <Stat label="Fake balance" value={`$${money(settings.balance + realized)}`} />
            <Stat label="P&L incl. open" value={`${pnl >= 0 ? "+" : "−"}$${money(Math.abs(pnl))}`} tone={pnl >= 0 ? "text-emerald-300" : "text-red-300"} />
            <Stat label="Wins" value={finished.length ? `${wins}/${finished.length}` : "–"} />
          </div>
          <Tabs />
        </header>

        {anyDemo && (
          <p className="mt-3 rounded-xl bg-amber-400/10 p-3 text-xs text-amber-200">Some trades here use demo prices or replay a past setup. Their results don&apos;t tell you anything about the strategy.</p>
        )}

        <section className="mt-3 grid gap-2">
          {loaded && rows.length === 0 && (
            <div className="glass rounded-2xl px-6 py-12 text-center text-sm text-violet-200/80">
              No mock trades yet. Tap <b>Track it</b> on a signal card to follow it here with fake money.
            </div>
          )}
          {rows.map(({ e, s }) => {
            const t = e.trade;
            const dollars = s ? s.r * t.riskAmount : 0;
            return (
              <article key={t.id} className="glass rounded-xl p-3">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{t.display}</span>
                  <span className={`text-xs font-bold ${t.side === "short" ? "text-red-400" : "text-emerald-400"}`}>{t.action}</span>
                  <span className="text-[11px] text-violet-200/60">{fmtTime(t.time, settings.tz)}</span>
                  <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[11px]">{s?.label ?? "Checking…"}</span>
                </div>
                <div className="mt-2 flex items-baseline justify-between text-sm">
                  <span className="text-violet-200/80 tabular-nums">
                    {t.size} {t.sizeUnit} · entry {t.entry} · stop {t.stop}
                  </span>
                  <span className={`font-bold tabular-nums ${dollars >= 0 ? "text-emerald-300" : "text-red-300"}`}>
                    {s ? `${s.r >= 0 ? "+" : ""}${s.r.toFixed(2)}R · ${dollars >= 0 ? "+" : "−"}$${money(Math.abs(dollars))}` : ""}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-violet-200/60">
                  <span>{s?.done ? "Finished" : "Open, marked to the latest price"}{t.replay ? " · demo replay" : ""}</span>
                  <button onClick={() => save(entries.filter((x) => x.trade.id !== t.id))} className="underline">Remove</button>
                </div>
              </article>
            );
          })}
        </section>

        {rows.length > 0 && (
          <div className="mt-4 text-center">
            {confirmReset ? (
              <span className="text-xs">
                Clear every mock trade?{" "}
                <button onClick={() => { save([]); setConfirmReset(false); }} className="font-semibold text-red-300 underline">Clear</button>{" "}
                <button onClick={() => setConfirmReset(false)} className="underline">Keep</button>
              </span>
            ) : (
              <button onClick={() => setConfirmReset(true)} className="text-xs text-violet-200/70 underline">Clear the log</button>
            )}
          </div>
        )}

        <p className="mt-6 text-[11px] leading-relaxed text-violet-200/60">
          How results are counted: half the position closes at TP1 and the rest at TP2 or the stop. Stopped before TP1 = −1R, TP1 then stopped = 0R, TP2 = +1.5R. A trade still open at the session close is closed at that price. No fees or slippage are included, so real results would be a little worse. The fake balance starts at your account balance from setup. Trades update while this app is open and are saved on this phone only. Not financial advice.
        </p>
      </div>
    </main>
  );
}

function Stat({ label, value, tone = "text-white" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-black/25 px-2 py-2">
      <p className="text-[9px] uppercase tracking-wider text-violet-200/70">{label}</p>
      <p className={`text-sm font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
