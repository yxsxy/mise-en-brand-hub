"use client";
// Feature: Agents screen ("Brand doors"). One brand, many doors: the MCP server URL and the
// 3 brand files, made live from the approved brand. Copy a link and paste it into Claude,
// Cursor or any agent. A preview of agents.md shows what an agent reads.
import { useEffect, useState } from "react";
import { Icon } from "../icons";
import { PageHeader } from "../page-header";
import { OWNERS } from "@/lib/config/owners";

type Ctx = { brandId: string; brandName: string; approved: boolean };
type Call = { call_id: string; tool: string; input: string; result: string; passed: number; created_at: string };

export function AgentsScreen() {
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [origin, setOrigin] = useState("");
  const [preview, setPreview] = useState("");
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const [calls, setCalls] = useState<Call[]>([]);

  useEffect(() => {
    setOrigin(window.location.origin);
    fetch("/api/studio/context", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok || !j.context) throw new Error(j.error ?? "No brand yet. Connect a source first.");
        setCtx(j.context);
        return fetch(`/api/doors/agents.md?brand=${j.context.brandId}`, { cache: "no-store" }).then((r) => r.text());
      })
      .then(setPreview)
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    if (!ctx) return;
    const load = () =>
      fetch(`/api/agents/log?brand=${ctx.brandId}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => j.ok && setCalls(j.calls))
        .catch(() => {});
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 4000);
    return () => clearInterval(t);
  }, [ctx]);

  const q = ctx ? `?brand=${ctx.brandId}` : "";
  const mcp = `${origin}/api/mcp${q}`;
  const files = [
    { name: "agents.md", what: "Plain instructions for writing and coding agents", url: `${origin}/api/doors/agents.md${q}` },
    { name: "rules.json", what: "Every rule as data: voice, claims, words, limits, formats", url: `${origin}/api/doors/rules.json${q}` },
    { name: "llms.txt", what: "A short index that points agents to the files and the MCP server", url: `${origin}/api/doors/llms.txt${q}` },
  ];

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  }

  return (
    <section className="pane fade-in flex min-w-0 flex-1 flex-col overflow-hidden">
      <PageHeader crumbs={["Agents", ctx?.brandName ?? ""].filter(Boolean)} badge={<span className="rounded-full bg-hover px-2 py-0.5 text-xs text-mute">Live from ClickHouse</span>} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="px-4 pb-4 pt-6 sm:px-6">
          <p className="text-[13px] text-mute">Agents</p>
          <h1 className="mt-1 text-3xl font-light tracking-[-0.03em] text-sub">Use this brand in any agent</h1>
          <p className="mt-2 max-w-xl text-mute">One brand, many doors. Every agent reads the same approved rules. Change a rule in Review or Figma, and every door has it at once.</p>
        </div>
        {error && <p className="mx-6 rounded-lg bg-[#fef2f2] px-3 py-2 text-[#dc2626]">{error}</p>}
        {ctx && (
          <div className="flex flex-col gap-4 px-4 pb-8 sm:px-6">
            {!ctx.approved && <p className="rounded-lg bg-hover px-3 py-2 text-sub">This brand is not approved yet. Agents still get the draft.</p>}

            <div className="rounded-xl border border-line bg-pane p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-primary to-ai text-white">
                  <Icon name="sparkle" />
                </span>
                <p className="font-medium">MCP server</p>
              </div>
              <p className="mt-2 text-[13px] text-mute">For Claude, Cursor and any MCP client. In Claude: Settings → Connectors → Add custom connector, then paste this URL.</p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-line bg-app px-3 py-2 font-mono text-[13px]">{mcp}</code>
                <button onClick={() => copy(mcp, "mcp")} className="shrink-0 whitespace-nowrap rounded-lg bg-ink px-3.5 py-2 font-medium text-white">
                  {copied === "mcp" ? "Copied" : "Copy URL"}
                </button>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <Tool name="get_brand_context(task)" what="Gives the agent only the rules its task needs." />
                <Tool name="check_output(post)" what="Runs the Studio checks on the agent's post." />
                <Tool name="report_gap(request)" what="Files a format with no template in the Gap inbox." />
              </div>
            </div>

            <div className="rounded-xl border border-line bg-pane">
              <div className="flex items-center gap-2 border-b border-line-2 px-4 py-3 sm:px-5">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-ok" />
                </span>
                <p className="font-medium">Agent log</p>
                <span className="text-[12.5px] text-mute">Live · every MCP call</span>
              </div>
              {calls.length === 0 ? (
                <p className="px-4 py-4 text-[13px] text-mute sm:px-5">No agent calls yet. Connect the MCP URL in Claude and ask for a post.</p>
              ) : (
                calls.map((c) => (
                  <div key={c.call_id} className="fade-in flex items-start gap-3 border-b border-line-2 px-4 py-2.5 last:border-0 sm:px-5">
                    <span className={`mt-1 size-2 shrink-0 rounded-full ${Number(c.passed) ? "bg-ok" : "bg-bad"}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px]">
                        <span className="font-mono font-medium">{c.tool}</span> <span className="text-mute">· {c.result}</span>
                      </p>
                      <p className="truncate font-mono text-[11.5px] text-faint">{c.input}</p>
                    </div>
                    <span className="shrink-0 font-mono text-[11.5px] text-faint">{new Date(c.created_at.replace(" ", "T") + "Z").toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl border border-line bg-pane">
              <p className="border-b border-line-2 px-4 py-3 font-medium sm:px-5">Brand files</p>
              {files.map((f) => (
                <div key={f.name} className="flex flex-wrap items-center gap-3 border-b border-line-2 px-4 py-3 last:border-0 sm:px-5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-app text-sub">
                    <Icon name="fileText" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-[13px] font-medium">{f.name}</p>
                    <p className="text-[12.5px] text-mute">{f.what}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <a href={f.url} target="_blank" rel="noreferrer" className="rounded-lg border border-line bg-pane px-3 py-1.5 font-medium hover:bg-hover">
                      Open
                    </a>
                    <button onClick={() => copy(f.url, f.name)} className="whitespace-nowrap rounded-lg border border-line bg-pane px-3 py-1.5 font-medium hover:bg-hover">
                      {copied === f.name ? "Copied" : "Copy link"}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-line bg-pane">
              <div className="flex items-center gap-2 border-b border-line-2 px-4 py-3 sm:px-5">
                <p className="font-medium">Who owns what</p>
                <span className="text-[12.5px] text-mute">When a check fails or a template is missing, the Hub pings the owner where they work.</span>
              </div>
              {OWNERS.map((o) => (
                <div key={o.area} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-2 px-4 py-2.5 sm:px-5">
                  <span className="min-w-[180px] font-medium">{o.label}</span>
                  <span className="min-w-[140px] text-sub">{o.owner}</span>
                  <span className="font-mono text-[12.5px] text-mute">Slack {o.slack}</span>
                  <span className="ml-auto text-[12.5px] text-faint">{o.covers}</span>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-5">
                <span className="rounded-full bg-hover px-2 py-0.5 text-[12px] text-mute">Coming next</span>
                <span className="text-[13px] text-sub">Send pings with the Slack API, take requests from Slack, and write every rule change to a Notion brand changelog.</span>
              </div>
            </div>

            {preview && (
              <div className="rounded-xl border border-line bg-pane">
                <p className="border-b border-line-2 px-4 py-3 font-medium sm:px-5">What an agent reads (agents.md)</p>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap px-4 py-3 font-mono text-[12.5px] leading-relaxed text-sub sm:px-5">{preview}</pre>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Tool({ name, what }: { name: string; what: string }) {
  return (
    <div className="rounded-lg border border-line-2 bg-app px-3 py-2">
      <p className="font-mono text-[12.5px] font-medium">{name}</p>
      <p className="text-[12.5px] text-mute">{what}</p>
    </div>
  );
}
