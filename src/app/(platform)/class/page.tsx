/**
 * Class (/class): where a mentor creates a class and follows the students
 * (features/classes). CLASSES_READY can switch it off.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/layout/page-header";
import { CLASSES_READY } from "@/features/classes/shared/rules/class-rules";
import { ClassPage } from "@/features/classes/class-page";

export const metadata: Metadata = { title: "Class" };

export default function ClassRoute() {
  if (!CLASSES_READY) notFound();
  return (
    <PageBody>
      {/* Which class shows is in the address, known only in the browser */}
      <Suspense fallback={null}>
        <ClassPage />
      </Suspense>
    </PageBody>
  );
}
