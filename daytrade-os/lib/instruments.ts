import type { SessionCfg } from "./strategies";
import { SESSIONS } from "./strategies";

export type Instrument = {
  symbol: string;
  name: string;
  kind: "stock" | "gold" | "fx" | "crypto";
  session: SessionCfg;
  sessionLabel: string;
  tradable: "alpaca" | "mt5-manual" | "manual";
};

export const INSTRUMENTS: Instrument[] = [
  ...["SPY", "QQQ", "AAPL", "NVDA", "TSLA", "MSFT", "AMD", "META"].map(
    (s): Instrument => ({
      symbol: s,
      name: s,
      kind: "stock",
      session: SESSIONS.us,
      sessionLabel: "US open (09:30 ET)",
      tradable: "alpaca",
    }),
  ),
  { symbol: "GLD", name: "Gold ETF (GLD)", kind: "stock", session: SESSIONS.us, sessionLabel: "US open (09:30 ET)", tradable: "alpaca" },
  { symbol: "XAUUSD", name: "Gold spot (XAU/USD)", kind: "gold", session: SESSIONS["gold-london"], sessionLabel: "London open (08:00 UK)", tradable: "mt5-manual" },
  { symbol: "EURUSD", name: "Euro / US dollar (EUR/USD)", kind: "fx", session: SESSIONS["gold-london"], sessionLabel: "London open (08:00 UK)", tradable: "mt5-manual" },
  // Crypto trades 24/7; the rules only look at US stock-market hours, where volume is highest.
  { symbol: "BTCUSD", name: "Bitcoin (BTC/USD)", kind: "crypto", session: SESSIONS.us, sessionLabel: "US hours (09:30 ET)", tradable: "manual" },
  { symbol: "ETHUSD", name: "Ether (ETH/USD)", kind: "crypto", session: SESSIONS.us, sessionLabel: "US hours (09:30 ET)", tradable: "manual" },
];

export const bySymbol = (s: string) => INSTRUMENTS.find((i) => i.symbol === s);
