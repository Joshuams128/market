"use client";
import { useEffect, useState } from "react";

export default function Login() {
  const [next, setNext] = useState("/");
  const [error, setError] = useState("");
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    /* eslint-disable react-hooks/set-state-in-effect -- read the query string once after hydration */
    setNext(q.get("next") || "/");
    const e = q.get("error");
    setError(e === "wrong" ? "That password didn't match." : e === "unset" ? "No password is set up yet." : "");
    /* eslint-enable react-hooks/set-state-in-effect */
    fetch("/api/login").then((r) => r.json()).then((j) => setConfigured(!!j.configured)).catch(() => setConfigured(null));
  }, []);

  return (
    <main className="hub-bg min-h-dvh grid place-items-center px-4">
      <form method="post" action="/api/login" className="glass-strong w-full max-w-sm rounded-2xl p-6 grid gap-4">
        <div>
          <h1 className="text-xl font-semibold">Daytrade OS</h1>
          <p className="text-sm text-violet-200/80">Enter your password to open the Signal Hub.</p>
        </div>
        {configured === false && (
          <p className="rounded-xl bg-amber-400/10 p-3 text-xs text-amber-100">
            The app is locked because APP_PASSWORD isn&apos;t set. Add it in Vercel under Settings, Environment Variables, then redeploy.
          </p>
        )}
        <input type="hidden" name="next" value={next} />
        <input name="password" type="password" autoComplete="current-password" required placeholder="Password" className="input text-base" />
        {error && <p className="text-sm text-red-300">{error}</p>}
        <button className="btn-primary">Sign in</button>
      </form>
    </main>
  );
}
