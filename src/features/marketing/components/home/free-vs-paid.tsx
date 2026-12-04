/**
 * Homepage: "What others charge for, free in Jaguar". An honest table: the
 * tools traders already pay for, their public monthly prices, and Jaguar.
 * Prices from their public plans (December 2026), checked against reviews;
 * update them when they change. Server Component.
 */
import { Container } from "@/components/layout/container";
import { Card, SectionHeading } from "./parts";

const ROWS: { what: string; zella: string; tv: string; jaguar: string }[] = [
  {
    what: "Journal every trade, with reviews",
    zella: "From $35 a month",
    tv: "Not offered",
    jaguar: "Free",
  },
  {
    what: "Reports: your edge, your leaks, your habits",
    zella: "From $35 a month",
    tv: "Not offered",
    jaguar: "Free",
  },
  {
    what: "Replay your own trades on the chart",
    zella: "Pro, $59 a month",
    tv: "Not offered",
    jaguar: "Free",
  },
  {
    what: "Bring in your MetaTrader or broker history",
    zella: "From $35 a month",
    tv: "Not offered",
    jaguar: "Free (import a file)",
  },
  {
    what: "Automatic backtesting, no code",
    zella: "Pro, $59 a month (10 runs a month)",
    tv: "Strategy tester, but you write code",
    jaguar: "Free, as many runs as you like",
  },
  {
    what: "Replay past charts on minute candles",
    zella: "Included in paid plans",
    tv: "From about $15 a month",
    jaguar: "Free",
  },
  {
    what: "Indicators on one chart",
    zella: "Not offered",
    tv: "2 free, 25 on Premium (about $60 a month)",
    jaguar: "Up to 30, free",
  },
  {
    what: "Several charts in one window",
    zella: "Not offered",
    tv: "2 from about $15 a month, 8 on Premium",
    jaguar: "Up to 5, free",
  },
  {
    what: "Practise on live prices, with guardrails that stop bad trades",
    zella: "Not offered",
    tv: "Paper trading, no guardrails",
    jaguar: "Free",
  },
];

export function FreeVsPaid() {
  return (
    <section id="free" className="scroll-mt-24 py-24 md:py-32">
      <Container>
        <SectionHeading intro="Serious traders pay every month for tools that tell them why they win and lose. In Jaguar it's part of practising, and it's free.">
          What others charge for, <span className="dim">free in Jaguar</span>
        </SectionHeading>
        <Card glow={false} className="mx-auto mt-12 max-w-5xl overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <thead>
                <tr className="border-foreground/[0.08] border-b">
                  <th className="text-muted px-5 py-4 font-medium md:px-6">What you get</th>
                  <th className="text-muted px-4 py-4 font-medium">TradeZella</th>
                  <th className="text-muted px-4 py-4 font-medium">TradingView</th>
                  <th className="bg-brand/10 text-brand-ink px-5 py-4 font-semibold md:px-6">
                    Jaguar
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.what} className="border-foreground/[0.06] border-b last:border-b-0">
                    <td className="px-5 py-3.5 font-medium md:px-6">{r.what}</td>
                    <td className="text-muted px-4 py-3.5">{r.zella}</td>
                    <td className="text-muted px-4 py-3.5">{r.tv}</td>
                    <td className="bg-brand/[0.06] px-5 py-3.5 font-semibold md:px-6">
                      {r.jaguar}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <p className="text-muted mx-auto mt-5 max-w-3xl text-center text-xs leading-relaxed">
          Prices from their public monthly plans, December 2026; they may change. TradeZella pulls
          trades from your broker automatically, while Jaguar imports a file for now. TradeZella and
          TradingView are trademarks of their owners, and Jaguar isn&apos;t connected to either.
        </p>
      </Container>
    </section>
  );
}
