"use client";
import type { TradeIdea } from "@/lib/generate";

export default function HowToSheet({ t, onClose }: { t: TradeIdea; onClose: () => void }) {
  const gold = t.sizeUnit === "lots";
  const limit = t.orderType === "limit";
  const split = t.halfSize >= (gold ? 0.01 : 1);
  const orderName = limit ? `${t.action === "BUY" ? "Buy" : "Sell"} Limit` : "Market Execution";

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/60" role="dialog" aria-modal="true" aria-label="How to enter this trade" onClick={onClose}>
      <div className="glass-strong mx-auto w-full max-w-md rounded-t-3xl p-5 pb-[max(env(safe-area-inset-bottom),20px)] max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/30" />
        <h3 className="text-lg font-semibold">Enter {t.display} in your trading app</h3>
        <p className="mt-1 text-sm text-violet-200/80">Tap any number on the card to copy it, then paste it into the matching box.</p>

        {gold ? (
          <ol className="mt-4 grid gap-3 text-sm list-decimal pl-5">
            <li>In MetaTrader 5, open <b>{t.symbol}</b> (your broker may add a suffix, like XAUUSD.) and tap <b>New Order</b>.</li>
            <li>Set the type to <b>{orderName}</b>{limit ? <> and the price to <b>{t.entry}</b></> : null}.</li>
            <li>Volume: <b>{split ? t.halfSize : t.size}</b> lots{split ? " (half your size, because you'll open two orders)" : ""}.</li>
            <li>S/L: <b>{t.stop}</b>. T/P: <b>{t.tp1}</b>. Then tap <b>{t.action === "BUY" ? "Buy" : "Sell"}</b>{limit ? " / Place" : ""}.</li>
            {split ? (
              <li>Open a second order the same way with <b>{t.halfSize}</b> lots, S/L <b>{t.stop}</b> and T/P <b>{t.tp2}</b>. That gives you both targets.</li>
            ) : (
              <li>Your size is too small to split, so use one order. Pick TP1 <b>{t.tp1}</b> or TP2 <b>{t.tp2}</b> as the T/P.</li>
            )}
          </ol>
        ) : (
          <ol className="mt-4 grid gap-3 text-sm list-decimal pl-5">
            <li>In your broker app, search <b>{t.symbol}</b> and start a <b>{t.action === "BUY" ? "buy" : "short sell"}</b> order.</li>
            <li>Order type: <b>{limit ? `Limit at ${t.entry}` : "Market"}</b>. Quantity: <b>{t.size}</b> shares.</li>
            <li>Add a stop-loss at <b>{t.stop}</b> and a take-profit at <b>{t.tp1}</b> or <b>{t.tp2}</b>. Many apps call this a bracket order.</li>
            {split && <li>To use both targets, sell {t.halfSize} shares at TP1 and the rest at TP2.</li>}
          </ol>
        )}

        <p className="mt-4 rounded-xl bg-amber-400/10 p-3 text-xs text-amber-100">
          Check your broker&apos;s contract size first. These numbers assume 1 lot = 100 oz of gold. Market orders fill at the live price, which can be away from the signal entry.
        </p>
        <button onClick={onClose} className="btn-primary mt-4">Got it</button>
      </div>
    </div>
  );
}
