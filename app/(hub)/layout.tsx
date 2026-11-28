// Feature: Hub shell. The sidebar on the left and the current screen on the right.
// On phones the sidebar becomes a drawer behind the "Menu" button.
import { Sidebar } from "@/components/sidebar";
import { MobileNav } from "@/components/mobile-nav";

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-dvh flex-col md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      <MobileNav />
      <div className="hidden min-h-0 md:block">
        <Sidebar />
      </div>
      <main className="flex min-h-0 flex-1 gap-2 p-2">{children}</main>
    </div>
  );
}
