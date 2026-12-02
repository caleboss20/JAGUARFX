/**
 * Dashboard page (/dashboard). Placeholder: built in a later milestone.
 * Server Component by default; add "use client" only to interactive child components.
 */
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <PageHeader
      title="Dashboard"
      description="Your account overview, Tilt Meter and Trading License progress."
    />
  );
}
