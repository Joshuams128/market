import type { OrderType, TradeIdea } from "@/lib/generate";

export type Settings = {
  symbol: string;
  account: string;
  balance: number;
  risk: number;
  orderType: OrderType;
  tz: string;
};

export const DEFAULT_SETTINGS: Settings = {
  symbol: "XAUUSD",
  account: "Personal account",
  balance: 10000,
  risk: 50,
  orderType: "market",
  tz: "America/Toronto",
};

export const ACCOUNTS = ["Personal account", "Prop firm account", "Demo account"];

export const TIMEZONES: { id: string; name: string }[] = [
  { id: "America/Toronto", name: "Eastern Time" },
  { id: "America/Chicago", name: "Central Time" },
  { id: "America/Denver", name: "Mountain Time" },
  { id: "America/Los_Angeles", name: "Pacific Time" },
  { id: "Europe/London", name: "London" },
  { id: "UTC", name: "UTC" },
];

export const MAX_SLOTS = 3;

export function tzOffset(tz: string): string {
  try {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" })
      .formatToParts(new Date())
      .find((x) => x.type === "timeZoneName")?.value;
    if (!p || p === "GMT") return "UTC+00:00";
    return p.replace("GMT", "UTC");
  } catch {
    return "";
  }
}

export function fmtTime(t: number, tz: string) {
  return new Date(t).toLocaleString("en-CA", {
    timeZone: tz,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export type Saved = TradeIdea;

export const TRADES_KEY = "dto-hub-trades-v1";
export const SETTINGS_KEY = "dto-hub-settings-v1";
export const JOURNAL_KEY = "dto-journal-v1";

export type JournalEntry = {
  trade: TradeIdea;
  addedAt: number;
  final?: import("@/lib/track").Tracked; // frozen once the trade is finished
};

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
export function saveJSON(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
}
