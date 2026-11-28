// Feature: Brand screen (placeholder). Step 2 shows the approved items, the metrics and the history.
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";

export default function BrandPage() {
  return (
    <section className="pane fade-in flex flex-1 flex-col overflow-hidden">
      <PageHeader crumbs={["Brand"]} />
      <EmptyState
        title="No brand yet"
        text="Connect a source and approve the items. Your brand appears here."
        action={<Link href="/" className="rounded-lg bg-ink px-3.5 py-2 font-medium text-white">Connect a source</Link>}
      />
    </section>
  );
}
