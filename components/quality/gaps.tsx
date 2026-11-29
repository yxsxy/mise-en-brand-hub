"use client";
// Feature: Gap inbox tab on the Quality page. Every request for a format with no template,
// from the Studio or from an outside agent (MCP report_gap), with its text draft. A designer
// marks a gap done after adding the template and a 10/10 example in Figma.
import { useEffect, useState } from "react";
import { PingOwner } from "../ping-owner";

type Gap = { gap_id: string; request: string; format: string; source: string; draft: string; status: string; changed_at: string };

export function GapsTab() {
  const [gaps, setGaps] = useState<Gap[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string>("");
  const [brand, setBrand] = useState("The brand");

  const load = () =>
    fetch("/api/gaps", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) throw new Error(j.error);
        setGaps(j.gaps);
        if (j.brand) setBrand(j.brand);
      })
      .catch((e) => setError(String(e.message ?? e)));

  useEffect(() => {
    load();
  }, []);

  async function mark(g: Gap) {
    const status = g.status === "open" ? "done" : "open";
    setGaps((list) => (list ?? []).map((x) => (x.gap_id === g.gap_id ? { ...x, status } : x)));
    await fetch("/api/gaps", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gapId: g.gap_id, status }) }).catch(() => {});
    window.dispatchEvent(new Event("hub:refresh"));
  }

  const list = gaps ?? [];
  const openN = list.filter((g) => g.status === "open").length;

  return (
    <div className="px-4 pb-8 sm:px-6">
      <div className="rounded-xl border border-line p-4 sm:p-5">
        <p className="font-medium">Gap inbox</p>
        <p className="mt-1 text-[13px] text-mute">
          A request for a format with no template still gets a text draft. The request lands here, from the Studio or from any agent through MCP. Add the template and a 10/10 example in Figma, then mark it done.
        </p>
        {gaps && <p className="mt-2 text-[13px] text-sub">{openN} open · {list.length - openN} done</p>}
      </div>
      {error && <p className="mt-3 rounded-lg bg-[#fef2f2] px-3 py-2 text-[#dc2626]">{error}</p>}
      {gaps === null && !error && <p className="mt-3 text-mute">Loading…</p>}
      {gaps && list.length === 0 && <p className="mt-6 text-center text-mute">No gaps yet. In the Studio, ask for a format with no template, for example &quot;LinkedIn carousel about laundry&quot;.</p>}
      <div className="mt-3 flex flex-col gap-2">
        {list.map((g) => (
          <div key={g.gap_id} className={`rounded-xl border border-line bg-pane p-4 ${g.status === "done" ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{g.format}</span>
              <span className="rounded-full bg-hover px-2 py-0.5 text-[12px] text-mute">{g.source === "agent" ? "From an agent (MCP)" : "From the Studio"}</span>
              <span className="font-mono text-[12px] text-faint">{g.changed_at.slice(5, 16)}</span>
              <span className="flex-1" />
              <button onClick={() => mark(g)} className="whitespace-nowrap rounded-lg border border-line bg-pane px-2.5 py-1 text-[13px] font-medium hover:bg-hover">
                {g.status === "open" ? "Mark done" : "Open again"}
              </button>
            </div>
            <p className="mt-1 text-[13px] text-sub">&ldquo;{g.request}&rdquo;</p>
            {g.draft && (
              <button onClick={() => setOpen(open === g.gap_id ? "" : g.gap_id)} className="mt-2 text-[13px] text-primary">
                {open === g.gap_id ? "Hide the draft" : "Show the draft"}
              </button>
            )}
            {open === g.gap_id && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-app px-3 py-2 text-[13px] text-sub">{g.draft}</p>}
            {g.status === "open" && (
              <PingOwner
                area="formats"
                brand={brand}
                title={`no template for "${g.format}".`}
                detail={`Request: "${g.request}". A text draft is ready. Please add the template and a 10/10 example in Figma.`}
                link={typeof window !== "undefined" ? `${window.location.origin}/quality?tab=gaps` : "/quality?tab=gaps"}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
