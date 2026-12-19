"use client";
/**
 * Every page inside one class: the class's own side menu, then the page (the
 * founder, 19 Dec 2026: "mentor and student should not think even for a second"
 * about where to go, and a side menu is easier than tabs).
 *
 *   ┌ Teaching ───────────┐  London Morning Class            [ New assignment ]
 *   │ London Morning ...  │
 *   │ Today            2  │  (the page)
 *   │ Assignments      1  │
 *   │ Posts               │
 *   │ Students         8  │
 *   │ Progress            │
 *   │ Settings            │
 *   │ YOUR CLASSES        │
 *   │ ● London Morning    │
 *   │ ● New York Session  │
 *   │ + New class         │
 *   │ [ next step card ]  │
 *   └─────────────────────┘
 *
 * While it shows, Jaguar's own sidebar folds to icons (foldSidebarForMenu), and
 * comes back on other pages. The menu itself can be hidden too, and stays hidden
 * on this device. Each page has its own address (class-places.ts), so Back and a
 * reload stay put. Numbers beside a page say how much waits there.
 */
import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { foldSidebarForMenu } from "@/components/layout/platform-sidebar";
import { ButtonLink } from "@/components/ui/button";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import { addressOf, type Place } from "../../shared/class-places";
import { PaneButton } from "../../shared/components/pane-button";
import type { MentorClass } from "../../shared/rules/class-rules";

export type ClassTab = "today" | "assignments" | "posts" | "students" | "progress" | "settings";

const TABS: { tab: ClassTab; label: string }[] = [
  // Analytics second, right after what needs the mentor today (the founder, 19 Dec 2026).
  { tab: "today", label: "Today" },
  { tab: "progress", label: "Analytics" },
  { tab: "assignments", label: "Assignments" },
  { tab: "posts", label: "Posts" },
  { tab: "students", label: "Students" },
  { tab: "settings", label: "Settings" },
];

/** Hidden or not, on this device. */
const MENU_HIDDEN_KEY = "jaguar-class-menu-hidden";

/** Where each page lives, for one class. */
export function tabPlace(tab: ClassTab, classId: string, example: boolean): Place {
  if (tab === "assignments" || tab === "posts") return { at: "class", classId, tab, example };
  if (tab === "students") return { at: "students", classId, example };
  if (tab === "progress") return { at: "progress", classId, example };
  if (tab === "settings") return { at: "settings", classId };
  return { at: "class", classId, example };
}

/** The card at the bottom of the menu: the one next step that helps this class most. */
export type NextStep = { title: string; text: string; action: string; href: string };

