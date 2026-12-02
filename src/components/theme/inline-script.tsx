"use client";
/**
 * An inline <script> that runs once, while the browser parses the server HTML
 * (before first paint), without React's dev warning about <script> tags.
 *
 * Pattern from Next's "Preventing flash before hydration" guide: on the server
 * the type is "text/javascript" (so it runs); when React renders it in the
 * browser it becomes "text/plain" (so it's inert). suppressHydrationWarning
 * accepts that expected difference.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
