/**
 * Trade page (/trade). Placeholder: built in a later milestone.
 * Server Component by default; add "use client" only to interactive child components.
 */
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Trade" };

export default function TradePage() {
  return <PageHeader title="Trade" description="Live charts and paper trading with guardrails." />;
}
