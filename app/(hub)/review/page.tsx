// Feature: Review screen (placeholder). Step 2 fills it with the items read from Figma or the website.
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  const { source } = await searchParams;
  return (
    <section className="pane fade-in flex flex-1 flex-col overflow-hidden">
      <PageHeader crumbs={["Review", "All"]} />
      <EmptyState
        title={source ? "Reading is added in step 2" : "Nothing to review yet"}
        text={source ? `Source: ${source}` : "Connect a Figma file or a website first. Then every item the Hub finds appears here."}
        action={<Link href="/" className="rounded-lg bg-ink px-3.5 py-2 font-medium text-white">Connect a source</Link>}
      />
    </section>
  );
}
