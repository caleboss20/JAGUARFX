/**
 * Layout for the logged-in trading platform (dashboard, trade, journal...).
 *
 * "(platform)" is a route group, so URLs stay clean: /dashboard, /journal.
 * Layouts persist across navigation: moving from /dashboard to /journal
 * keeps the sidebar mounted and only swaps the page content.
 *
 * Big screens first (PRODUCT DECISION):
 *   - < md (phones): <DesktopOnlyNotice /> "Open Jaguar on a tablet or laptop"
 *     for EVERY platform page. The phone version (bottom tab bar, see
 *     MobileTabBar in platform-nav.tsx) comes later.
 *   - >= md (tablet, laptop, desktop): collapsible left sidebar + the page
 *
 * <main> has no padding: each page sets its own, because the Trade page is
 * a full-bleed workspace while the others are regular padded pages.
 *
 * An account is needed: <AccountGate> sends anyone else to sign up, and brings
 * them back to the page they wanted.
 */
import { CLASSES_READY } from "@/features/classes/shared/rules/class-rules";
import { TradeReporter } from "@/features/classes/student/components/trade-reporter";
import { GoalWatcher } from "@/features/goals/goal-watcher";
import { TimeTracker } from "@/features/dashboard/components/time-tracker";
import { SessionReminderWatcher } from "@/features/trade/components/session-reminder-watcher";
import { Suspense } from "react";
import { DesktopOnlyNotice } from "@/components/layout/desktop-only-notice";
import { PlatformSidebar } from "@/components/layout/platform-sidebar";
import { AccountGate } from "@/features/auth/components/account-gate";
import { PriceAlertWatcher } from "@/features/trade/components/price-alert-watcher";
import { TargetNearWatcher } from "@/features/trade/components/target-near-watcher";
import { HuntWatcher } from "@/features/hunt/components/hunt-watcher";
import { NewsWatcher } from "@/features/news/components/news-watcher";
import { WildModeDialog } from "@/features/trade/components/wild-mode-dialog";
import { ApexDialog } from "@/features/trade/components/apex-dialog";
import { MissedPrices, ToastsOffTrade } from "@/features/trade/components/missed-prices";
import { ConnectionPause } from "@/features/trade/components/connection-pause";
import { WinCard } from "@/features/trade/components/win-card";
import { WidenStopConfirm } from "@/features/trade/components/widen-stop-confirm";
import { FocusChoice } from "@/features/challenge/components/focus-choice";
import { MorningHype } from "@/features/dashboard/components/morning-hype";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Phones */}
      <div className="md:hidden">
        <DesktopOnlyNotice />
      </div>

      {/* Tablet / laptop / desktop */}
      <div className="hide-scrollbars hidden min-h-dvh md:flex">
        <AccountGate>
          <PlatformSidebar />
          {/* min-w-0 stops wide content (tables, charts) from stretching the page sideways. */}
          <main className="min-w-0 flex-1">{children}</main>
          {/* Rings your price alerts on whichever page you're on. */}
          <PriceAlertWatcher />
          {/* "London opens in 10 minutes" (bell menu settings) */}
          <SessionReminderWatcher />
          {/* A calm note at each quarter of a goal (Dashboard: Your goals) */}
          <GoalWatcher />
          {/* Tells a student's classes about the trades they made for them */}
          {CLASSES_READY && <TradeReporter />}
          {/* Counts your time in the app and on the charts (Dashboard: Your time in Jaguar) */}
          <Suspense fallback={null}>
            <TimeTracker />
          </Suspense>
          <TargetNearWatcher />
          {/* Big news: wider spreads like a real broker, and a heads-up before it. */}
          <NewsWatcher />
          {/* Tells you when the chart plays out one of your remembered setups. */}
          <HuntWatcher />
          {/* Wild mode: opened from the account menus. */}
          <WildModeDialog />
          {/* Apex: opened from Settings > Your level and the menus. */}
          <ApexDialog />
          {/* Stops, targets and pending orders keep working while Jaguar isn't watching */}
          <MissedPrices />
          <Suspense fallback={null}>
            <ConnectionPause />
          </Suspense>
          {/* A trade closed in profit: what you made, in your currency, and why it worked */}
          <WinCard />
          {/* First visit: challenges only, or everything */}
          <FocusChoice />
          {/* On a streak: the first visit of the day opens with a push to keep going */}
          <MorningHype />
          {/* Apex: a wider stop shows its extra risk first */}
          <WidenStopConfirm />
          <Suspense fallback={null}>
            <ToastsOffTrade />
          </Suspense>
        </AccountGate>
      </div>
    </>
  );
}
