"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Signals" },
  { href: "/journal", label: "Mock trades" },
  { href: "/test", label: "Strategy test" },
];

export default function Tabs() {
  const path = usePathname();
  return (
    <nav className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-black/25 p-1 text-sm" aria-label="Sections">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`rounded-lg py-2 text-center font-medium ${path === t.href ? "bg-violet-500/40 text-white" : "text-violet-200/80"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
