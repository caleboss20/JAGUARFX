/** Settings (/settings): your preferences, in plain words. */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { SettingsPage } from "@/features/settings/settings-page";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsRoute() {
  return (
    <PageBody>
      <SettingsPage />
    </PageBody>
  );
}
