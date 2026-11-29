"use client";
// Feature: "Without / With the Hub" tab on the Quality page.
// One post request. One tap runs 5 posts from plain Gemini (no brand context) and 5 posts
// from the Hub (the normal Studio writing step), at the same time. The same 9 checks run
// on all 10. A post passes when all 9 checks pass. Text only, no images.
// The last test is loaded from ClickHouse when the tab opens.
import { useEffect, useState } from "react";
import { Icon } from "../icons";

type Check = { id: string; name: string; pass: boolean; detail: string };
type Slots = { headline?: string[]; highlight?: string; rest?: string; items?: string[]; sticker?: string; body?: string; cta?: string };
type Post = { side: "without" | "with"; idx: number; slots?: Slots; checks: Check[]; passed: number; total: number; score: number; error?: string };

const DEFAULT_REQUEST = "Instagram post about laundry for getSoorted";

export function CompareTab() {
  const [request, setRequest] = useState(DEFAULT_REQUEST);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // ClickHouse sleeps after 15 minutes and can take up to 30 s to wake. Loading the last
  // test wakes it; if that times out, try once more before showing an error.
  useEffect(() => {
    let stop = false;
    const load = async (attempt: number): Promise<void> => {
      try {
        const j = await fetch("/api/quality/compare", { cache: "no-store" }).then((r) => r.json());
        if (!j.ok) throw new Error(j.error);
        if (stop) return;
        setPosts(j.posts.length ? j.posts : null);
        if (j.request) setRequest(j.request);
        setError("");
      } catch (e) {
        if (stop) return;
        if (attempt === 0) {
          setError("Waking the database. One moment…");
          return load(1);
        }
        setError(friendly(e));
      }
    };
    load(0);
    return () => {
      stop = true;
    };
  }, []);

  async function run() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/quality/compare", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request }) });
      const j = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!j.ok) throw new Error(j.error);
      setPosts(j.posts);
      window.dispatchEvent(new Event("hub:refresh"));
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  const side = (s: Post["side"]) => (posts ?? []).filter((p) => p.side === s);
  const passCount = (s: Post["side"]) => side(s).filter((p) => !p.error && p.passed === p.total).length;
  const n = (s: Post["side"]) => side(s).length;

  return (
    <div className="px-4 pb-8 sm:px-6">
      <div className="rounded-xl border border-line p-4 sm:p-5">
        <p className="font-medium">Same request, with and without the Hub</p>
        <p className="mt-1 text-[13px] text-mute">5 posts from plain Gemini, with no brand context. 5 posts from the Hub. The same 9 checks run on all 10. Text only.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input value={request} onChange={(e) => setRequest(e.target.value)} maxLength={200} aria-label="Post request" className="min-w-0 flex-1 rounded-lg border border-line bg-pane px-3 py-2 text-base sm:text-sm" />
          <button onClick={run} disabled={busy || !request.trim()} className="flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-gradient-to-r from-primary to-ai px-3.5 py-2 font-medium text-white disabled:opacity-50">
            <Icon name="sparkle" />
            {busy ? "Writing 10 posts…" : "Run 5 + 5"}
          </button>
        </div>
        {busy && <p className="mt-2 text-[12.5px] text-faint">All 10 run at the same time. This takes 20 to 50 s.</p>}
        {error && <p className={`mt-2 rounded-lg px-3 py-2 ${/waking|asleep/i.test(error) ? "bg-hover text-sub" : "bg-[#fef2f2] text-[#dc2626]"}`}>{error}</p>}
      </div>

      {posts && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Total label="Without the Hub" pass={passCount("without")} n={n("without")} tone="bad" />
            <Total label="With the Hub" pass={passCount("with")} n={n("with")} tone="ok" />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(["without", "with"] as const).map((s) => (
              <div key={s} className="flex flex-col gap-3">
                <p className="text-[13px] font-medium text-mute">{s === "without" ? "Without: plain Gemini" : "With: the Hub"}</p>
                {side(s).map((p) => (
                  <PostCard key={`${s}-${p.idx}`} post={p} />
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function friendly(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  return /timed out/i.test(m) ? "The database was asleep and is waking up now. Tap Run 5 + 5 again in a few seconds." : m;
}

function Total({ label, pass, n, tone }: { label: string; pass: number; n: number; tone: "ok" | "bad" }) {
  return (
    <div className="rounded-xl border border-line bg-pane p-4">
      <div className="text-xs text-mute">{label}</div>
      <div className={`text-3xl font-medium tabular-nums tracking-tight ${pass === n && n > 0 ? "text-ok" : tone === "bad" && pass < n ? "text-bad" : ""}`}>
        {pass}/{n} <span className="text-base font-normal text-mute">pass</span>
      </div>
    </div>
  );
}

function PostCard({ post }: { post: Post }) {
  const ok = !post.error && post.passed === post.total;
  const s = post.slots ?? {};
  const lines = s.items ? [...s.items, s.sticker, s.body] : [(s.headline ?? []).join(" "), [s.highlight, s.rest].filter(Boolean).join(" ")];
  return (
    <div className="rounded-xl border border-line bg-pane p-4">
      <div className="mb-2 flex items-center gap-2 text-[12.5px]">
        <span className={`rounded-full px-2 py-0.5 font-medium ${ok ? "bg-[#e8f7ef] text-ok" : "bg-[#fef2f2] text-bad"}`}>{ok ? "Pass" : "Fail"}</span>
        <span className="text-mute">
          {post.passed} of {post.total} checks
        </span>
      </div>
      {post.error ? (
        <p className="text-[13px] text-bad">{post.error}</p>
      ) : (
        <>
          <p className="font-medium">{lines[0]}</p>
          {lines.slice(1).filter(Boolean).map((l, i) => (
            <p key={i} className="mt-1 text-[13px] text-sub">
              {s.highlight && i === 0 && !s.items ? (
                <>
                  <mark className="rounded-sm bg-[#FFE9C7] px-0.5 text-ink">{s.highlight}</mark> {s.rest}
                </>
              ) : (
                l
              )}
            </p>
          ))}
          <p className="mt-1 font-mono text-[12px] text-mute">{s.cta}</p>
          <div className="mt-3 flex flex-col gap-1 border-t border-line-2 pt-2.5">
            {post.checks.filter((c) => !c.pass).map((c) => (
              <div key={c.id} className="flex items-start gap-2 text-[12.5px]">
                <span className="mt-0.5 grid size-[14px] shrink-0 place-items-center rounded-full bg-bad text-[9px] font-bold text-white">!</span>
                <span className="text-ink">
                  {c.name}
                  <span className="block text-mute">{c.detail}</span>
                </span>
              </div>
            ))}
            <div className="flex items-center gap-2 text-[12.5px] text-mute">
              <span className="grid size-[14px] shrink-0 place-items-center rounded-full bg-ok text-[9px] font-bold text-white">✓</span>
              {post.passed === post.total ? `All ${post.total} checks pass` : `${post.passed} other checks pass`}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
