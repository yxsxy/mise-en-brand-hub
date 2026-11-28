// Feature: Start screen ("Sources"). One input for a website or a Figma link, and 3 suggestions.
// Pattern from the Intercom Operator start screen. The reading flow is added in step 2.
import { StartForm } from "@/components/start-form";

export default function StartPage() {
  return (
    <section className="pane glow fade-in grid flex-1 place-items-center overflow-y-auto p-6">
      <StartForm />
    </section>
  );
}
