"use client";
// Feature: phone navigation. A top bar with the logo and a menu button. The menu opens
// the same sidebar as a drawer.
import { useState } from "react";
import { Sidebar } from "./sidebar";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden">
      <div className="flex items-center gap-2 px-4 pb-1 pt-3">
        <img src="/logo.svg" alt="" width={24} height={24} />
        <span className="font-semibold tracking-tight">Mise en Brand</span>
        <span className="flex-1" />
        <button onClick={() => setOpen(true)} className="rounded-lg border border-line bg-pane px-3 py-1.5 font-medium" aria-expanded={open}>
          Menu
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 flex">
          <div className="h-full w-[280px] max-w-[85vw] bg-app shadow-xl">
            <Sidebar onNavigate={() => setOpen(false)} />
          </div>
          <button className="flex-1 bg-black/30" aria-label="Close menu" onClick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
