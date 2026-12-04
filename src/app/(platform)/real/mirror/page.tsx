/** Mirror (/real/mirror): what your own trades say about you, in plain words. */
import type { Metadata } from "next";
import { PageBody } from "@/components/layout/page-header";
import { MirrorPage } from "@/features/mirror/mirror-page";
import { AccountScope } from "@/features/real/scope";

export const metadata: Metadata = { title: "Mirror" };

export default function MirrorRoute() {
  return (
    <PageBody>
      <AccountScope kind="real">
        <MirrorPage />
      </AccountScope>
    </PageBody>
  );
}
