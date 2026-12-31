"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import HowToSheet from "@/components/signal/HowToSheet";
import SetupFlow from "@/components/signal/SetupFlow";
import SignalCard from "@/components/signal/SignalCard";
import Tabs from "@/components/signal/Tabs";
import { DEFAULT_SETTINGS, JOURNAL_KEY, MAX_SLOTS, SETTINGS_KEY, TRADES_KEY, loadJSON, saveJSON, type JournalEntry, type Settings } from "@/components/signal/shared";
import type { TradeIdea } from "@/lib/generate";
import { trackTrade, type Tracked } from "@/lib/track";
import type { Bar } from "@/lib/types";

type Inst = { symbol: string; name: string; kind: "stock" | "gold" | "fx" | "crypto"; sessionLabel: string };
type Toast = { id: number; msg: string; sub?: string };


export default function SignalHub() {
  const [instruments, setInstruments] = useState<Inst[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [trades, setTrades] = useState<TradeIdea[]>([]);
  const [tracks, setTracks] = useState<Record<string, Tracked>>({});
  const [sources, setSources] = useState<Record<string, string>>({});
  const [setupOpen, setSetupOpen] = useState(false);
  const [howTo, setHowTo] = useState<TradeIdea | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [journalIds, setJournalIds] = useState<string[]>([]);
  const [liveData, setLiveData] = useState<Record<string, boolean> | null>(null);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from localStorage (must run after hydration) */
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
      if (s) setSettings({ ...DEFAULT_SETTINGS, ...s });
      const t = JSON.parse(localStorage.getItem(TRADES_KEY) || "[]");
      if (Array.isArray(t)) setTrades(t.slice(0, MAX_SLOTS));
    } catch {}
    setJournalIds(loadJSON<JournalEntry[]>(JOURNAL_KEY, []).map((e) => e.trade.id));
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    fetch("/api/instruments").then((r) => r.json()).then((j) => { setInstruments(j.instruments ?? []); setLiveData(j.liveData ?? null); });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      localStorage.setItem(TRADES_KEY, JSON.stringify(trades));
    } catch {}
  }, [settings, trades, loaded]);

  const showToast = useCallback((msg: string, sub?: string) => {
    const id = Date.now();
    setToast({ id, msg, sub });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 2600);
  }, []);

  // Follow each saved trade against the latest prices.
  const refresh = useCallback(async () => {
    const symbols = [...new Set(trades.map((t) => t.symbol))];
    const out: Record<string, Tracked> = {};
    const src: Record<string, string> = {};
    await Promise.all(
      symbols.map(async (sym) => {
        try {
          const r = await fetch(`/api/price?symbol=${sym}`);
          const j = (await r.json()) as { bars: Bar[]; source: string };
          src[sym] = j.source;
          for (const t of trades.filter((x) => x.symbol === sym)) out[t.id] = trackTrade(t, j.bars);
        } catch {}
      }),
    );
    setTracks(out);
    setSources(src);
  }, [trades]);

  useEffect(() => {
    if (!trades.length) return;
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 30_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [refresh, trades.length]);

  const onDone = useCallback(
    (t: TradeIdea) => {
      setTrades((prev) => [t, ...prev].slice(0, MAX_SLOTS));
      setSetupOpen(false);
      showToast(`${t.action === "BUY" ? "Buy" : "Sell"} ${t.display} signal created`, `${t.size} ${t.sizeUnit} · entry ${t.entry}`);
    },
    [showToast],
  );

  const trackIt = useCallback(
    (t: TradeIdea) => {
      const j = loadJSON<JournalEntry[]>(JOURNAL_KEY, []);
      if (!j.some((e) => e.trade.id === t.id)) {
        const next = [{ trade: t, addedAt: Date.now() }, ...j].slice(0, 200);
        saveJSON(JOURNAL_KEY, next);
        setJournalIds(next.map((e) => e.trade.id));
      }
      showToast("Added to Mock trades", "Follow it with fake money in the Mock trades tab");
    },
    [showToast],
  );

  const used = trades.length;
  const full = used >= MAX_SLOTS;
  const selKind = instruments.find((i) => i.symbol === settings.symbol)?.kind;
  const anyDemo =
    trades.some((t) => t.source === "mock") ||
    Object.values(sources).includes("mock") ||
    (!!liveData && !!selKind && !liveData[selKind]);

  return (
    <main className="hub-bg min-h-dvh">
      <div className="mx-auto max-w-md px-4 pt-[max(env(safe-area-inset-top),16px)] pb-32">
        <header className="glass rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-violet-500/30 border border-violet-300/30 grid place-items-center">
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-violet-100" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 12h4l2-6 4 12 2-6h6" />
              </svg>
            </span>
            <div className="flex-1">
              <h1 className="flex items-center gap-2 font-semibold">
                Signal Hub
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${anyDemo ? "bg-amber-400/20 text-amber-200" : "bg-emerald-400/20 text-emerald-200"}`}>
                  {anyDemo ? "DEMO DATA" : "LIVE"}
                </span>
              </h1>
              <p className="text-xs text-violet-200/70">Daytrade OS · your trade workspace</p>
            </div>
            <span className="text-sm font-semibold tabular-nums">{used}/{MAX_SLOTS}</span>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <div className="h-1 flex-1 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-linear-to-r from-violet-400 to-blue-400 transition-all" style={{ width: `${(used / MAX_SLOTS) * 100}%` }} />
            </div>
            <span className="text-[10px] uppercase tracking-wider text-violet-200/70">{MAX_SLOTS - used} available</span>
          </div>
          <Tabs />
        </header>

        <section className="mt-3 grid gap-3" aria-label="Signals">
          {loaded && used === 0 && (
            <div className="glass rounded-2xl px-6 py-14 text-center">
              <svg viewBox="0 0 24 24" className="mx-auto h-8 w-8 text-violet-300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 12h4l2-6 4 12 2-6h6" />
              </svg>
              <p className="mt-3 font-semibold">No signals yet</p>
              <p className="mt-1 text-sm text-violet-200/70">Generate a signal to start tracking a setup.</p>
            </div>
          )}
          {trades.map((t) => (
            <SignalCard
              key={t.id}
              t={t}
              track={tracks[t.id] ?? null}
              tz={settings.tz}
              onDelete={() => setTrades((p) => p.filter((x) => x.id !== t.id))}
              onToast={showToast}
              onHowTo={() => setHowTo(t)}
              tracked={journalIds.includes(t.id)}
              onTrack={() => trackIt(t)}
            />
          ))}
        </section>

        <p className="mt-6 text-center text-[11px] leading-relaxed text-violet-200/60">
          Not financial advice. Signals come from fixed rules and can lose money. Check every trade before you place it.
        </p>
        <p className="mt-2 text-center text-[11px]">
          <Link href="/pro" className="text-violet-300 underline">Chart and backtest view</Link>
        </p>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 bg-linear-to-t from-[#0d0420] via-[#0d0420]/90 to-transparent pt-6">
        <div className="mx-auto max-w-md px-4 pb-[max(env(safe-area-inset-bottom),16px)]">
          <button onClick={() => setSetupOpen(true)} disabled={full} className="btn-primary disabled:opacity-50">
            ⚡ Generate Signal
          </button>
          {full && <p className="mt-1 text-center text-[11px] text-violet-200/70">All {MAX_SLOTS} slots are in use. Delete a signal to make room.</p>}
        </div>
      </div>

      {setupOpen && instruments.length > 0 && (
        <SetupFlow instruments={instruments} settings={settings} onChange={setSettings} onClose={() => setSetupOpen(false)} onDone={onDone} />
      )}
      {howTo && <HowToSheet t={howTo} onClose={() => setHowTo(null)} />}

      {toast && (
        <div className="fixed inset-x-0 top-0 z-[60] px-3 pt-[max(env(safe-area-inset-top),10px)]" role="status" aria-live="polite">
          <div className="glass-strong mx-auto max-w-md rounded-2xl px-4 py-3 shadow-2xl">
            <p className="text-sm font-semibold">{toast.msg}</p>
            {toast.sub && <p className="text-xs text-violet-200/80 tabular-nums">{toast.sub}</p>}
          </div>
        </div>
      )}
    </main>
  );
}
