/** Broker journal > Import (/real/import): bring your history from MetaTrader, cTrader or TradingView. */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { ImportPage } from "@/features/import/import-page";

export const metadata: Metadata = { title: "Import history" };

export default function RealImportRoute() {
  return (
    <PageBody>
      <ImportPage />
    </PageBody>
  );
}
