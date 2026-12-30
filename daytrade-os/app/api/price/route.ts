import { getBars } from "@/lib/data";
import { bySymbol } from "@/lib/instruments";

/** Recent bars for tracking saved trades on the Signal Hub. */
export async function GET(req: Request) {
  const inst = bySymbol(new URL(req.url).searchParams.get("symbol") ?? "");
  if (!inst) return Response.json({ error: "Unknown symbol" }, { status: 400 });
  const { bars, source } = await getBars(inst, 10);
  return Response.json({ symbol: inst.symbol, source, bars: bars.slice(-400) });
}
