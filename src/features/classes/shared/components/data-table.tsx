/**
 * A quiet table: names on a soft band, rows held apart by space and not by
 * lines, and the row you are on filled in. The first cell can be a link; the
 * whole row then opens it.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Column = { name: string; /** Numbers line up on the right. */ right?: boolean };
export type TableRow = { id: string; cells: ReactNode[]; href?: string; current?: boolean };

export function DataTable({
  label,
  columns,
  rows,
}: {
  label: string;
  columns: Column[];
  rows: TableRow[];
}) {
  const side = (i: number) => (columns[i].right ? "text-right" : "text-left");
  return (
    <div className="overflow-x-auto">
      <table
        aria-label={label}
        className="tabular w-full border-separate border-spacing-y-0.5 text-[13.5px]"
      >
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th
                key={c.name}
                scope="col"
                className={cn(
                  "bg-foreground/5 text-muted px-3.5 py-2.5 text-[12.5px] font-medium whitespace-nowrap first:rounded-l-xl last:rounded-r-xl",
                  side(i),
                )}
              >
                {c.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              aria-current={row.current ? "true" : undefined}
              className={cn("group relative", row.href && "cursor-pointer")}
            >
              {row.cells.map((cell, i) => (
                <td
                  key={columns[i].name}
                  className={cn(
                    "px-3.5 py-2.5 transition-colors first:rounded-l-xl last:rounded-r-xl",
                    side(i),
                    row.current
                      ? "bg-brand/10"
                      : row.href &&
                          "group-hover:bg-foreground/5 group-focus-within:bg-foreground/5",
                  )}
                >
                  {i === 0 && row.href ? (
                    <Link
                      href={row.href}
                      scroll={false}
                      className="font-medium after:absolute after:inset-0"
                    >
                      {cell}
                    </Link>
                  ) : (
                    cell
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
