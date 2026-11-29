"use client";
// Feature: Studio screen.
// Flow (guardrails from Figma):
//   1. "What should we make?" lists the pillars. Only pillars with a 10/10 example in Figma
//      can be picked. The others are greyed out with the reason.
//   2. "Which version?" offers the post/frame variants: Base, Raised, Ink.
//   3. The agent writes the whole post inside the Figma limits, runs the checks, fixes what
//      it can once, and shows the post. You can type an optional brief before step 2.
//   4. You ask for changes in the chat. Every change is checked again.
//   5. Export PNG works only when every check passes.
// The post opens in a closable panel on wide screens and inline on phones.

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon } from "../icons";
import { PageHeader } from "../page-header";
import { Post } from "./post";
import { TemplatesScreen } from "../templates/templates-screen";
import { runChecks, scoreOf, type Check } from "@/lib/studio/checks";
import { BACKGROUNDS, LAYOUT_LABEL, type Background, type Format, type Slots, type StudioContext } from "@/lib/studio/spec";

type Msg = { role: "agent" | "user"; text: string; chips?: string[]; took?: number };
type Step = "loading" | "pick" | "version" | "working" | "ready" | "error";

const PILLAR_ICON: Record<string, "checkCircle" | "trendUp" | "fileText"> = { "How it works": "checkCircle", "Time back": "trendUp", "Home tips": "fileText" };

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!json.ok) throw new Error(json.error ?? "Something went wrong.");
  return json;
}

const img = (id?: string, format: "svg" | "png" = "svg") => (id ? `/api/figma/image?id=${encodeURIComponent(id)}&format=${format}` : undefined);

