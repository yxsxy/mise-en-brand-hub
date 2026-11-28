"use client";
// Feature: Start form. Greeting, the question, the URL input and the suggestion rows.
// Submitting sends the URL to the Review screen. Step 2 adds the real reading steps.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "./icons";

const FIGMA_EXAMPLE = "https://www.figma.com/design/8dmqXQA9f54oA8JhJSQzkr/getSoorted-Brand-Hub";

const SUGGESTIONS: { icon: IconName; title: string; text: string; url: string }[] = [
  { icon: "figma", title: "Connect my Figma design system", text: "Read colors, type, logos, voice and examples from a Figma file", url: FIGMA_EXAMPLE },
  { icon: "globe", title: "Start from my website", text: "No brand system yet? I read your site and draft one", url: "https://qontext.ai/" },
  { icon: "example", title: "Show me an example brand", text: "Open getSoorted, a home cleaning service in Lagos", url: FIGMA_EXAMPLE },
];

function greeting(hour: number) {
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function StartForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [hello, setHello] = useState("Hello");
  useEffect(() => setHello(greeting(new Date().getHours())), []);

  function go(target: string) {
    const clean = target.trim();
    if (!clean) return;
    router.push(`/review?source=${encodeURIComponent(clean)}`);
  }

  return (
    <div className="w-full max-w-[600px]">
      <p className="mb-1 text-center text-lg font-light text-mute">{hello}, Yusuf</p>
      <h1 className="mb-6 text-center text-4xl font-medium tracking-[-0.035em]">Where shall we start?</h1>
      <form
        className="rounded-2xl border border-line bg-pane px-3.5 py-3 shadow-[0_1px_2px_rgba(0,0,0,.03),0_12px_40px_rgba(111,82,255,.10)]"
        onSubmit={(e) => {
          e.preventDefault();
          go(url);
        }}
      >
        <textarea
          value={url}
          rows={2}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              go(url);
            }
          }}
          placeholder="Paste a website or Figma link. I find the brand, you decide."
          aria-label="Website or Figma link"
          inputMode="url"
          autoComplete="off"
          enterKeyHint="go"
          className="w-full resize-none bg-transparent px-0.5 pb-2 pt-1 text-base leading-snug outline-none"
        />
        <div className="flex items-center">
          <span className="grid size-8 place-items-center rounded-full text-sub" aria-hidden="true">
            <Icon name="plus" />
          </span>
          <span className="flex-1" />
          <button className="grid size-8 place-items-center rounded-full bg-ink text-white" aria-label="Start">
            <Icon name="arrowUp" />
          </button>
        </div>
      </form>
      <div className="mt-[18px] flex flex-col gap-0.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s.title}
            onClick={() => go(s.url)}
            className="flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-left hover:bg-hover"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-[9px] border border-line bg-pane text-sub">
              <Icon name={s.icon} />
            </span>
            <span>
              <span className="block font-medium">{s.title}</span>
              <span className="block text-[13px] text-mute">{s.text}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
