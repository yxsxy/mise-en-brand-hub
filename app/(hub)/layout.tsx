// Feature: Hub shell. The sidebar on the left and the current screen on the right.
// On phones the sidebar is hidden and the screen uses the full width.
import { Sidebar } from "@/components/sidebar";

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid h-dvh grid-cols-1 md:grid-cols-[232px_minmax(0,1fr)]">
      <div className="hidden min-h-0 md:block">
        <Sidebar />
      </div>
      <main className="flex min-h-0 gap-2 p-2">{children}</main>
    </div>
  );
}
