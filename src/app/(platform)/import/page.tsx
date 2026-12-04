/** /import moved into the Broker journal. */
import { redirect } from "next/navigation";

export default function ImportRedirect() {
  redirect("/real/import");
}