export function ClassFrame({
  cls,
  classes,
  tab,
  example = false,
  canAssign,
  counts = {},
  next,
  children,
}: {
  cls: MentorClass;
  /** Every class of this mentor, to switch between. */
  classes: MentorClass[];
  tab: ClassTab;
  example?: boolean;
  /** False for the made-up classes, which can't be given assignments. */
  canAssign: boolean;
  /** How much waits on each page: people to let in, drafts, students. */
  counts?: Partial<Record<ClassTab, number>>;
  next?: NextStep;
  children: ReactNode;
}) {
  const [isHidden, setHidden] = useLocalPref<boolean>(MENU_HIDDEN_KEY, false);
  // Two wide menus side by side leave the page too little room.
  useEffect(() => (isHidden ? undefined : foldSidebarForMenu()), [isHidden]);
  // The example classes can be looked at but not changed.
  const tabs = TABS.filter((t) => !(example && t.tab === "settings"));

  return (
    <div className="@container flex items-start gap-6">
      {!isHidden && (
        <aside
          aria-label="Class menu"
          className="bg-surface sticky top-6 flex max-h-[calc(100dvh-3rem)] w-56 shrink-0 flex-col overflow-y-auto overscroll-auto rounded-2xl px-2.5 py-4"
        >
          <div className="flex items-start justify-between gap-2 px-2 pt-1 pb-5">
            <div className="min-w-0">
              <p className="text-muted text-[11.5px] font-medium">
                {example ? "Example class" : "Teaching"}
              </p>
              <p dir="auto" className="truncate text-[13.5px] font-semibold">
                {cls.name}
              </p>
            </div>
            <PaneButton side="left" name="the class menu" isHidden={false} onHide={setHidden} />
          </div>

          <nav aria-label="Class pages">
            <ul className="space-y-1">
              {tabs.map((t) => (
                <li key={t.tab}>
                  <MenuLink
                    href={addressOf(tabPlace(t.tab, cls.id, example))}
                    active={t.tab === tab}
                    count={counts[t.tab]}
                  >
                    {t.label}
                  </MenuLink>
                </li>
              ))}
            </ul>
          </nav>

          <p className="text-muted mt-7 mb-2 px-2.5 text-[10.5px] font-semibold tracking-wide uppercase">
            Your classes
          </p>
          <nav aria-label="Your classes">
            <ul className="space-y-1">
              {classes.map((c) => (
                <li key={c.id}>
                  <MenuLink
                    // Another class opens on the same page, so the mentor stays where they were.
                    href={addressOf(tabPlace(tab, c.id, example))}
                    active={c.id === cls.id}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          c.id === cls.id ? "bg-brand" : "bg-foreground/25",
                        )}
                      />
                      <span dir="auto" className="truncate">
                        {c.name}
                      </span>
                    </span>
                  </MenuLink>
                </li>
              ))}
              {!example && (
                <li>
                  <MenuLink href={addressOf({ at: "new" })} active={false}>
                    <span className="text-muted">+ New class</span>
                  </MenuLink>
                </li>
              )}
            </ul>
          </nav>
          <Link
            href={addressOf({ at: "dashboard", example })}
            className="text-muted hover:text-foreground mt-2 px-2.5 py-2 text-[12.5px]"
          >
            All classes
          </Link>

          {next && <NextCard step={next} />}
        </aside>
      )}

      <div className="min-w-0 flex-1 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {isHidden && (
              <PaneButton side="left" name="the class menu" isHidden onHide={setHidden} />
            )}
            <h1
              dir="auto"
              className="font-display truncate text-[26px] font-semibold tracking-tight md:text-[30px]"
            >
              {TABS.find((t) => t.tab === tab)?.label}
            </h1>
          </div>
          {canAssign && (
            <ButtonLink
              href={addressOf({
                at: "class",
                classId: cls.id,
                // On Posts the one main button writes a post.
                tab: tab === "posts" ? "posts" : "assignments",
                adding: true,
                example,
              })}
              className="h-10 px-5 font-semibold"
            >
              {tab === "posts" ? "New post" : "New assignment"}
            </ButtonLink>
          )}
        </header>
        {children}
      </div>
    </div>
  );
}

function MenuLink({
  href,
  active,
  count,
  children,
}: {
  href: string;
  active: boolean;
  count?: number;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-10 items-center justify-between gap-2 rounded-xl px-2.5 text-[13px] transition-colors",
        active
          ? "bg-surface-raised text-foreground font-semibold"
          : "text-muted hover:bg-surface-raised hover:text-foreground font-medium",
      )}
    >
      {children}
      {!!count && (
        <span className="tabular bg-foreground/10 text-foreground rounded-full px-1.5 py-px text-[11px] font-semibold">
          {count}
        </span>
      )}
    </Link>
  );
}

/**
 * The founder liked a card that fades into colour at the foot of a side menu. Ours
 * fades from the menu's own surface into amber, with white words on the amber part
 * (text on amber is white), and no glow.
 */
function NextCard({ step }: { step: NextStep }) {
  return (
    <div className="from-brand/25 via-brand to-brand mt-8 rounded-2xl bg-gradient-to-b from-0% via-45% px-4 pt-14 pb-4 text-white">
      <p className="text-[13px] font-semibold">{step.title}</p>
      <p className="mt-1 text-[12px] leading-snug text-white/90">{step.text}</p>
      <Link
        href={step.href}
        className="text-foreground bg-background mt-3 flex h-8 items-center justify-center rounded-lg text-[12.5px] font-semibold"
      >
        {step.action}
      </Link>
    </div>
  );
}
