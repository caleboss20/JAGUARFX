/**
 * Your picture in a circle, or your first initial on amber (white letter,
 * like every mark on amber) when you haven't added one.
 */
import { cn } from "@/lib/utils";

export function Avatar({
  name,
  picture,
  className,
}: {
  name: string;
  picture: string | null;
  className?: string;
}) {
  if (picture)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- tiny, from storage or this browser
      <img
        src={picture}
        alt=""
        aria-hidden
        className={cn("size-7 shrink-0 rounded-full object-cover", className)}
      />
    );
  return (
    <span
      aria-hidden
      className={cn(
        "bg-brand grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white",
        className,
      )}
    >
      {(name.trim()[0] ?? "J").toUpperCase()}
    </span>
  );
}
