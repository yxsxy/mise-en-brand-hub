"use client";
// Feature: Quality screen. Every post and every check run from ClickHouse: the average
// score, a bar per post (checks passed in blue, failed in red), and the failed checks.
// Tab 2, "Without / With": the same request with and without the Hub (see compare.tsx).
// Tab 3, "Gaps": requests for formats with no template (see gaps.tsx).
import { useEffect, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "../icons";
import { PageHeader } from "../page-header";
import { CompareTab } from "./compare";
import { GapsTab } from "./gaps";

type Run = { output_id: string; request_id: string; created_at: string; score: number; failed: string[]; total: number };
type PostRow = { request_id: string; title: string; status: string; score: number };

export function QualityScreen() {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"all" | "compare" | "gaps">("all");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "compare" || t === "gaps") setTab(t);
  }, []);

  useEffect(() => {
    fetch("/api/quality", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) throw new Error(j.error);
        setRuns(j.runs);
        setPosts(j.posts);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  const titles = new Map(posts.map((p) => [p.request_id, p.title]));
  const list = runs ?? [];
  const avg = list.length ? Math.round(list.reduce((a, r) => a + Number(r.score), 0) / list.length) : null;
  const firstTry = list.filter((r) => Number(r.score) === 100).length;
  const exported = posts.filter((p) => p.status === "exported").length;
  const chart = [...list].reverse().slice(-24);

  return (
    <section className="pane fade-in flex min-w-0 flex-1 flex-col overflow-hidden">
      <PageHeader crumbs={["Quality"]} badge={<span className="rounded-full bg-hover px-2 py-0.5 text-xs text-mute">Stored in ClickHouse</span>} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="px-4 pb-4 pt-6 sm:px-6">
          <p className="text-[13px] text-mute">Quality</p>
          <h1 className="mt-1 text-3xl font-light tracking-[-0.03em] text-sub">Every post, checked</h1>
          <div className="mt-4 flex gap-1.5" role="tablist">
            {([["all", "All posts"], ["compare", "Without / With"], ["gaps", "Gaps"]] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-full border px-3 py-1 text-[13px] ${tab === id ? "border-ink bg-ink text-white" : "border-line bg-pane text-sub hover:bg-hover"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {tab === "compare" ? <CompareTab /> : tab === "gaps" ? <GapsTab /> : <>
        {error && <p className="mx-6 rounded-lg bg-[#fef2f2] px-3 py-2 text-[#dc2626]">{error}</p>}
        {runs === null && !error ? (
          <p className="px-6 text-mute">Loading…</p>
        ) : list.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <h2 className="text-lg font-medium">No posts yet</h2>
            <p className="mt-1 text-mute">Make a post in the Studio. Every check run appears here.</p>
            <Link href="/studio?new=1" className="mt-4 inline-block rounded-lg bg-ink px-3.5 py-2 font-medium text-white">
              Make a post
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 px-4 pb-4 sm:px-6 lg:grid-cols-4">
              <Metric icon="trendUp" label="Average score" value={avg ?? "–"} />
              <Metric icon="review" label="Check runs" value={list.length} />
              <Metric icon="checkCircle" label="Runs with all checks passed" value={firstTry} />
              <Metric icon="image" label="Posts exported" value={exported} />
            </div>
            <div className="px-4 pb-4 sm:px-6">
              <div className="rounded-xl border border-line p-5">
                <p className="mb-3 font-medium">Checks per run</p>
                <div className="flex h-40 items-end gap-2 border-b border-line-2">
                  {chart.map((r) => {
                    const pass = Number(r.total) - r.failed.length;
                    return (
                      <div key={r.output_id} title={`${titles.get(r.request_id) ?? ""}: ${r.score}`} className="flex h-full max-w-7 flex-1 flex-col-reverse overflow-hidden rounded-t">
                        <i style={{ flex: pass, background: "var(--color-primary)" }} />
                        <i style={{ flex: r.failed.length, background: "var(--color-bad)" }} />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex gap-4 text-xs text-mute">
                  <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-primary" />Checks passed</span>
                  <span className="flex items-center gap-1.5"><i className="size-2 rounded-sm bg-bad" />Checks failed</span>
                </div>
              </div>
            </div>
            <div className="px-4 pb-6 sm:px-6">
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-left">
                  <thead className="text-[13px] text-mute">
                    <tr><th className="px-5 py-2.5 font-normal">Time</th><th className="px-5 py-2.5 font-normal">Post</th><th className="px-5 py-2.5 font-normal">Score</th><th className="px-5 py-2.5 font-normal">Failed checks</th></tr>
                  </thead>
                  <tbody>
                    {list.map((r) => (
                      <tr key={r.output_id} className="border-t border-line-2">
                        <td className="whitespace-nowrap px-5 py-2.5 font-mono text-xs text-mute">{r.created_at.slice(5, 16)}</td>
                        <td className="px-5 py-2.5"><Link href={`/studio?post=${r.request_id}`} className="hover:underline">{titles.get(r.request_id) ?? "Post"}</Link></td>
                        <td className={`px-5 py-2.5 font-medium ${Number(r.score) === 100 ? "text-ok" : "text-bad"}`}>{r.score}</td>
                        <td className="px-5 py-2.5 text-sub">{r.failed.length ? r.failed.join(", ") : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
        </>}
      </div>
    </section>
  );
}

function Metric({ icon, label, value }: { icon: IconName; label: string; value: string | number }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-pane p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-line bg-app text-sub"><Icon name={icon} /></span>
      <div><div className="text-xs text-mute">{label}</div><div className="text-2xl font-medium tabular-nums tracking-tight">{value}</div></div>
    </div>
  );
}
