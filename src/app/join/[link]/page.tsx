/**
 * /join/...: where a mentor's invite link leads (features/classes). Outside the
 * platform layout, because students open it on phones and before they have an
 * account. Not on the live site yet: see CLASSES_READY.
 *
 * The address is half of the invite, so it stays out of search engines and
 * isn't passed on to other sites.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CLASSES_READY } from "@/features/classes/shared/rules/class-rules";
import { JoinPage } from "@/features/classes/student/components/join-page";

export const metadata: Metadata = {
  title: "Join a class",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function JoinRoute() {
  if (!CLASSES_READY) notFound();
  return (
    <Suspense fallback={null}>
      <JoinPage />
    </Suspense>
  );
}
