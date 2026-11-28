"use client";
// Feature: Templates screen (Studio for website-mode brands, for example Qontext).
// 1. Pick a template: LinkedIn banner or Country launch. Event speaker is shown as "next".
// 2. Edit every text field before render (tagline, country). Limits are shown live.
// 3. "Make image": Gemini makes the image, then reviews it for people and text.
// 4. The checks run; Export PNG works only when every check passes.
// Each run and each export is saved to ClickHouse.
import { useEffect, useRef, useState } from "react";
import { Icon } from "../icons";
import { PageHeader } from "../page-header";
import { TemplateArt } from "./template-art";
import { LIMITS, TEMPLATES, type Fields, type TemplateContext, type TemplateId } from "@/lib/templates/spec";
import { runTemplateChecks, scoreOf, type ImageReview } from "@/lib/templates/checks";

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
  if (!json.ok) throw new Error(json.error ?? "Something went wrong.");
  return json;
}

export function TemplatesScreen() {
  const [ctx, setCtx] = useState<TemplateContext | null>(null);
  const [error, setError] = useState("");
  const [tpl, setTpl] = useState<TemplateId>("t1");
  const [fields, setFields] = useState<Fields>({ tagline: "", country: "France" });
  const [image, setImage] = useState<Record<string, string>>({});
  const [review, setReview] = useState<Record<string, ImageReview>>({});
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState<Record<string, string>>({});
  const [toast, setToast] = useState("");
  const exportRef = useRef<HTMLDivElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  function uploadLogo(file?: File) {
    if (!file || !ctx?.logoItemId) return;
    const r = new FileReader();
    r.onload = async () => {
      try {
        await post("/api/items", { brandId: ctx.brandId, itemId: ctx.logoItemId, action: "upload", value: String(r.result) });
        setCtx({ ...ctx, logo: String(r.result) });
        window.dispatchEvent(new Event("hub:refresh"));
        say("Logo uploaded and confirmed.");
      } catch (e) {
        say(e instanceof Error ? e.message : String(e));
      }
    };
    r.readAsDataURL(file);
  }

  const say = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(""), 2800);
  };

  useEffect(() => {
    fetch("/api/templates/context", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.ok || !j.context) throw new Error(j.error ?? "No brand yet.");
        setCtx(j.context);
        setFields((f) => ({ ...f, tagline: j.context.taglines[0] ?? "" }));
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  if (!ctx) {
    return (
      <section className="pane fade-in flex flex-1 flex-col">
        <PageHeader crumbs={["Studio", "Templates"]} />
        <div className="grid flex-1 place-items-center p-10 text-center text-mute">{error || "Loading the templates…"}</div>
      </section>
    );
  }

  const spec = TEMPLATES.find((t) => t.id === tpl)!;
  const checks = runTemplateChecks(tpl, fields, { brandName: ctx.brandName, hasLogo: Boolean(ctx.logo), review: review[tpl] ?? null });
  const passed = checks.filter((c) => c.pass).length;
  const canExport = passed === checks.length;

  async function makeImage() {
    setBusy(true);
    try {
      const res = await post("/api/templates/image", { template: tpl, fields });
      setImage((m) => ({ ...m, [tpl]: res.image }));
      setReview((m) => ({ ...m, [tpl]: res.review }));
      const next = runTemplateChecks(tpl, fields, { brandName: ctx!.brandName, hasLogo: Boolean(ctx!.logo), review: res.review });
      const saved = await post("/api/templates/save", { requestId: requestId[tpl], template: tpl, fields, checks: next });
      setRequestId((m) => ({ ...m, [tpl]: saved.requestId }));
      window.dispatchEvent(new Event("hub:refresh"));
      say(`Image made and reviewed. ${next.filter((c) => c.pass).length} of ${next.length} checks pass.`);
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function exportPng() {
    if (!exportRef.current) return;
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(exportRef.current, { width: spec.size[0], height: spec.size[1], pixelRatio: 1, cacheBust: true });
      const a = document.createElement("a");
      a.href = url;
      a.download = `${ctx!.brandId}-${spec.name.toLowerCase().replace(/\s+/g, "-")}${tpl === "t2" ? `-${(fields.country ?? "").toLowerCase()}` : ""}.png`;
      a.click();
      const saved = await post("/api/templates/save", { requestId: requestId[tpl], template: tpl, fields, checks, exported: true });
      setRequestId((m) => ({ ...m, [tpl]: saved.requestId }));
      window.dispatchEvent(new Event("hub:refresh"));
      say(`Exported a ${spec.size[0]} × ${spec.size[1]} PNG.`);
    } catch (e) {
      say(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return (
    <>
      <section className="pane fade-in flex min-w-0 flex-1 flex-col overflow-hidden">
        <PageHeader
          crumbs={["Studio", ctx.brandName, spec.name]}
          badge={<span className="hidden rounded-full bg-hover px-2 py-0.5 text-xs text-mute sm:inline">{spec.size[0]} × {spec.size[1]}</span>}
          actions={
            <button onClick={exportPng} disabled={!canExport} className="shrink-0 whitespace-nowrap rounded-lg bg-ink px-3 py-1.5 font-medium text-white disabled:opacity-35" title={canExport ? "" : "Every check must pass first"}>
              Export PNG
            </button>
          }
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex max-w-[980px] flex-col gap-5 px-4 py-5 sm:px-6 lg:flex-row">
            <div className="flex w-full flex-col gap-4 lg:w-[340px] lg:shrink-0">
              <div>
                <p className="mb-2 font-medium">Template</p>
                <div className="flex flex-col gap-1">
                  {TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      disabled={!t.available}
                      onClick={() => setTpl(t.id)}
                      className={`flex items-start gap-3 rounded-[10px] border px-3 py-2.5 text-left ${tpl === t.id ? "chip-on" : "border-transparent hover:bg-hover"} ${t.available ? "" : "cursor-not-allowed opacity-50"}`}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-[9px] border border-line bg-pane text-sub">
                        <Icon name={t.id === "t1" ? "image" : t.id === "t2" ? "globe" : "invite"} />
                      </span>
                      <span>
                        <span className="block font-medium">
                          {t.name} <span className="font-normal text-mute">· {t.size[0]}×{t.size[1]}</span>
                        </span>
                        <span className="block text-[13px] text-mute">{t.note}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {tpl === "t1" ? (
                <Field label="Tagline" value={fields.tagline ?? ""} max={LIMITS.tagline} onChange={(v) => setFields((f) => ({ ...f, tagline: v }))}>
                  {ctx.taglines.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {ctx.taglines.slice(0, 4).map((t) => (
                        <button key={t} onClick={() => setFields((f) => ({ ...f, tagline: t }))} className="rounded-[9px] border border-line bg-pane px-2.5 py-1 text-left text-[12.5px] hover:bg-hover">
                          {t}
                        </button>
                      ))}
                    </div>
                  )}
                </Field>
              ) : (
                <Field label="Country" value={fields.country ?? ""} max={LIMITS.country} onChange={(v) => setFields((f) => ({ ...f, country: v }))}>
                  <p className="mt-1.5 text-[12.5px] text-mute">{ctx.brandName} is based in Germany, so the launch test uses another country.</p>
                </Field>
              )}

              <button onClick={makeImage} disabled={busy} className="flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-primary to-ai px-3 py-2.5 font-medium text-white disabled:opacity-50">
                <Icon name="sparkle" />
                {busy ? "Making and reviewing the image…" : image[tpl] ? "Make a new image" : "Make image"}
              </button>
              {busy && <p className="text-[12.5px] text-faint">Gemini makes the image, then checks it for people and text. This can take 20 to 40 s.</p>}
            </div>

            <div className="min-w-0 flex-1">
              <Scaled w={spec.size[0]} h={spec.size[1]}>
                <TemplateArt template={tpl} fields={fields} image={image[tpl]} logo={ctx.logo} ink={ctx.ink} brandName={ctx.brandName} />
              </Scaled>
              {!image[tpl] && <p className="mt-2 text-center text-[12.5px] text-faint">The image appears after "Make image".</p>}
              <div className="mt-4 rounded-xl border border-line">
                <div className="flex items-baseline gap-2.5 border-b border-line-2 px-5 py-3">
                  <b className="text-2xl font-medium tracking-tight">{scoreOf(checks)}</b>
                  <span className="text-mute">
                    quality score · {passed} of {checks.length} checks pass
                  </span>
                </div>
                {checks.map((c) => (
                  <div key={c.id} className="flex items-start gap-3 px-5 py-2.5">
                    <span className={`mt-0.5 grid size-[17px] shrink-0 place-items-center rounded-full text-[10px] font-bold text-white ${c.pass ? "bg-ok" : "bg-bad"}`}>{c.pass ? "✓" : "!"}</span>
                    <span>
                      <span className="block font-medium">{c.name}</span>
                      <span className="block text-[13px] text-mute">{c.detail}</span>
                      {c.id === "logo" && ctx.logoItemId ? (
                        <button onClick={() => logoInput.current?.click()} className="mt-1.5 rounded-lg border border-line bg-pane px-2.5 py-1 text-[12.5px] font-medium hover:bg-hover">
                          {ctx.logo ? "Replace logo" : "Upload logo"}
                        </button>
                      ) : null}
                    </span>
                  </div>
                ))}
                <input ref={logoInput} type="file" accept="image/svg+xml,image/png" className="hidden" onChange={(e) => uploadLogo(e.target.files?.[0])} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div aria-hidden="true" style={{ position: "fixed", left: -20000, top: 0, pointerEvents: "none" }}>
        <TemplateArt ref={exportRef} template={tpl} fields={fields} image={image[tpl]} logo={ctx.logo} ink={ctx.ink} brandName={ctx.brandName} />
      </div>
      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-ink px-4 py-2.5 text-white shadow-lg">
          {toast}
        </div>
      )}
    </>
  );
}

function Field({ label, value, max, onChange, children }: { label: string; value: string; max: number; onChange: (v: string) => void; children?: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline">
        <p className="font-medium">{label}</p>
        <span className="flex-1" />
        <span className={`font-mono text-xs ${value.length > max ? "font-semibold text-bad" : "text-faint"}`}>
          {value.length}/{max}
        </span>
      </div>
      <input value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border border-line bg-pane px-3 py-2 text-base sm:text-sm" aria-label={label} />
      {children}
    </div>
  );
}

function Scaled({ w, h, children }: { w: number; h: number; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / w));
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  return (
    <div ref={box} className={`relative mx-auto w-full overflow-hidden rounded-md shadow-[0_1px_2px_rgba(0,0,0,.05),0_12px_32px_rgba(0,0,0,.08)] ${h > w ? "max-w-[420px]" : ""}`} style={{ aspectRatio: `${w} / ${h}` }}>
      <div style={{ position: "absolute", left: 0, top: 0, transform: `scale(${scale})`, transformOrigin: "0 0" }}>{children}</div>
    </div>
  );
}
