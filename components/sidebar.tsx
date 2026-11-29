"use client";
// Feature: sidebar (the Hub shell, pattern from Ramp Glass).
// One sidebar holds everything: New post, the nav, "Needs you" and "Recents".
// The selected nav item is a white chip with a blue icon tile.
// "Needs you" and "Recents" come from /api/sidebar and refresh after every review
// action (the "hub:refresh" event).

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Sources", icon: "sources" },
  { href: "/review", label: "Review", icon: "review" },
  { href: "/brand", label: "Brand", icon: "brand" },
  { href: "/studio", label: "Studio", icon: "studio" },
  { href: "/quality", label: "Quality", icon: "quality" },
  { href: "/agents", label: "Agents", icon: "sparkle" },
];

export type NeedsItem = { title: string; sub: string; href: string; kind: "next" | "warn" };
export type RecentItem = { title: string; href: string; score?: number };

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const [needs, setNeeds] = useState<NeedsItem[]>([]);
  const [recents, setRecents] = useState<RecentItem[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [brands, setBrands] = useState<{ id: string; name: string; mode: string }[]>([]);
  // Wake the database before a demo: ClickHouse sleeps after 15 minutes.
  const [wake, setWake] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [wakeMs, setWakeMs] = useState(0);
  async function wakeDb() {
    setWake("busy");
    try {
      const j = await fetch("/api/wake", { method: "POST" }).then((r) => r.json());
      if (!j.ok) throw new Error(j.error);
      setWakeMs(j.ms);
      setWake("done");
    } catch {
      setWake("error");
    }
  }
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/sidebar", { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => {
          if (!alive || !j.ok) return;
          setNeeds(j.needs);
          setRecents(j.recents);
          setOpenCount(j.openCount);
        })
        .catch(() => {});
    load();
    fetch("/api/brands", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!alive || !j.ok) return;
        setBrands(j.brands);
        setCurrent(j.current);
      })
      .catch(() => {});
    window.addEventListener("hub:refresh", load);
    return () => {
      alive = false;
      window.removeEventListener("hub:refresh", load);
    };
  }, [path]);
  const isOn = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <nav aria-label="Main" onClick={(e) => (e.target as HTMLElement).closest("a") && onNavigate?.()} className="flex h-full flex-col gap-px overflow-y-auto border-r border-line bg-app px-3 py-4">
      <div className="mb-3 flex items-center gap-2 px-1.5">
        <img src="/logo.svg" alt="" width={24} height={24} />
        <span className="text-[15px] font-semibold tracking-tight">Mise en Brand</span>
        <span className="flex-1" />
        <button className="grid size-8 place-items-center rounded-lg text-sub hover:bg-hover" aria-label="Search">
          <Icon name="search" />
        </button>
      </div>

      <Link
        href="/studio?new=1"
        className="chip-on mb-2.5 flex items-center justify-center gap-2 rounded-[10px] px-2.5 py-2 font-medium hover:bg-hover"
      >
        <Icon name="newPost" />
        New post
      </Link>

      {NAV.map((item) => {
        const on = isOn(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={on ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-lg border px-2 py-1.5 ${
              on ? "chip-on font-medium text-ink" : "border-transparent text-sub hover:bg-hover hover:text-ink"
            }`}
          >
            <span
              className={`grid size-[22px] place-items-center rounded-md ${
                on ? "bg-primary-soft text-primary shadow-[inset_0_0_0_1px_rgba(0,153,255,.18)]" : "text-mute"
              }`}
            >
              <Icon name={item.icon} />
            </span>
            {item.label}
            {item.href === "/review" && openCount > 0 && <span className="ml-auto text-xs text-mute">{openCount}</span>}
          </Link>
        );
      })}

      <p className="px-2 pb-1.5 pt-4 text-xs font-medium text-faint">Needs you</p>
      {needs.length === 0 ? (
        <p className="px-2 py-1 text-[13px] text-faint">Nothing needs you.</p>
      ) : (
        needs.map((n, i) => (
          <Link key={i} href={n.href} className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-hover">
            <span className={`mt-0.5 ${n.kind === "next" ? "text-ai" : "text-amber-600"}`}>
              <Icon name={n.kind === "next" ? "sparkle" : "warning"} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-ink">{n.title}</span>
              <span className="block truncate text-xs text-faint">{n.sub}</span>
            </span>
          </Link>
        ))
      )}

      <p className="px-2 pb-1.5 pt-4 text-xs font-medium text-faint">Recents</p>
      {recents.length === 0 ? (
        <p className="px-2 py-1 text-[13px] text-faint">No posts yet.</p>
      ) : (
        recents.map((r, i) => (
          <Link key={i} href={r.href} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-hover">
            <span className="min-w-0 flex-1 truncate text-ink">{r.title}</span>
            {r.score !== undefined && (
              <span className={`text-xs font-medium ${r.score < 100 ? "text-bad" : "text-ok"}`}>{r.score}</span>
            )}
          </Link>
        ))
      )}

      <div className="flex-1" />

      <button className="mb-0.5 mt-2 flex items-center justify-center gap-2 rounded-xl border border-line bg-pane px-2.5 py-2.5 font-medium text-ai hover:bg-ai-soft">
        <Icon name="sparkle" />
        Ask anything
      </button>
      <button onClick={wakeDb} disabled={wake === "busy"} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sub hover:bg-hover">
        <Icon name="pulse" />
        {wake === "busy" ? "Waking the database…" : wake === "done" ? `Database awake · ${(wakeMs / 1000).toFixed(1)} s` : wake === "error" ? "Still waking. Tap again" : "Wake the database"}
      </button>
      <span className="flex cursor-not-allowed items-center gap-2.5 px-2 py-1.5 text-mute" aria-disabled="true">
        <Icon name="invite" />
        Invite team
        <span className="ml-auto rounded-full bg-hover px-2 py-0.5 text-xs">Soon</span>
      </span>
      <div className="mt-1.5 flex items-center gap-2.5 border-t border-line px-2 pt-3">
        <span className="grid size-7 place-items-center rounded-full bg-hover text-xs">Y</span>
        <span className="min-w-0 flex-1 leading-tight">
          Yusuf
          {brands.length > 1 ? (
            <select
              aria-label="Current brand"
              value={current ?? ""}
              onChange={async (e) => {
                await fetch("/api/brands", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brandId: e.target.value }) });
                window.location.href = "/brand";
              }}
              className="block w-full max-w-full truncate bg-transparent text-xs text-mute outline-none"
            >
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} · {b.mode === "figma" ? "Figma" : "website"}
                </option>
              ))}
            </select>
          ) : (
            <span className="block truncate text-xs text-mute">{brands[0]?.name ?? "No brand yet"}</span>
          )}
        </span>
        <a href="/api/health" className="grid size-7 place-items-center rounded-md text-mute hover:bg-hover" title="System status">
          <Icon name="pulse" />
        </a>
      </div>
    </nav>
  );
}
