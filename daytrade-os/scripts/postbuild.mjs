// Runs after `next build`. Only on Vercel preview builds of the claude/signal-hub branch, it
// compiles and runs scripts/backtest-report.ts and prints the results to the build log.
// It never fails the build.
import { spawnSync } from "node:child_process";

const on = process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "claude/signal-hub";
if (on) {
  const tsc = spawnSync("npx", ["tsc", "-p", "tsconfig.report.json"], { stdio: "inherit" });
  if (tsc.status === 0) spawnSync("node", [".report/scripts/backtest-report.js"], { stdio: "inherit", timeout: 240_000 });
  else console.log("[report] could not compile the report script");
}
