/**
 * Hides or shows one side of the student's page: the classes on the left, what
 * is coming up on the right. The icon shows which side it belongs to.
 */
import { PanelLeft, PanelRight } from "lucide-react";

export function PaneButton({
  side,
  name,
  isHidden,
  onHide,
}: {
  side: "left" | "right";
  /** What the side holds, for the label: "classes" */
  name: string;
  isHidden: boolean;
  onHide: (isHidden: boolean) => void;
}) {
  const Icon = side === "left" ? PanelLeft : PanelRight;
  const label = `${isHidden ? "Show" : "Hide"} ${name}`;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => onHide(!isHidden)}
      className="bg-surface dark:bg-surface-raised hover:bg-foreground/10 grid size-10 shrink-0 place-items-center rounded-full transition-colors"
    >
      <Icon aria-hidden className="size-[18px]" />
    </button>
  );
}
