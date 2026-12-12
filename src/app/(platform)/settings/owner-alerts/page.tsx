/** /settings/owner-alerts: for Jaguar's owner, connect a device to security alerts. Not in the menus. */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { OwnerAlerts } from "@/features/security/components/owner-alerts";

export const metadata: Metadata = { title: "Security alerts", robots: { index: false } };

export default function OwnerAlertsRoute() {
  return (
    <PageBody>
      <OwnerAlerts />
    </PageBody>
  );
}
