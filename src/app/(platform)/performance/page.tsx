/** /performance moved: it's the Reports page now. */
import { redirect } from "next/navigation";

export default function PerformancePage() {
  redirect("/reports");
}
