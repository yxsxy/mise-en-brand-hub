// Feature: Studio screen (placeholder). Step 3 adds the chat, the pillars from the 10/10 examples,
// the versions from the Figma variants, the post panel, the checks and Export PNG.
import { EmptyState, PageHeader } from "@/components/page-header";

export default function StudioPage() {
  return (
    <section className="pane fade-in flex flex-1 flex-col overflow-hidden">
      <PageHeader crumbs={["Studio", "New post"]} />
      <EmptyState title="What should we make?" text="The Studio is added in step 3." />
    </section>
  );
}
