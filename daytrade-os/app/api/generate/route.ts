import { getBars } from "@/lib/data";
import { generateTrade, type OrderType } from "@/lib/generate";
import { bySymbol } from "@/lib/instruments";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const inst = bySymbol(q.get("symbol") ?? "");
  if (!inst) return Response.json({ error: "Unknown symbol" }, { status: 400 });
  const balance = Number(q.get("balance") ?? 10000);
  const riskAmount = Number(q.get("risk") ?? 50);
  if (!Number.isFinite(balance) || !Number.isFinite(riskAmount) || balance <= 0 || riskAmount <= 0)
    return Response.json({ error: "Enter a balance and a risk amount above 0." }, { status: 400 });
  const orderType: OrderType = q.get("order") === "limit" ? "limit" : "market";
  const { bars, source } = await getBars(inst, 10);
  return Response.json(generateTrade(inst, bars, source, { balance, riskAmount, orderType }));
}
