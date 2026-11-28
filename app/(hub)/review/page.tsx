// Feature: Review screen route. The screen itself is in components/review/review-screen.tsx.
import { Suspense } from "react";
import { ReviewScreen } from "@/components/review/review-screen";

export default function ReviewPage() {
  return (
    <Suspense fallback={<section className="pane flex-1" />}>
      <ReviewScreen />
    </Suspense>
  );
}
