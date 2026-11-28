"use client";
// Feature: Review screen.
// 1. If a source link is given, it reads the source and shows the reading steps.
// 2. It lists every item by category, with its source label (explicit, inferred, confirmed).
// 3. Each item has Correct, Wrong and Edit. Wrong asks Gemini for a fix that the person
//    can edit. Every action is saved as a new row in ClickHouse.
// 4. "Needs your call" lists the decisions only a person can make.
// 5. "Approve brand" works when every item is confirmed.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon } from "../icons";
import { PageHeader } from "../page-header";
import { CATEGORY_LABEL, type Item, type BrandData } from "../brand-types";

type Phase = "loading" | "reading" | "ready" | "empty" | "error";

const WEB_STEPS = [
  "Crawl the page with Tavily",
  "Read the HTML and CSS for colors and fonts",
  "Look for the logo",
  "Draft headline, short lines and facts with Gemini",
  "Draft voice rules with Gemini",
  "Mark one-time colors as questions",
];

const READ_STEPS = [
  "Open the Figma file",
  'Read "Swatch /" frames for colors',
  'Read "Sample /" labels for type styles',
  'Read "logo /" components',
  "Read voice, claims and rules",
  "Read components, limits and variants",
  "Find gaps and 10/10 examples",
];

export function notifyHub() {
  window.dispatchEvent(new Event("hub:refresh"));
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!json.ok) throw new Error(json.error ?? "Something went wrong.");
  return json;
}

