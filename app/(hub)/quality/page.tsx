// Feature: Quality screen (placeholder). Step 3 shows the scores and check runs from ClickHouse.
import { EmptyState, PageHeader } from "@/components/page-header";

export default function QualityPage() {
  return (
    <section className="pane fade-in flex flex-1 flex-col overflow-hidden">
      <PageHeader crumbs={["Quality"]} badge={<span className="rounded-full bg-hover px-2 py-0.5 text-xs text-mute">Stored in ClickHouse</span>} />
      <EmptyState title="No posts yet" text="Make a post in the Studio. Every check run appears here." />
    </section>
  );
}
