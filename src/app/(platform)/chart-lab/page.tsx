/**
 * /chart-lab: the hidden test page for the new Vela chart (phase 2, see
 * docs/charting). Not linked anywhere and kept out of search engines.
 * Remove it once the Trade page runs on Vela.
 */
import type { Metadata } from "next";
import { ChartLab } from "@/features/charting/components/chart-lab";

export const metadata: Metadata = {
  title: "New chart test",
  robots: { index: false, follow: false },
};

export default function ChartLabRoute() {
  return <ChartLab />;
}