export function ReviewScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const source = params.get("source");
  const focus = params.get("item");
  const [phase, setPhase] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [data, setData] = useState<BrandData | null>(null);
  const [cat, setCat] = useState("all");
  const [sel, setSel] = useState<string | null>(focus);
  const [step, setStep] = useState(0);
  const [took, setTook] = useState<number | null>(null);
  const [cachedNote, setCachedNote] = useState(false);
  const [toast, setToast] = useState("");
  const isWeb = Boolean(source && !/figma\.com/.test(source));
  const steps = isWeb ? WEB_STEPS : READ_STEPS;
  const started = useRef(false);

  const say = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(""), 2600);
  };

  const load = useCallback(async () => {
    const res = await fetch("/api/brand", { cache: "no-store" });
    const json = await res.json();
    if (!json.ok) throw new Error(json.error);
    setData(json.brand ? json : null);
    setPhase(json.brand ? "ready" : "empty");
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        if (source) {
          setPhase("reading");
          const t0 = Date.now();
          const timer = window.setInterval(() => setStep((s) => Math.min(s + 1, steps.length - 1)), isWeb ? 1600 : 700);
          const result = await post("/api/import", { source });
          window.clearInterval(timer);
          setStep(steps.length);
          setTook((Date.now() - t0) / 1000);
          setCachedNote(Boolean(result.cached));
          await load();
          notifyHub();
          router.replace("/review");
        } else {
          await load();
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setPhase("error");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, load, router]);

  useEffect(() => {
    if (focus && data) {
      const it = data.items.find((i) => i.item_id === focus);
      if (it) {
        setCat(it.category);
        setSel(it.item_id);
      }
    }
  }, [focus, data]);

  const items = useMemo(() => data?.items ?? [], [data]);
  const cats = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return Object.keys(CATEGORY_LABEL).filter((c) => m.has(c)).map((c) => ({ id: c, n: m.get(c)! }));
  }, [items]);
  const shown = items
    .filter((i) => cat === "all" || i.category === cat)
    .sort((a, b) => Number(Boolean(b.meta.need)) - Number(Boolean(a.meta.need)));
  const needs = items.filter((i) => i.meta.need && i.review_state !== "confirmed");
  const confirmed = items.filter((i) => i.review_state === "confirmed").length;
  const selected = items.find((i) => i.item_id === sel);

  function replaceItem(next: Item) {
    setData((d) => (d ? { ...d, items: d.items.map((i) => (i.item_id === next.item_id ? next : i)) } : d));
  }

  async function act(it: Item, action: "confirm" | "wrong" | "edit" | "undo" | "upload", value?: string) {
    const before = it;
    const optimistic: Item = {
      ...it,
      review_state: action === "undo" ? "open" : action === "wrong" ? "wrong" : "confirmed",
      source: action === "confirm" || action === "edit" ? "confirmed" : action === "undo" ? ((it.meta.originalSource as Item["source"]) ?? it.source) : it.source,
      value: action === "edit" && value ? value : action === "upload" ? "Uploaded logo" : it.value,
      meta: action === "upload" && value ? { ...it.meta, dataUrl: value, need: "", gap: false } : it.meta,
    };
    replaceItem(optimistic);
    try {
      const res = await post("/api/items", { brandId: data!.brand.brand_id, itemId: it.item_id, action, value });
      replaceItem(res.item);
      notifyHub();
    } catch (e) {
      replaceItem(before);
      say(e instanceof Error ? e.message : "Could not save.");
    }
  }

  async function confirmAll() {
    try {
      const res = await post("/api/items", { brandId: data!.brand.brand_id, action: "confirm_all_explicit" });
      await load();
      notifyHub();
      const left = items.length - confirmed - res.confirmed;
      say(`${res.confirmed} items confirmed. ${Math.max(left, 0)} still need you.`);
    } catch (e) {
      say(e instanceof Error ? e.message : "Could not save.");
    }
  }

  async function approve() {
    try {
      await post("/api/approve", { brandId: data!.brand.brand_id });
      notifyHub();
      say("Brand approved. Agents can use it now.");
      router.push("/brand");
    } catch (e) {
      say(e instanceof Error ? e.message : "Could not approve.");
    }
  }

  if (phase === "reading" || phase === "loading") {
    return (
      <section className="pane glow fade-in grid flex-1 place-items-center p-6">
        {phase === "loading" ? (
          <p className="text-mute">Loading the brand…</p>
        ) : (
          <div className="w-full max-w-md rounded-2xl border border-line bg-pane p-5">
            <p className="mb-2 font-medium">{isWeb ? "Reading your website" : "Reading your Figma file"}</p>
            {steps.map((s, i) => (
              <div key={s} className={`flex items-center gap-3 py-1 ${i <= step ? "text-ink" : "text-mute"}`}>
                <Dot state={i < step ? "done" : i === step ? "run" : "todo"} />
                {s}
              </div>
            ))}
            {took !== null && <p className="mt-2 text-[13px] text-faint">Worked for {took.toFixed(1)} s</p>}
            <p className="mt-3 text-[13px] text-faint">The first call can take up to 30 s while the database wakes up.</p>
          </div>
        )}
      </section>
    );
  }

  if (phase === "error" || phase === "empty") {
    return (
      <section className="pane fade-in flex flex-1 flex-col">
        <PageHeader crumbs={["Review"]} />
        <div className="grid flex-1 place-items-center p-10 text-center">
          <div className="max-w-sm">
            <h2 className="text-lg font-medium tracking-tight">{phase === "error" ? "Something went wrong" : "Nothing to review yet"}</h2>
            <p className="mt-1 break-words text-mute">{phase === "error" ? error : "Connect a Figma file or a website first."}</p>
            <a href="/" className="mt-4 inline-block rounded-lg bg-ink px-3.5 py-2 font-medium text-white">
              {phase === "error" ? "Try again" : "Connect a source"}
            </a>
          </div>
        </div>
      </section>
    );
  }

  const allDone = confirmed === items.length;
  return (
    <>
      <aside className="hidden w-[210px] shrink-0 flex-col overflow-y-auto p-1.5 lg:flex">
        <p className="px-2 py-3 font-medium">Found</p>
        <CatButton on={cat === "all"} label="All" n={items.length} onClick={() => setCat("all")} />
        {cats.map((c) => (
          <CatButton key={c.id} on={cat === c.id} label={CATEGORY_LABEL[c.id]} n={c.n} onClick={() => setCat(c.id)} />
        ))}
      </aside>

      <section className="pane fade-in flex min-w-0 flex-1 flex-col overflow-hidden">
        <PageHeader
          crumbs={["Review", cat === "all" ? "All" : CATEGORY_LABEL[cat]]}
          badge={
            <span className="rounded-md border border-[#cce9ff] bg-primary-soft px-1.5 py-0.5 text-xs font-medium text-[#0077cc]">
              {data!.brand.mode === "figma" ? "From Figma" : "From website"}
            </span>
          }
          actions={
            <div className="flex gap-2">
              <button onClick={confirmAll} className="hidden rounded-lg border border-line bg-pane px-3 py-1.5 font-medium shadow-sm hover:bg-hover sm:block">
                Confirm all explicit
              </button>
              <button
                onClick={approve}
                disabled={!allDone || data!.brand.status === "approved"}
                className="rounded-lg bg-ink px-3 py-1.5 font-medium text-white disabled:opacity-35"
              >
                {data!.brand.status === "approved" ? "Approved" : `Approve brand · ${confirmed}/${items.length}`}
              </button>
            </div>
          }
        />
        {cachedNote && <p className="mx-6 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">Figma did not answer, so this is the last saved read (cached).</p>}
        <div className="flex gap-1.5 overflow-x-auto px-4 py-3 lg:hidden">
          {[{ id: "all", n: items.length }, ...cats].map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`shrink-0 rounded-full border px-3 py-1 text-[13px] ${cat === c.id ? "border-ink bg-ink text-white" : "border-line bg-pane"}`}
            >
              {c.id === "all" ? "All" : CATEGORY_LABEL[c.id]} <span className="opacity-60">{c.n}</span>
            </button>
          ))}
          <button onClick={confirmAll} className="shrink-0 rounded-full border border-line bg-pane px-3 py-1 text-[13px] font-medium sm:hidden">
            Confirm all explicit
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {shown.map((it) => (
            <Row key={it.item_id} it={it} on={sel === it.item_id} brandId={data!.brand.brand_id} onSelect={() => setSel(it.item_id)} onAct={act} />
          ))}
        </div>
      </section>

      <aside className="pane hidden w-[340px] shrink-0 flex-col overflow-hidden xl:flex">
        <div className="flex min-h-[60px] items-center border-b border-line px-5">
          <p className="font-medium">Needs your call</p>
          <span className="flex-1" />
          <span className="text-ai">
            <Icon name="sparkle" />
          </span>
        </div>
        <div className="overflow-y-auto p-3">
          <p className="px-2 pb-2 text-mute">
            {needs.length ? `${needs.length} decisions only you can make. I confirmed nothing on my own.` : "All decisions made."}
          </p>
          {needs.map((i) => (
            <button
              key={i.item_id}
              onClick={() => {
                setCat(i.category);
                setSel(i.item_id);
              }}
              className="flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-hover"
            >
              <span className="mt-0.5 text-amber-600">
                <Icon name="warning" />
              </span>
              <span>
                {String(i.meta.need)}
                <span className="block text-xs text-faint">
                  {CATEGORY_LABEL[i.category]} · {i.name}
                </span>
              </span>
            </button>
          ))}
          <div className="mt-4 border-t border-line px-2 pt-4">
            {selected ? <RuleDetail it={selected} /> : <p className="text-mute">Tap an item to see its rule: rule, reason, exception and example.</p>}
          </div>
        </div>
      </aside>

      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-ink px-4 py-2.5 text-white shadow-lg">
          {toast}
        </div>
      )}
    </>
  );
}

