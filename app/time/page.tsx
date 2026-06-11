import type { Metadata } from "next";
import TimeDilationExhibit from "@/components/exhibits/TimeDilationExhibit";

export const metadata: Metadata = {
  title: "Event Horizon — Time",
  description:
    "Two clocks, one near a Schwarzschild black hole and one at infinity, ticking at the true gravitational time dilation ratio sqrt(1 - 2M/r).",
};

export default function TimePage() {
  return <TimeDilationExhibit />;
}
