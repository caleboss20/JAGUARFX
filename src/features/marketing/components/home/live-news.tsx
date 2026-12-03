/**
 * Homepage "News" section: the SAME live feed as the app's News page, so
 * visitors see today's real headlines (refreshed every 5 minutes on the
 * server) and the next big economic report.
 *
 * Laid out like the app's News page: a top story with its picture, then a
 * few more stories with thumbnails. Pictures are the ones the publishers
 * share in their own feeds (the same ones the News page shows), each story
 * credited and linking to the publisher's article.
 *
 * Server Component. `connection()` makes it render per request (the "5
 * minutes ago" times must be fresh); the page around it stays static, and
 * <LiveNewsSection /> streams it in behind a skeleton.
 */
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowRight, ArrowUpRight, CalendarClock, Newspaper, Radio } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/layout/container";
import { getCalendar, getHeadlines } from "@/features/news/news-sources";
import { countdown, nextBigEvent } from "@/features/news/calendar";
import { pictureSrc, timeAgo, type Headline, type HeadlineTopic } from "@/features/news/headlines";
import { cn } from "@/lib/utils";
import { Card, SectionHeading } from "./parts";

const TOPIC: Record<HeadlineTopic, string> = {
  crypto: "Crypto",
  forex: "Forex",
  stocks: "Markets",
};

const POINTS = [
  {
    icon: Radio,
    text: "Live headlines from Cointelegraph, Decrypt, FXStreet, CNBC and MarketWatch",
  },
  {
    icon: CalendarClock,
    text: "An economic calendar that says how big each report is, in plain words",
  },
  { icon: Newspaper, text: "A heads-up on your order ticket before a big report hits your market" },
] as const;

