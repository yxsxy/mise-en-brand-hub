// Feature: Studio route. The screen itself is in components/studio/studio-screen.tsx.
import { Suspense } from "react";
import { StudioScreen } from "@/components/studio/studio-screen";

export default function StudioPage() {
  return (
    <Suspense fallback={<section className="pane flex-1" />}>
      <StudioScreen />
    </Suspense>
  );
}
