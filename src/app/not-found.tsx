import { ButtonLink } from "@/components/ui/button";

/** Shown for any URL that doesn't match a route. */
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="tabular text-brand-ink text-sm">404</p>
      <h1 className="text-2xl font-semibold">This page wandered off the chart.</h1>
      <ButtonLink href="/" variant="secondary">
        Back to home
      </ButtonLink>
    </main>
  );
}
