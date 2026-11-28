"use client";
// Feature: Brand screen ("the home for the brand").
// Shows the approved brand in one place: metric cards, colors, type styles, voice and
// claims rules, logos, the 10/10 examples, and the history of every decision.
// The history comes from the ClickHouse rows: every change is a new row.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "../icons";
import { PageHeader } from "../page-header";
import { CATEGORY_LABEL, type BrandData, type Item } from "../brand-types";

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function BrandScreen() {
  const [data, setData] = useState<BrandData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [error, setError] = useState("");
  const [hello, setHello] = useState("Hello");

  useEffect(() => {
    setHello(greeting());
    fetch("/api/brand", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) throw new Error(j.error);
        setData(j.brand ? j : null);
        setState(j.brand ? "ready" : "empty");
      })
      .catch((e) => {
        setError(String(e.message ?? e));
        setState("error");
      });
  }, []);

  if (state !== "ready" || !data) {
    return (
      <section className="pane fade-in flex flex-1 flex-col">
        <PageHeader crumbs={["Brand"]} />
        <div className="grid flex-1 place-items-center p-10 text-center">
          <div className="max-w-sm">
            <h2 className="text-lg font-medium tracking-tight">
              {state === "loading" ? "Loading the brand…" : state === "error" ? "Something went wrong" : "No brand yet"}
            </h2>
            <p className="mt-1 text-mute">
              {state === "error" ? error : state === "empty" ? "Connect a source and approve the items. Your brand appears here." : "The first call can take up to 30 s."}
            </p>
            {state === "empty" && (
              <Link href="/" className="mt-4 inline-block rounded-lg bg-ink px-3.5 py-2 font-medium text-white">
                Connect a source
              </Link>
            )}
          </div>
        </div>
      </section>
    );
  }

  const { brand, items, history } = data;
  const by = (c: string) => items.filter((i) => i.category === c);
  const confirmed = items.filter((i) => i.review_state === "confirmed").length;
  const decisions = history.filter((h) => h.changed_by !== "Hub").length;
  const rules = items.filter((i) => i.rule).length;
  const examples = by("examples").filter((i) => i.meta.approved);

  return (
    <section className="pane fade-in flex min-w-0 flex-1 flex-col overflow-hidden">
      <PageHeader
        crumbs={["Brand", brand.name]}
        badge={
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-xs font-medium ${
              brand.status === "approved" ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]" : "border-[#cce9ff] bg-primary-soft text-[#0077cc]"
            }`}
          >
            <span className="size-1.5 rounded-full bg-current" />
            {brand.status === "approved" ? "Approved" : "Draft"}
          </span>
        }
        actions={
          <div className="flex gap-2">
            <Link
              href={`/review?source=${encodeURIComponent(brand.source_url)}`}
              className="rounded-lg border border-line bg-pane px-3 py-1.5 font-medium shadow-sm hover:bg-hover"
            >
              Read again
            </Link>
            <Link href="/studio" className="rounded-lg bg-ink px-3 py-1.5 font-medium text-white">
              {brand.mode === "figma" ? "Make a post" : "Make an image"}
            </Link>
          </div>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="px-4 pb-4 pt-6 sm:px-6">
          <p className="text-[13px] text-mute">
            {brand.name} · {brand.status === "approved" ? "approved" : "draft"}
          </p>
          <h1 className="mt-1 text-3xl font-light tracking-[-0.03em] text-sub">{hello}, Yusuf</h1>
        </div>

        <div className="grid grid-cols-2 gap-4 px-4 pb-4 sm:px-6 lg:grid-cols-4">
          <Metric icon="review" label="Items found" value={items.length} />
          <Metric icon="checkCircle" label="Confirmed" value={`${Math.round((confirmed / Math.max(items.length, 1)) * 100)}%`} />
          <Metric icon="fileText" label="Rules with reasons" value={rules} />
          <Metric icon="trendUp" label="Decisions by you" value={decisions} />
        </div>

        <Card title={`Colors · ${by("colors").filter((i) => i.meta.hex).length}`}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-2">
            {by("colors")
              .filter((i) => i.meta.hex)
              .map((i) => (
                <div key={i.item_id} className="overflow-hidden rounded-[10px] border border-line">
                  <div className="h-12" style={{ background: String(i.meta.hex) }} />
                  <div className="px-2.5 py-2 text-[12.5px]">
                    <div className="font-medium">{i.name}</div>
                    <div className="font-mono text-xs text-mute">{String(i.meta.hex)}</div>
                  </div>
                </div>
              ))}
          </div>
          <Rows items={by("colors").filter((i) => !i.meta.hex)} />
        </Card>

        <Card title={`Typography · ${by("typography").length}`}>
          <Rows items={by("typography")} showExample />
        </Card>
        <Card title={`Voice · ${by("voice").length}`}>
          <Rows items={by("voice")} />
        </Card>
        <Card title={`Claims · ${by("claims").length}`}>
          <Rows items={by("claims")} />
        </Card>
        <Card title={`Logos · ${by("logo").length}`}>
          <div className="flex flex-wrap gap-1.5">
            {by("logo").map((i) => (
              <span key={i.item_id} className="rounded-md border border-line px-2 py-0.5 text-[12.5px] text-sub">
                {i.name.replace("logo / ", "")}
              </span>
            ))}
          </div>
        </Card>
        <Card title={`10/10 examples · ${examples.length}`}>
          <Rows items={by("examples")} />
          <p className="mt-2 text-[12.5px] text-mute">The Studio only offers a format that has a 10/10 example. Add more in Figma to unlock them.</p>
        </Card>
        <Card title="History">
          {history.map((h, i) => (
            <div key={i} className="flex gap-4 border-t border-line-2 py-2 first:border-0">
              <span className="w-28 shrink-0 font-mono text-xs text-mute">{h.changed_at.slice(5, 16).replace(" ", " · ")}</span>
              <span className="text-sub">{h.change_note}</span>
            </div>
          ))}
          <p className="mt-2 text-[12.5px] text-mute">Each change is a new row in ClickHouse. The Hub reads the latest row.</p>
        </Card>
      </div>
    </section>
  );
}

function Metric({ icon, label, value }: { icon: IconName; label: string; value: string | number }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-pane p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-line bg-app text-sub">
        <Icon name={icon} />
      </span>
      <div>
        <div className="text-xs text-mute">{label}</div>
        <div className="text-2xl font-medium tabular-nums tracking-tight">{value}</div>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-4 pb-4 sm:px-6">
      <div className="overflow-hidden rounded-xl border border-line">
        <div className="flex min-h-[52px] items-center border-b border-line-2 px-5">
          <span className="font-medium">{title}</span>
          <span className="flex-1" />
          <span className="grid size-[30px] place-items-center rounded-lg border border-line text-ai">
            <Icon name="sparkle" />
          </span>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function Rows({ items, showExample }: { items: Item[]; showExample?: boolean }) {
  if (!items.length) return null;
  return (
    <div className="mt-1">
      {items.map((i) => (
        <div key={i.item_id} className="flex flex-col gap-0.5 border-t border-line-2 py-2.5 first:border-0 sm:flex-row sm:gap-4">
          <span className="w-44 shrink-0 font-medium">{i.name}</span>
          <span className="min-w-0 text-sub">
            {i.value}
            {showExample && i.example ? <span className="block text-mute">“{i.example}”</span> : null}
            {i.reason ? <span className="block text-[12.5px] text-mute">Why: {i.reason}</span> : null}
          </span>
          {i.review_state !== "confirmed" && <span className="shrink-0 text-xs text-amber-700 sm:ml-auto">{CATEGORY_LABEL[i.category]} · not confirmed</span>}
        </div>
      ))}
    </div>
  );
}
