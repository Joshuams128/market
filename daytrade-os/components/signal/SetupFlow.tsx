"use client";
import { useEffect, useRef, useState } from "react";
import { displaySymbol, type GenResult, type StepTrace, type TradeIdea } from "@/lib/generate";
import { ACCOUNTS, TIMEZONES, tzOffset, type Settings } from "./shared";

type Inst = { symbol: string; name: string; kind: "stock" | "gold" | "fx" | "crypto"; sessionLabel: string };

const STEP_TITLES = ["Choose a market", "Your account", "Trade parameters", "Generating…"];
const STEP_MS = 650;

export default function SetupFlow({
  instruments,
  settings,
  onChange,
  onClose,
  onDone,
}: {
  instruments: Inst[];
  settings: Settings;
  onChange: (s: Settings) => void;
  onClose: () => void;
  onDone: (trade: TradeIdea) => void;
}) {
  const [step, setStep] = useState(settings.symbol ? 3 : 1);
  const inst = instruments.find((i) => i.symbol === settings.symbol);
  const set = (p: Partial<Settings>) => onChange({ ...settings, ...p });
  const display = displaySymbol(settings.symbol);

  return (
    <div className="hub-bg fixed inset-0 z-40 flex flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-md flex-1 flex flex-col px-4 pt-[max(env(safe-area-inset-top),16px)] pb-28">
        <header className="glass-strong rounded-t-2xl px-4 pt-3 pb-4">
          <div className="flex items-center gap-2">
            {step > 1 && step < 4 ? (
              <button aria-label="Back" onClick={() => setStep(step - 1)} className="h-8 w-8 rounded-full grid place-items-center text-violet-200 hover:bg-white/10">‹</button>
            ) : (
              <span className="w-2" />
            )}
            <div className="flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-violet-300/80">Signal setup · {step}/4</p>
              <h2 className="text-lg font-semibold">{STEP_TITLES[step - 1]}</h2>
            </div>
            {step < 4 && (
              <button aria-label="Close" onClick={onClose} className="h-8 w-8 rounded-full grid place-items-center text-violet-200 hover:bg-white/10">✕</button>
            )}
          </div>
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className={`h-1 rounded-full ${n <= step ? "bg-linear-to-r from-violet-400 to-blue-400" : "bg-white/15"}`} />
            ))}
          </div>
        </header>

        <div className="glass rounded-b-2xl px-4 py-5 flex-1">
          {step === 1 && (
            <div className="grid gap-2">
              <p className="text-sm text-violet-200/80 mb-1">Pick what you want a trade setup for.</p>
              {instruments.map((i) => (
                <button
                  key={i.symbol}
                  onClick={() => { set({ symbol: i.symbol }); setStep(2); }}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-left ${settings.symbol === i.symbol ? "border-violet-400/70 bg-violet-500/15" : "border-white/10 bg-white/5 hover:bg-white/10"}`}
                >
                  <Pulse />
                  <span className="flex-1">
                    <span className="block font-semibold">{displaySymbol(i.symbol)}</span>
                    <span className="block text-xs text-violet-200/70">{kindLabel(i)} · {i.sessionLabel}</span>
                  </span>
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide text-violet-100">{i.kind === "gold" ? "Commodity" : i.kind === "fx" ? "FX" : i.kind === "crypto" ? "Crypto" : "Stock"}</span>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-5">
              <Field label="Account type" icon="▣">
                <select value={settings.account} onChange={(e) => set({ account: e.target.value })} className="input">
                  {ACCOUNTS.map((a) => <option key={a}>{a}</option>)}
                </select>
              </Field>
              <Field label="Account balance (USD)" icon="$">
                <NumberInput value={settings.balance} onChange={(balance) => set({ balance })} />
              </Field>
              <p className="text-xs text-violet-200/70">The balance caps your risk at 2% per trade, the same limit the rest of the app uses. Nothing here connects to a broker.</p>
              <button onClick={() => setStep(3)} className="btn-primary">Continue</button>
            </div>
          )}

          {step === 3 && (
            <div className="grid gap-5">
              <div>
                <h3 className="text-lg font-semibold">Shape your trade</h3>
                <p className="text-sm text-violet-200/80">Set up the signal for <span className="font-semibold text-amber-300">{display}</span></p>
              </div>
              <button onClick={() => setStep(1)} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-3 text-left">
                <Pulse />
                <span className="flex-1">
                  <span className="block font-semibold">{display}</span>
                  <span className="block text-xs text-violet-200/70">{inst ? kindLabel(inst) : ""} · {inst?.sessionLabel}</span>
                </span>
                <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] uppercase tracking-wide">Change</span>
              </button>
              <Field label="Account" icon="▣">
                <button onClick={() => setStep(2)} className="input text-left">{settings.account} · ${settings.balance.toLocaleString()}</button>
              </Field>
              <Field label="Risk amount (USD)" icon="$">
                <NumberInput value={settings.risk} onChange={(risk) => set({ risk })} />
                <span className="mt-1 block text-xs text-violet-200/70">What you lose if the stop is hit. The app sizes the trade to this.</span>
                {settings.risk > settings.balance * 0.02 && (
                  <span className="mt-1 block text-xs text-amber-300">Above 2% of your balance, so it will be capped at ${(settings.balance * 0.02).toFixed(0)}.</span>
                )}
              </Field>
              <Field label="Order type" icon="⛁">
                <div className="grid grid-cols-2 gap-2">
                  {(["market", "limit"] as const).map((o) => (
                    <button
                      key={o}
                      onClick={() => set({ orderType: o })}
                      className={`rounded-xl border px-3 py-2.5 text-left ${settings.orderType === o ? "border-violet-400 bg-violet-500/25" : "border-white/10 bg-white/5"}`}
                    >
                      <span className="block font-semibold capitalize">{o}</span>
                      <span className="block text-[11px] text-violet-200/70">{o === "market" ? "Enter now at market" : "Wait for the exact entry"}</span>
                    </button>
                  ))}
                </div>
                <span className="mt-2 block text-xs text-violet-200/70">
                  {settings.orderType === "market"
                    ? "The trade counts as open right away. Your fill can differ from the signal price."
                    : "The trade shows as Pending until price comes back to the entry, and expires at the end of the entry window."}
                </span>
              </Field>
              <Field label="Timezone" icon="◷">
                <select value={settings.tz} onChange={(e) => set({ tz: e.target.value })} className="input">
                  {TIMEZONES.map((t) => <option key={t.id} value={t.id}>{tzOffset(t.id)} ({t.name})</option>)}
                </select>
              </Field>
              <button onClick={() => setStep(4)} className="btn-primary">⚡ Generate Signal</button>
            </div>
          )}

          {step === 4 && <Generating settings={settings} display={display} onClose={onClose} onDone={onDone} />}
        </div>
      </div>
    </div>
  );
}

function Generating({ settings, display, onClose, onDone }: { settings: Settings; display: string; onClose: () => void; onDone: (t: TradeIdea) => void }) {
  const [res, setRes] = useState<GenResult | null>(null);
  const [err, setErr] = useState("");
  const [shown, setShown] = useState(0); // how many steps have finished animating
  const doneRef = useRef(false);

  useEffect(() => {
    const ctl = new AbortController();
    const q = new URLSearchParams({ symbol: settings.symbol, balance: String(settings.balance), risk: String(settings.risk), order: settings.orderType });
    fetch(`/api/generate?${q}`, { signal: ctl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Something went wrong");
        setRes(j);
      })
      .catch((e) => { if ((e as Error).name !== "AbortError") setErr((e as Error).message); });
    return () => ctl.abort();
  }, [settings]);

  useEffect(() => {
    if (!res || shown >= res.steps.length) return;
    const id = setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [res, shown]);

  const total = res?.steps.length ?? 6;
  const finished = !!res && shown >= res.steps.length;
  useEffect(() => {
    if (finished && res?.trade && !doneRef.current) {
      doneRef.current = true;
      const id = setTimeout(() => onDone(res.trade!), 500);
      return () => clearTimeout(id);
    }
  }, [finished, res, onDone]);

  const pct = Math.round((shown / total) * 100);
  const steps: StepTrace[] = res?.steps ?? [{ id: "data", label: "Loading live 5-minute prices", detail: "" }];

  return (
    <div className="grid gap-4">
      <div className="rounded-xl border border-white/10 bg-white/5 p-3">
        <div className="flex items-center gap-3">
          <Pulse />
          <div className="flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-300">● Engine running</p>
            <p className="text-lg font-semibold">{display}</p>
            <p className="text-xs text-violet-200/70">Running your strategies on the latest prices</p>
          </div>
          <span className="text-sm font-semibold text-violet-200">{pct}%</span>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full rounded-full bg-linear-to-r from-violet-400 to-blue-400 transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {err && <p className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">{err}</p>}

      <ol className="grid gap-2">
        {steps.map((s, i) => {
          const done = i < shown;
          const active = i === shown && !finished;
          if (!done && !active) {
            return (
              <li key={s.id} className="flex items-center gap-3 px-3 py-2 text-sm text-violet-200/40">
                <span className="h-5 w-5 rounded-md border border-white/15" />
                {s.label}
              </li>
            );
          }
          return (
            <li key={s.id} className={`flex gap-3 rounded-xl px-3 py-2 ${active ? "border border-violet-400/50 bg-violet-500/15" : ""}`}>
              {done ? (
                <span className={`mt-0.5 h-5 w-5 shrink-0 rounded-md grid place-items-center text-xs ${s.found === false ? "bg-white/15" : "bg-blue-500"}`}>{s.found === false ? "–" : "✓"}</span>
              ) : (
                <span className="mt-0.5 h-5 w-5 shrink-0 rounded-full border-2 border-violet-300 border-t-transparent animate-spin" />
              )}
              <span className="text-sm">
                <span className={done ? "text-violet-100/80" : "font-semibold"}>{s.label}</span>
                {done && s.detail && <span className="block text-xs text-violet-200/60">{s.detail}</span>}
              </span>
            </li>
          );
        })}
      </ol>

      {finished && !res?.trade && (
        <div className="rounded-xl border border-amber-300/30 bg-amber-400/10 p-3 text-sm">
          <p className="font-semibold text-amber-200">No trade this time</p>
          <p className="mt-1 text-amber-100/90">{res?.message}</p>
          <button onClick={onClose} className="btn-primary mt-3">Back to Signal Hub</button>
        </div>
      )}
      {(err || !finished) && (
        <p className="text-center text-xs text-violet-200/60">{err ? <button onClick={onClose} className="underline">Back to Signal Hub</button> : "Keep this screen open while the scan finishes."}</p>
      )}
    </div>
  );
}

function Field({ label, icon, children }: { label: string; icon: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5">
      <span className="flex items-center gap-2 text-sm text-violet-100"><span className="text-violet-300">{icon}</span>{label}</span>
      {children}
    </label>
  );
}

function NumberInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <span className="input flex items-center gap-2">
      <span className="text-violet-200/70">$</span>
      <input
        type="number"
        inputMode="decimal"
        min={1}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full bg-transparent outline-none text-base"
      />
    </span>
  );
}

function kindLabel(i: Inst) {
  if (i.kind === "gold") return "Gold spot";
  if (i.kind === "fx") return "Forex";
  if (i.kind === "crypto") return "Crypto";
  return i.symbol === "GLD" ? "Gold ETF" : "US stock";
}

export function Pulse() {
  return (
    <span className="h-10 w-10 shrink-0 rounded-xl bg-violet-500/25 border border-violet-300/30 grid place-items-center">
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-violet-200" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 12h4l2-6 4 12 2-6h6" />
      </svg>
    </span>
  );
}