export function StudioScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const [ctx, setCtx] = useState<StudioContext | null>(null);
  const [step, setStep] = useState<Step>("loading");
  const [error, setError] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [format, setFormat] = useState<Format | null>(null);
  const [bg, setBg] = useState<Background>("Base");
  const [brief, setBrief] = useState("");
  const [slots, setSlots] = useState<Slots | null>(null);
  const [checks, setChecks] = useState<Check[]>([]);
  const [requestId, setRequestId] = useState<string | undefined>();
  const [title, setTitle] = useState("New post");
  const [text, setText] = useState("");
  const [tab, setTab] = useState<"preview" | "checks">("preview");
  const [panelOpen, setPanelOpen] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState("");
  const exportRef = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const say = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(""), 2800);
  };
  const add = (m: Msg) => setMsgs((x) => [...x, m]);

  const reset = useCallback(() => {
    setMsgs([]);
    setFormat(null);
    setSlots(null);
    setChecks([]);
    setRequestId(undefined);
    setTitle("New post");
    setBrief("");
    setBg("Base");
    setPanelOpen(true);
    setStep("pick");
  }, []);

  useEffect(() => {
    fetch("/api/studio/context", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) throw new Error(j.error);
        if (!j.context) throw new Error("No brand yet. Connect a source and approve it first.");
        setCtx(j.context);
        setStep("pick");
      })
      .catch((e) => {
        setError(String(e.message ?? e));
        setStep("error");
      });
  }, []);

  const postId = params.get("post");
  const isNew = params.get("new");
  useEffect(() => {
    if (!ctx) return;
    if (isNew) {
      reset();
      router.replace("/studio");
      return;
    }
    if (!postId) return;
    fetch(`/api/studio/post?id=${encodeURIComponent(postId)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok) throw new Error(j.error);
        const f = ctx.formats.find((x) => x.layout === j.post.layout) ?? null;
        setFormat(f);
        setBg(j.post.background);
        setSlots(j.post.slots);
        setChecks(runChecks(j.post.slots, j.post.background, ctx.limits));
        setRequestId(j.post.requestId);
        setTitle(j.post.title);
        setMsgs([{ role: "agent", text: `Opened "${j.post.title}". Ask for a change, or export it.` }]);
        setStep("ready");
      })
      .catch((e) => say(String(e.message ?? e)));
  }, [ctx, postId, isNew, reset, router]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [msgs, step]);

  // Gap loop: a format with no template still gets a text draft in the brand voice. The
  // request goes into the Gap inbox (Quality → Gaps) so a designer can add the template.
  const [gapBusy, setGapBusy] = useState(false);
  async function gap(request: string) {
    if (gapBusy) return;
    setGapBusy(true);
    add({ role: "user", text: request });
    add({ role: "agent", text: "There is no template for this yet. I write a text draft in the brand voice and tell a designer…" });
    const t0 = performance.now();
    try {
      const res = await fetch("/api/gaps", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request }) });
      const j = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!j.ok) throw new Error(j.error);
      add({
        role: "agent",
        text: `Draft (no template, ${j.gap.format}):\n\n${j.gap.draft}\n\nI added "${j.gap.format}" to the Gap inbox. When a designer adds a template and a 10/10 example in Figma, it shows up here as a format.`,
        took: (performance.now() - t0) / 1000,
      });
      window.dispatchEvent(new Event("hub:refresh"));
    } catch (e) {
      add({ role: "agent", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setGapBusy(false);
    }
  }

  function pick(f: Format) {
    if (!f.available) {
      const layout = LAYOUT_LABEL[f.layout] ?? f.layout;
      return gap(layout ? `${f.pillar} post (${layout})` : `${f.pillar} post`);
    }
    setFormat(f);
    add({ role: "user", text: f.pillar });
    add({ role: "agent", text: `${f.pillar} uses ${LAYOUT_LABEL[f.layout] ?? f.layout}. Which version? You can also type what the post is about first.` });
    setStep("version");
  }

  async function draft(background: Background, instruction?: string) {
    if (!format || !ctx) return;
    setStep("working");
    const t0 = Date.now();
    try {
      const res = await post("/api/studio/draft", {
        layout: format.layout,
        pillar: format.pillar,
        background,
        brief: brief || undefined,
        current: instruction ? slots : undefined,
        instruction,
        requestId,
      });
      setSlots(res.slots);
      setChecks(res.checks);
      setRequestId(res.requestId);
      setTitle(res.title);
      setPanelOpen(true);
      const failed = res.checks.filter((c: Check) => !c.pass);
      const parts = [
        res.why,
        `${LAYOUT_LABEL[format.layout]} on ${background}. ${res.checks.length - failed.length} of ${res.checks.length} checks pass.`,
        res.autoFixed ? `I fixed ${res.autoFixed} issue${res.autoFixed > 1 ? "s" : ""} before showing you.` : "",
        failed.length ? `Still failing: ${failed.map((c: Check) => c.name).join(", ")}. Ask me to fix it, or change it yourself.` : "You can export it, or ask for a change.",
      ].filter(Boolean);
      add({
        role: "agent",
        text: parts.join("\n"),
        took: (Date.now() - t0) / 1000,
        chips: format.layout === "layout/checklist" ? ["Shorter body", "Another sticker", "Use 4 items"] : ["Another headline", "Shorter answer", "Another highlight"],
      });
      setStep("ready");
      window.dispatchEvent(new Event("hub:refresh"));
    } catch (e) {
      add({ role: "agent", text: `I could not write the post: ${e instanceof Error ? e.message : String(e)}` });
      setStep(slots ? "ready" : "version");
    }
  }

  function chooseBg(b: Background) {
    setBg(b);
    if (step === "version") {
      add({ role: "user", text: `${b} background${brief ? ` · ${brief}` : ""}` });
      void draft(b);
    } else if (slots && ctx) {
      setChecks(runChecks(slots, b, ctx.limits));
      add({ role: "agent", text: `Switched to the ${b} background. Checks ran again.` });
    }
  }

  function send(value: string) {
    const v = value.trim();
    if (!v) return;
    setText("");
    if (step === "pick") {
      const f = ctx?.formats.find((x) => x.available && v.toLowerCase().includes(x.pillar.toLowerCase()));
      if (f) return pick(f);
      return gap(v);
    }
    if (step === "version") {
      setBrief(v);
      add({ role: "user", text: v });
      add({ role: "agent", text: "Got it. Now pick a version." });
      return;
    }
    if (step === "ready") {
      add({ role: "user", text: v });
      void draft(bg, v);
    }
  }

  async function exportPng() {
    if (!exportRef.current || !slots) return;
    setExporting(true);
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(exportRef.current, { width: 1080, height: 1350, pixelRatio: 1, cacheBust: true });
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "post"}.png`;
      a.click();
      if (requestId) await post("/api/studio/export", { requestId });
      window.dispatchEvent(new Event("hub:refresh"));
      say("Exported a 1080 × 1350 PNG.");
    } catch (e) {
      say(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExporting(false);
    }
  }

  const passed = checks.filter((c) => c.pass).length;
  const canExport = checks.length > 0 && passed === checks.length;
  const assets = { logo: img(ctx?.assets.logo), logoReversed: img(ctx?.assets.logoReversed), object: img(ctx?.assets.object, "png") };

  if (step === "loading" || step === "error") {
    return (
      <section className="pane fade-in flex flex-1 flex-col">
        <PageHeader crumbs={["Studio", "New post"]} />
        <div className="grid flex-1 place-items-center p-10 text-center">
          <div className="max-w-sm">
            <h2 className="text-lg font-medium tracking-tight">{step === "loading" ? "Loading the Studio…" : "The Studio needs a brand"}</h2>
            <p className="mt-1 text-mute">{step === "loading" ? "The first call can take up to 30 s." : error}</p>
            {step === "error" && (
              <a href="/" className="mt-4 inline-block rounded-lg bg-ink px-3.5 py-2 font-medium text-white">
                Connect a source
              </a>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (ctx?.mode === "website") return <TemplatesScreen />;

  const panel = slots ? (
    <PostPanel
      title={title}
      slots={slots}
      bg={bg}
      assets={assets}
      checks={checks}
      tab={tab}
      setTab={setTab}
      canExport={canExport}
      exporting={exporting}
      onExport={exportPng}
      onClose={() => setPanelOpen(false)}
      backgrounds={ctx!.backgrounds}
      onBg={chooseBg}
    />
  ) : null;

  return (
    <>
      <section className="pane fade-in flex min-w-0 flex-1 flex-col overflow-hidden">
        <PageHeader
          crumbs={["Studio", title]}
          badge={<span className="hidden rounded-full bg-hover px-2 py-0.5 text-xs text-mute sm:inline">Instagram · 1080 × 1350</span>}
          actions={
            slots && !panelOpen ? (
              <button onClick={() => setPanelOpen(true)} className="hidden items-center gap-1.5 rounded-lg border border-line bg-pane px-3 py-1.5 font-medium shadow-sm xl:flex">
                <Icon name="image" /> Open post
              </button>
            ) : null
          }
        />
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex max-w-[720px] flex-col gap-4 px-4 py-5 sm:px-6">
            {step === "pick" && msgs.length === 0 && (
              <div className="pt-[8vh] text-center">
                <h2 className="mb-5 text-3xl font-medium tracking-[-0.03em]">What should we make?</h2>
                <div className="mx-auto flex max-w-[520px] flex-col gap-0.5 text-left">
                  {ctx!.formats.map((f) => (
                    <button
                      key={f.pillar + f.layout}
                      onClick={() => pick(f)}
                      disabled={gapBusy}
                      className={`flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-left hover:bg-hover ${f.available ? "" : "opacity-50"}`}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-[9px] border border-line bg-pane text-sub">
                        <Icon name={PILLAR_ICON[f.pillar] ?? "fileText"} />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-medium">
                          {f.pillar} <span className="font-normal text-mute">· {LAYOUT_LABEL[f.layout] ?? f.layout}</span>
                        </span>
                        <span className="block text-[13px] text-mute">{f.available ? `Based on your 10/10 ${f.pillar} example` : `${f.reason} Tap for a draft and a request to a designer.`}</span>
                      </span>
                    </button>
                  ))}
                </div>
                {!ctx!.approved && <p className="mt-5 text-[13px] text-faint">Tip: approve the brand first. Then every post uses your confirmed rules.</p>}
              </div>
            )}

            {msgs.map((m, i) => (
              <div key={i} className={`fade-in whitespace-pre-wrap ${m.role === "user" ? "rounded-xl border border-line bg-pane px-3.5 py-2.5" : ""}`}>
                {m.text}
                {m.took !== undefined && <span className="mt-1.5 block text-xs text-faint">Worked for {m.took.toFixed(1)} s</span>}
                {m.chips && i === msgs.length - 1 && step === "ready" && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {m.chips.map((c) => (
                      <button key={c} onClick={() => send(c)} className="rounded-[9px] border border-line bg-pane px-2.5 py-1.5 text-[13px] hover:bg-hover">
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {step === "version" && (
              <div className="grid grid-cols-3 gap-2">
                {ctx!.backgrounds.map((b) => (
                  <button key={b} onClick={() => chooseBg(b)} className="rounded-xl border border-line bg-pane p-2 text-left hover:bg-hover">
                    <span className="block aspect-[4/5] rounded-lg border border-line" style={{ background: BACKGROUNDS[b].bg }}>
                      <span className="block p-2 text-[11px] font-medium" style={{ color: BACKGROUNDS[b].text }}>
                        Aa
                      </span>
                    </span>
                    <span className="mt-1.5 block font-medium">{b}</span>
                    <span className="block text-xs text-mute">{BACKGROUNDS[b].hint}</span>
                  </button>
                ))}
              </div>
            )}

            {step === "working" && (
              <div className="flex flex-col gap-1.5 text-mute">
                {["Read the 10/10 example and the brand rules", "Write every slot inside the Figma limits", "Run the checks and fix what fails"].map((s) => (
                  <span key={s} className="flex items-center gap-2.5">
                    <span className="size-4 animate-spin rounded-full border-[1.5px] border-ink border-t-transparent" />
                    {s}
                  </span>
                ))}
              </div>
            )}

            {slots && <div className="xl:hidden">{panel}</div>}
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
          className="mx-auto mb-4 w-[calc(100%-24px)] max-w-[720px] rounded-2xl border border-line bg-pane px-3 py-2.5 shadow-sm"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send(text);
              }
            }}
            rows={2}
            placeholder={
              step === "ready" ? "Ask for a change, for example: a shorter body" : step === "version" ? "Optional: what is the post about?" : "Pick a format, or ask for one we have no template for yet"
            }
            className="w-full resize-none bg-transparent text-base outline-none sm:text-sm"
            aria-label="Message"
          />
          <div className="flex items-center gap-2 text-xs text-faint">
            <span className="flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-sub">
              <Icon name="instagram" size={14} /> Instagram post
            </span>
            <span className="hidden sm:inline">⌘↵ to send</span>
            <span className="flex-1" />
            <button disabled={step === "working"} className="grid size-8 place-items-center rounded-full bg-ink text-white disabled:opacity-40" aria-label="Send">
              <Icon name="arrowUp" />
            </button>
          </div>
        </form>
      </section>

      {slots && panelOpen && <aside className="pane hidden w-[min(520px,40vw)] shrink-0 flex-col overflow-hidden xl:flex">{panel}</aside>}

      {slots && (
        <div aria-hidden="true" style={{ position: "fixed", left: -20000, top: 0, pointerEvents: "none" }}>
          <Post ref={exportRef} slots={slots} background={bg} {...assets} />
        </div>
      )}

      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-ink px-4 py-2.5 text-white shadow-lg">
          {toast}
        </div>
      )}
    </>
  );
}

function PostPanel(p: {
  title: string;
  slots: Slots;
  bg: Background;
  assets: { logo?: string; logoReversed?: string; object?: string };
  checks: Check[];
  tab: "preview" | "checks";
  setTab: (t: "preview" | "checks") => void;
  canExport: boolean;
  exporting: boolean;
  onExport: () => void;
  onClose: () => void;
  backgrounds: Background[];
  onBg: (b: Background) => void;
}) {
  const passed = p.checks.filter((c) => c.pass).length;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-pane xl:rounded-none xl:border-0">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <span className="flex min-w-0 max-w-[260px] items-center gap-2 rounded-lg border border-line bg-app py-1 pl-2.5 pr-1 font-medium">
          <Icon name="image" />
          <span className="truncate">{p.title}</span>
          <button onClick={p.onClose} className="hidden size-6 place-items-center rounded-md text-mute hover:bg-hover xl:grid" aria-label="Close post">
            <Icon name="x" size={13} />
          </button>
        </span>
        <span className="flex-1" />
        <button onClick={p.onExport} disabled={!p.canExport || p.exporting} className="shrink-0 whitespace-nowrap rounded-lg bg-ink px-3 py-1.5 font-medium text-white disabled:opacity-35" title={p.canExport ? "" : "Every check must pass first"}>
          {p.exporting ? "Exporting…" : "Export PNG"}
        </button>
      </div>
      <div className="flex items-center gap-5 border-b border-line px-5">
        {(["preview", "checks"] as const).map((t) => (
          <button key={t} onClick={() => p.setTab(t)} className={`h-11 border-b-2 font-medium ${p.tab === t ? "border-primary text-ink" : "border-transparent text-mute"}`}>
            {t === "preview" ? "Preview" : `Checks ${passed}/${p.checks.length}`}
          </button>
        ))}
        <span className="flex-1" />
        <div className="flex gap-1">
          {p.backgrounds.map((b) => (
            <button key={b} onClick={() => p.onBg(b)} title={`${b} background`} aria-label={`${b} background`} className={`size-6 rounded-full border ${p.bg === b ? "ring-2 ring-primary ring-offset-1" : ""}`} style={{ background: BACKGROUNDS[b].bg, borderColor: "#e5e5e5" }} />
          ))}
        </div>
      </div>
      {p.tab === "preview" ? (
        <div className="min-h-0 flex-1 overflow-y-auto bg-app p-4">
          <Scaled>
            <Post slots={p.slots} background={p.bg} {...p.assets} />
          </Scaled>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto py-2">
          <div className="flex items-baseline gap-2.5 px-5 pb-3 pt-2">
            <b className="text-3xl font-medium tracking-tight">{scoreOf(p.checks)}</b>
            <span className="text-mute">
              quality score · {passed} of {p.checks.length} checks pass
            </span>
          </div>
          {p.checks.map((c) => (
            <div key={c.id + c.name} className="flex items-start gap-3 px-5 py-2.5">
              <span className={`mt-0.5 grid size-[17px] shrink-0 place-items-center rounded-full text-[10px] font-bold text-white ${c.pass ? "bg-ok" : "bg-bad"}`}>{c.pass ? "✓" : "!"}</span>
              <span>
                <span className="block font-medium">{c.name}</span>
                <span className="block text-[13px] text-mute">{c.detail}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Scaled({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / 1080));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="relative mx-auto w-full max-w-[480px] overflow-hidden rounded-md shadow-[0_1px_2px_rgba(0,0,0,.05),0_12px_32px_rgba(0,0,0,.08)]" style={{ aspectRatio: "1080 / 1350" }}>
      <div style={{ position: "absolute", left: 0, top: 0, transform: `scale(${scale})`, transformOrigin: "0 0" }}>{children}</div>
    </div>
  );
}