export function LiveNewsSection() {
  return (
    <section id="news" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Know what's moving the markets before you trade. This is Jaguar's News page, live, right now.">
          News that <span className="dim">moves your</span> markets
        </SectionHeading>

        <div className="mx-auto mt-14 max-w-6xl">
          <Suspense fallback={<FeedSkeleton />}>
            <LiveFeed />
          </Suspense>
        </div>

        <div className="mx-auto mt-10 grid max-w-6xl gap-6 md:grid-cols-[1fr_1fr_1fr_auto] md:items-center">
          {POINTS.map((p) => (
            <p key={p.text} className="flex gap-3 text-[15px] leading-relaxed">
              <p.icon className="text-brand mt-0.5 size-5 shrink-0" aria-hidden />
              {p.text}
            </p>
          ))}
          <ButtonLink href="/news" className="h-12 rounded-xl px-6 text-base font-semibold">
            Open the news
            <ArrowRight className="size-4" />
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}

/** The time of this request ("5 minutes ago" must be measured from now, not from the build). */
async function requestTime() {
  await connection();
  return Date.now();
}

/** Link props for a story: opens the publisher's article in a new tab. */
const out = (h: Headline) => ({ href: h.url, target: "_blank", rel: "noopener noreferrer" });

/** The publisher's own picture for a story, as their feed shares it (same as the News page). */
function Picture({ h, className }: { h: Headline; className?: string }) {
  return (
    <span className={cn("bg-foreground/[0.05] block overflow-hidden rounded-xl", className)}>
      {h.image && (
        // eslint-disable-next-line @next/next/no-img-element -- pictures from the news sites
        <img
          src={pictureSrc(h.image)}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      )}
    </span>
  );
}

async function LiveFeed() {
  const now = await requestTime();
  const [headlines, calendar] = await Promise.all([getHeadlines(), getCalendar()]);
  const all = headlines ?? [];
  const lead = all.find((h) => h.image) ?? all[0];
  const rest = all.filter((h) => h !== lead && h.image).slice(0, 3);
  const big = calendar ? nextBigEvent(calendar, now) : undefined;

  return (
    <Card glow={false} className="p-5 md:p-8">
      {/* Top bar, like the News page: live dot and the next big report */}
      <div className="bg-foreground/[0.04] flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-sm md:px-5">
        <p className="flex items-center gap-2 font-semibold">
          <span className="relative flex size-2">
            <span className="bg-profit absolute inline-flex size-full animate-ping rounded-full opacity-60" />
            <span className="bg-profit relative inline-flex size-2 rounded-full" />
          </span>
          Live headlines
          <span className="text-muted font-normal">· updated every 5 minutes</span>
        </p>
        {big && (
          <p className="flex min-w-0 items-center gap-2">
            <CalendarClock className="text-brand size-4 shrink-0" aria-hidden />
            <span className="text-muted">Next big report:</span>
            <span className="font-semibold">
              {big.title} ({big.currency})
            </span>
            <span className="text-brand-ink">{countdown(big.at, now)}</span>
          </p>
        )}
      </div>

      {lead ? (
        <>
          <h3 className="mt-8 text-2xl font-semibold tracking-tight md:text-3xl">Top story</h3>
          <a {...out(lead)} className="group mt-5 grid gap-6 lg:grid-cols-[1fr_1.15fr] lg:gap-10">
            <div className="order-last lg:order-none">
              <p className="text-[clamp(1.5rem,3vw,2.3rem)] leading-[1.12] font-semibold tracking-tight text-balance group-hover:underline">
                {lead.title}
              </p>
              {lead.summary && (
                <p className="text-muted mt-4 line-clamp-3 text-[16px] leading-relaxed">
                  {lead.summary}
                </p>
              )}
              <p className="text-muted mt-4 flex items-center gap-2 text-sm">
                <span className="bg-foreground/[0.06] rounded-md px-1.5 py-0.5 text-xs">
                  {TOPIC[lead.topic]}
                </span>
                {timeAgo(lead.at, now)} · <span className="text-foreground">{lead.source}</span>
                <ArrowUpRight className="size-3.5" aria-hidden />
              </p>
            </div>
            <Picture h={lead} className="aspect-[16/9]" />
          </a>

          {rest.length > 0 && (
            <ul className="divide-foreground/[0.06] border-foreground/[0.06] mt-8 divide-y border-t">
              {rest.map((h) => (
                <li key={h.id}>
                  <a {...out(h)} className="group flex gap-4 py-5 md:gap-6">
                    <Picture h={h} className="aspect-[16/10] w-28 shrink-0 md:w-52" />
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-[16px] leading-snug font-semibold group-hover:underline md:text-lg">
                        {h.title}
                      </span>
                      {h.summary && (
                        <span className="text-muted mt-1.5 line-clamp-2 hidden text-[15px] leading-relaxed md:block">
                          {h.summary}
                        </span>
                      )}
                      <span className="text-muted mt-2 flex items-center gap-2 text-xs md:text-sm">
                        <span className="bg-foreground/[0.06] rounded-md px-1.5 py-0.5 text-xs">
                          {TOPIC[h.topic]}
                        </span>
                        {timeAgo(h.at, now)} · {h.source}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          <p className="text-muted mt-4 text-xs">
            Stories and pictures belong to their publishers. Click one to read it on their site.
          </p>
        </>
      ) : (
        <p className="text-muted px-4 py-16 text-center text-sm">
          The news feed is taking a breather. Open the News page to try again.
        </p>
      )}
    </Card>
  );
}

function FeedSkeleton() {
  return (
    <Card glow={false} className="p-5 md:p-8">
      <div className="bg-foreground/[0.04] h-12 animate-pulse rounded-2xl" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        <div className="bg-foreground/[0.04] h-40 animate-pulse rounded-xl" />
        <div className="bg-foreground/[0.06] aspect-[16/9] animate-pulse rounded-xl" />
      </div>
      <div className="mt-8 space-y-6">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="space-y-2">
            <div className="bg-foreground/[0.06] h-4 w-11/12 animate-pulse rounded" />
            <div className="bg-foreground/[0.04] h-3 w-40 animate-pulse rounded" />
          </div>
        ))}
      </div>
    </Card>
  );
}
