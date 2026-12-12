"use client";
/** The journal's Download menu: every trade of the active account, with your reviews. */
import { ExportMenu } from "@/components/ui/export-menu";
import { useAccounts, usePaperAccount } from "@/features/trade/paper-engine";
import { useReviews } from "../journal-store";
import { journalExport } from "../journal-export";

export function JournalDownload() {
  const { closed, startingBalance } = usePaperAccount();
  const reviews = useReviews();
  const { active, list } = useAccounts();
  const name = list.find((a) => a.id === active)?.name ?? "Account";
  return (
    <ExportMenu
      fileBase={`Jaguar journal - ${name}`}
      build={() => journalExport(name, closed, reviews, startingBalance, Date.now())}
    />
  );
}
