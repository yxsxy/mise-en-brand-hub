"use client";
// Feature: ping the owner (governance). Routes an issue to the person who owns that brand
// area and shows the Slack message that goes out. Today it is a preview: the Slack
// connection is the next step, so nothing is sent yet.
import { useState } from "react";
import { ownerFor, type Area } from "@/lib/config/owners";

export function PingOwner({ area, brand, title, detail, link }: { area: Area; brand: string; title: string; detail: string; link: string }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const o = ownerFor(area);
  const message = `Hi ${o.owner}. ${brand} needs you: ${title}\n${detail}\nOpen in the Hub: ${link}`;
  return (
    <div className="mt-2">
      {!open ? (
        <button onClick={() => setOpen(true)} className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-pane px-2.5 py-1 text-[13px] font-medium hover:bg-hover">
          <SlackMark />
          Ping {o.owner.toLowerCase()} in Slack
        </button>
      ) : (
        <div className="rounded-lg border border-line bg-app p-3">
          <p className="flex items-center gap-1.5 text-[12.5px] text-mute">
            <SlackMark />
            To <span className="font-medium text-ink">{o.slack}</span> · @{o.owner}
            <span className="ml-auto rounded-full bg-hover px-2 py-0.5 text-[11px]">Preview</span>
          </p>
          <p className="mt-2 whitespace-pre-wrap rounded-md border border-line-2 bg-pane px-3 py-2 text-[13px]">{message}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!sent ? (
              <button onClick={() => setSent(true)} className="rounded-lg bg-ink px-3 py-1.5 text-[13px] font-medium text-white">
                Send to {o.slack}
              </button>
            ) : (
              <span className="text-[13px] text-ok">Routed to {o.owner} in {o.slack}.</span>
            )}
            <button onClick={() => { setOpen(false); setSent(false); }} className="rounded-lg px-2.5 py-1.5 text-[13px] text-mute hover:bg-hover">
              Close
            </button>
            <span className="text-[12px] text-faint">Slack connection comes next. Nothing is sent yet.</span>
          </div>
        </div>
      )}
    </div>
  );
}

function SlackMark() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <rect x="10" y="2" width="4" height="9" rx="2" fill="#36C5F0" />
      <rect x="13" y="10" width="9" height="4" rx="2" fill="#2EB67D" />
      <rect x="10" y="13" width="4" height="9" rx="2" fill="#ECB22E" />
      <rect x="2" y="10" width="9" height="4" rx="2" fill="#E01E5A" />
    </svg>
  );
}
