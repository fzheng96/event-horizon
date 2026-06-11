import type { Metadata } from "next";
import OrbiterExhibit from "@/components/exhibits/OrbiterExhibit";

export const metadata: Metadata = {
  title: "Event Horizon — Orbiter",
  description:
    "Place a test particle around a Schwarzschild black hole and watch its integrated geodesic orbit: stable circles, precessing rosettes, the ISCO knife-edge, and the plunge.",
};

export default function OrbiterPage() {
  return <OrbiterExhibit />;
}
