"use client";
import { useEffect, useState } from "react";
import Tabs from "@/components/signal/Tabs";
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadJSON, money, type Settings } from "@/components/signal/shared";
import { statsOf } from "@/lib/backtest";
import { displaySymbol } from "@/lib/generate";
import type { BacktestStats, Trade } from "@/lib/types";

type Inst = { symbol: string; kind: "stock" | "gold" | "fx" | "crypto" };
type Res = { symbol: string; source: string; overall: BacktestStats; results: { t: number; r: number; s: string }[]; firstBar: number | null; lastBar: number | null; error?: string };

const STRAT: Record<string, string> = { orb: "Opening Range Breakout", "vwap-pullback": "VWAP / EMA Pullback" };

export default function StrategyTest() {
  const [instruments, setInstruments] = useState<Inst[]>([]);
  const [pick, setPick] = useState("all");
  const [days, setDays] = useState(250);
  const [exits, setExits] = useState<"split" | "tp2">("split");
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [running, setRunning] = useState("");
  const [res, setRes] = useState<Res[]>([]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from localStorage (must run after hydration) */
    setSettings({ ...DEFAULT_SETTINGS, ...loadJSON<Partial<Settings>>(SETTINGS_KEY, {}) });
    /* eslint-enable react-hooks/set-state-in-effect */
    fetch("/api/instruments").then((r) => r.json()).then((j) => setInstruments(j.instruments ?? []));
  }, []);

  async function run(which = pick) {
    const list =
      which === "all"
        ? instruments.map((i) => i.symbol)
        : which === "stocks"
          ? instruments.filter((i) => i.kind === "stock").map((i) => i.symbol)
          : [which];
    const out: Res[] = [];
    setRes([]);
    for (const sym of list) {
      setRunning(sym);
      try {
        const r = await fetch(`/api/backtest?symbol=${sym}&days=${days}&exits=${exits}&slip=2`);
        const j = await r.json();
        out.push(r.ok ? { ...j, symbol: sym } : { symbol: sym, error: j.error ?? "Failed" } as Res);
      } catch (e) {
        out.push({ symbol: sym, error: (e as Error).message } as Res);
      }
      setRes([...out]);
    }
    setRunning("");
  }

  const ok = res.filter((r) => !r.error);
  const all = ok.flatMap((r) => r.results.map((x) => ({ r: x.r, entryTime: x.t, strategy: x.s }) as Trade)).sort((a, b) => a.entryTime - b.entryTime);
  const combined = all.length ? statsOf(all) : null;
  const byStrat = Object.keys(STRAT).map((id) => ({ id, s: statsOf(all.filter((t) => t.strategy === id)) }));
  const demo = ok.some((r) => r.source === "mock");
  const risk = settings.risk;
  const from = ok.map((r) => r.firstBar ?? 0).filter(Boolean);
  const to = ok.map((r) => r.lastBar ?? 0).filter(Boolean);
  const range = from.length ? `${new Date(Math.min(...from)).toLocaleDateString("en-CA")} to ${new Date(Math.max(...to)).toLocaleDateString("en-CA")}` : "";

  return (
    <main className="hub-bg min-h-dvh">
      <div className="mx-auto max-w-md px-4 pt-[max(env(safe-area-inset-top),16px)] pb-16">
        <header className="glass rounded-2xl p-4">
          <h1 className="font-semibold">Strategy test</h1>
          <p className="text-xs text-violet-200/70">Runs the same rules as the Signal Hub over past 5-minute prices and counts what would have happened.</p>
          <Tabs />
        </header>

        <section className="glass mt-3 rounded-2xl p-4 grid gap-3">
          <label className="grid gap-1 text-sm">
            Markets
            <select value={pick} onChange={(e) => setPick(e.target.value)} className="input">
              <option value="all">All markets</option>
              <option value="stocks">US stocks and ETFs only</option>
              {instruments.map((i) => <option key={i.symbol} value={i.symbol}>{displaySymbol(i.symbol)}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-sm">
              Period
              <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="input">
                <option value={60}>About 3 months</option>
                <option value={120}>About 6 months</option>
                <option value={250}>About 1 year</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              Exits
              <select value={exits} onChange={(e) => setExits(e.target.value as "split" | "tp2")} className="input">
                <option value="split">Half TP1, half TP2</option>
                <option value="tp2">All at TP2</option>
              </select>
            </label>
          </div>
          <button onClick={() => { setPick("all"); run("all"); }} disabled={!!running || !instruments.length} className="btn-primary disabled:opacity-60">
            {running ? `Testing ${displaySymbol(running)}…` : "Test all markets"}
          </button>
          {pick !== "all" && (
            <button onClick={() => run()} disabled={!!running} className="rounded-xl border border-white/15 bg-white/10 py-2 text-sm font-semibold disabled:opacity-60">
              Test only {pick === "stocks" ? "US stocks" : displaySymbol(pick)}
            </button>
          )}
          <p className="text-[11px] text-violet-200/60">Gold and EUR/USD only reach back about 3 weeks of 5-minute prices on the free Twelve Data plan.</p>
        </section>

        {demo && (
          <p className="mt-3 rounded-xl bg-amber-400/10 p-3 text-xs text-amber-200">
            Some results use demo prices because no data key is set for that market. Demo results mean nothing.
          </p>
        )}

        {combined && (
          <section className="glass mt-3 rounded-2xl p-4">
            <h2 className="font-semibold">Results{range ? `, ${range}` : ""}</h2>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <Stat label="Trades" value={String(combined.trades)} />
              <Stat label="Win rate" value={`${Math.round(combined.winRate * 100)}%`} />
              <Stat label="Avg per trade" value={`${combined.expectancyR >= 0 ? "+" : ""}${combined.expectancyR.toFixed(2)}R`} tone={combined.expectancyR >= 0 ? "text-emerald-300" : "text-red-300"} />
              <Stat label="Avg win" value={`+${combined.avgWinR.toFixed(2)}R`} />
              <Stat label="Avg loss" value={`${combined.avgLossR.toFixed(2)}R`} />
              <Stat label="Worst streak" value={`${combined.longestLosingStreak} losses`} />
              <Stat label="Total" value={`${combined.totalR >= 0 ? "+" : ""}${combined.totalR.toFixed(1)}R`} />
              <Stat label="Worst drop" value={`−${combined.maxDrawdownR.toFixed(1)}R`} />
              <Stat label="Profit factor" value={isFinite(combined.profitFactor) ? combined.profitFactor.toFixed(2) : "∞"} />
            </div>
            <p className="mt-3 text-sm text-violet-100">
              At ${risk} risked per trade, that is {combined.totalR >= 0 ? "+" : "−"}${money(Math.abs(combined.totalR * risk))} in fake money, with a worst drop of ${money(combined.maxDrawdownR * risk)}.
            </p>
            <table className="mt-3 w-full text-left text-xs">
              <thead className="text-violet-200/70"><tr><th className="py-1">Setup</th><th>Trades</th><th>Win</th><th>Avg</th></tr></thead>
              <tbody>
                {byStrat.map(({ id, s }) => (
                  <tr key={id} className="border-t border-white/10">
                    <td className="py-1">{STRAT[id]}</td><td>{s.trades}</td><td>{s.trades ? `${Math.round(s.winRate * 100)}%` : "–"}</td>
                    <td className={s.expectancyR >= 0 ? "text-emerald-300" : "text-red-300"}>{s.trades ? `${s.expectancyR.toFixed(2)}R` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="mt-3 w-full text-left text-xs">
              <thead className="text-violet-200/70"><tr><th className="py-1">Market</th><th>Trades</th><th>Win</th><th>Total</th><th>Data</th></tr></thead>
              <tbody>
                {res.map((r) => (
                  <tr key={r.symbol} className="border-t border-white/10">
                    <td className="py-1">{displaySymbol(r.symbol)}</td>
                    {r.error ? <td colSpan={4} className="text-red-300">{r.error}</td> : (
                      <>
                        <td>{r.overall.trades}</td><td>{r.overall.trades ? `${Math.round(r.overall.winRate * 100)}%` : "–"}</td>
                        <td className={r.overall.totalR >= 0 ? "text-emerald-300" : "text-red-300"}>{r.overall.totalR.toFixed(1)}R</td>
                        <td>{r.source === "mock" ? "demo" : r.source}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <p className="mt-6 text-[11px] leading-relaxed text-violet-200/60">
          What this assumes: 2 basis points of slippage on every fill, no commissions or swap, and the stop counts first if one bar touches both the stop and a target. 1R is the amount you risk on a trade. What it can&apos;t show: whether you&apos;d have got the same fills, how news days behave, or whether the rules keep working. A few dozen trades is a small sample, and past results don&apos;t predict future ones. Not financial advice.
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