function CatButton({ on, label, n, onClick }: { on: boolean; label: string; n: number; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center rounded-lg border px-2 py-1.5 text-left ${on ? "chip-on font-medium" : "border-transparent hover:bg-hover"}`}>
      {label}
      <span className="ml-auto font-mono text-xs text-mute">{n}</span>
    </button>
  );
}

function Dot({ state }: { state: "done" | "run" | "todo" }) {
  if (state === "done")
    return (
      <span className="grid size-[17px] shrink-0 place-items-center rounded-full bg-ok text-white">
        <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m2.5 6.5 2.5 2.5 4.5-5.5" />
        </svg>
      </span>
    );
  if (state === "run") return <span className="size-[17px] shrink-0 animate-spin rounded-full border-[1.5px] border-ink border-t-transparent" />;
  return <span className="size-[17px] shrink-0 rounded-full border-[1.5px] border-dashed border-[#b9b9b4]" />;
}

function SourceChip({ it }: { it: Item }) {
  const gap = Boolean(it.meta.gap) && it.review_state !== "confirmed";
  const label = gap ? "gap" : it.review_state === "wrong" ? "fix pending" : it.source;
  const cls =
    gap || it.review_state === "wrong"
      ? "border-[#fecaca] bg-[#fef2f2] text-[#dc2626]"
      : it.source === "confirmed"
        ? "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"
        : it.source === "inferred"
          ? "border-[#fde68a] bg-[#fffbeb] text-[#b45309]"
          : "border-[#cce9ff] bg-primary-soft text-[#0077cc]";
  return <span className={`rounded-md border px-1.5 text-xs font-medium leading-5 ${cls}`}>{label}</span>;
}

function Row({
  it,
  on,
  brandId,
  onSelect,
  onAct,
}: {
  it: Item;
  on: boolean;
  brandId: string;
  onSelect: () => void;
  onAct: (it: Item, a: "confirm" | "wrong" | "edit" | "undo" | "upload", v?: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<"none" | "fix" | "edit">("none");
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const hex = typeof it.meta.hex === "string" ? it.meta.hex : null;
  const logoSrc = (it.meta.dataUrl as string) || (it.meta.url as string) || "";
  const fileRef = useRef<HTMLInputElement>(null);
  function upload(file?: File) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => onAct(it, "upload", String(r.result));
    r.readAsDataURL(file);
  }

  async function wrong() {
    onSelect();
    setMode("fix");
    setThinking(true);
    setDraft("");
    await onAct(it, "wrong");
    try {
      const res = await post("/api/suggest", { brandId, itemId: it.item_id });
      setDraft(res.suggestion);
    } catch {
      setDraft(it.value);
    } finally {
      setThinking(false);
    }
  }

  return (
    <div onClick={onSelect} className={`group border-t border-line-2 px-4 py-3 sm:px-6 ${on ? "bg-[#f7f7f5]" : "hover:bg-[#fbfbfa]"}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {hex && <span className="size-4 shrink-0 rounded-[5px] shadow-[inset_0_0_0_1px_rgba(0,0,0,.1)]" style={{ background: hex }} />}
            <span className="font-medium">{it.name}</span>
            <SourceChip it={it} />
          </div>
          <p className="mt-0.5 break-words text-[13px] text-sub">{it.value}</p>
          {it.category === "logo" && logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoSrc} alt="" className="mt-2 max-h-10 max-w-[200px] rounded border border-line bg-pane p-1" />
          ) : null}
          {it.meta.need && it.review_state !== "confirmed" ? <p className="mt-1 text-[13px] text-amber-700">{String(it.meta.need)}</p> : null}
        </div>
        <div className="flex shrink-0 gap-1 opacity-100 sm:opacity-60 sm:group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
          {it.meta.upload ? <input ref={fileRef} type="file" accept="image/svg+xml,image/png" className="hidden" onChange={(e) => upload(e.target.files?.[0])} /> : null}
          {it.review_state === "confirmed" ? (
            <>
              {it.meta.upload ? <SmallBtn onClick={() => fileRef.current?.click()}>Replace</SmallBtn> : null}
              <SmallBtn onClick={() => onAct(it, "undo")}>Undo</SmallBtn>
            </>
          ) : (
            <>
              <SmallBtn onClick={() => onAct(it, "confirm")} label="Correct">
                ✓<span className="hidden sm:inline"> Correct</span>
              </SmallBtn>
              <SmallBtn onClick={wrong} label="Wrong">
                ✕<span className="hidden sm:inline"> Wrong</span>
              </SmallBtn>
              <SmallBtn
                onClick={() => {
                  if (it.meta.upload) return fileRef.current?.click();
                  setMode("edit");
                  setDraft(it.value);
                }}
                label={it.meta.upload ? "Upload a logo file" : "Edit"}
              >
                {it.meta.upload ? "Edit · Upload" : "Edit"}
              </SmallBtn>
            </>
          )}
        </div>
      </div>
      {mode !== "none" && it.review_state !== "confirmed" && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-app p-2.5" onClick={(e) => e.stopPropagation()}>
          {mode === "fix" && (
            <span className="grid size-5 place-items-center rounded-full bg-gradient-to-br from-primary to-ai text-white">
              <Icon name="sparkle" size={11} />
            </span>
          )}
          <input
            value={thinking ? "" : draft}
            placeholder={thinking ? "Thinking of a fix…" : "New value"}
            onChange={(e) => setDraft(e.target.value)}
            className="min-w-[200px] flex-1 rounded-lg border border-line bg-pane px-2.5 py-1.5 text-base sm:text-sm"
            aria-label="Fixed value"
          />
          <button
            disabled={thinking || !draft.trim()}
            onClick={async () => {
              await onAct(it, "edit", draft);
              setMode("none");
            }}
            className={`rounded-lg px-3 py-1.5 font-medium text-white disabled:opacity-40 ${mode === "fix" ? "bg-gradient-to-r from-primary to-ai" : "bg-ink"}`}
          >
            {mode === "fix" ? "Use fix" : "Save"}
          </button>
          <button
            onClick={async () => {
              setMode("none");
              if (it.review_state === "wrong") await onAct(it, "undo");
            }}
            className="rounded-lg border border-line bg-pane px-3 py-1.5"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

function SmallBtn({ children, onClick, label }: { children: React.ReactNode; onClick: () => void; label?: string }) {
  return (
    <button onClick={onClick} aria-label={label} className="min-h-8 rounded-lg border border-line bg-pane px-2.5 text-[12.5px] hover:bg-hover">
      {children}
    </button>
  );
}

function RuleDetail({ it }: { it: Item }) {
  const parts = [
    ["Rule", it.rule],
    ["Reason", it.reason],
    ["Exception", it.exception],
    ["Example", it.example],
  ].filter(([, v]) => v);
  return (
    <div>
      <p className="font-medium">
        {CATEGORY_LABEL[it.category]} · {it.name}
      </p>
      {parts.length ? (
        <dl className="mt-1">
          {parts.map(([k, v]) => (
            <div key={k} className="mt-2.5">
              <dt className="text-[12.5px] text-mute">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-1 text-mute">No rule yet. Add it in Figma as a &quot;Rule /&quot; frame: the rule, the reason, the exception and an example.</p>
      )}
      <p className="mt-3 text-[12.5px] text-faint">Source: {String(it.meta.page ?? "")} · {String(it.meta.section ?? "")}</p>
    </div>
  );
}
