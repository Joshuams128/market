import { connection } from "next/server";
import { brokerConfigured, isLive } from "@/lib/broker";
import { INSTRUMENTS } from "@/lib/instruments";

export async function GET() {
  await connection();
  return Response.json({
    instruments: INSTRUMENTS.map(({ symbol, name, kind, sessionLabel, tradable }) => ({ symbol, name, kind, sessionLabel, tradable })),
    broker: { configured: brokerConfigured(), live: isLive() },
    explainer: !!process.env.ANTHROPIC_API_KEY,
    liveData: {
      stock: !!(process.env.ALPACA_KEY_ID && process.env.ALPACA_SECRET),
      gold: !!process.env.TWELVEDATA_API_KEY,
      fx: !!process.env.TWELVEDATA_API_KEY,
      crypto: true, // Alpaca crypto data needs no key
    },
  });
}
