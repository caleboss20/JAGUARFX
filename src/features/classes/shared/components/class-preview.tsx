/**
 * The class as a student sees it before joining (join-page.tsx). In the mentor's
 * form it takes shape while they type. Parts that aren't filled in well yet say so calmly or stay out.
 */
import { marketName, type ClassDraft } from "../rules/class-rules";
import { lessonText } from "../rules/class-time";
import { languageName } from "../rules/languages";
import { ruleProblems, rulesText, type Problems } from "../rules/trade-rules";

/** More markets than this are counted, not listed. */
const MARKETS_NAMED = 4;

/** Text typed by a mentor is shown as plain text, never as a link. */
export function ClassPreview({
  draft: d,
  problems,
  title = "What students see before they join",
}: {
  draft: ClassDraft;
  problems: Problems<ClassDraft>;
  title?: string;
}) {
  const rules = Object.keys(ruleProblems(d)).length > 0 ? ["Not finished yet"] : rulesText(d);
  return (
    <aside aria-label={title} className="bg-surface-raised rounded-2xl p-6 @3xl:sticky @3xl:top-6">
      <p className="text-muted text-[12.5px]">{title}</p>
      <p dir="auto" className="mt-3 text-[20px] leading-snug font-semibold break-words">
        {d.name || "Your class"}
      </p>
      <p className="text-muted text-[13.5px] break-words">
        with <bdi>{d.mentorName || "your name"}</bdi>
      </p>
      {d.about && (
        <p dir="auto" className="mt-3 text-[13.5px] leading-relaxed break-words">
          {d.about}
        </p>
      )}
      <p className="font-display tabular mt-5 text-[32px] leading-none font-semibold tracking-tight">
        {problems.startingBalance ? "$" : `$${d.startingBalance.toLocaleString("en-US")}`}
      </p>
      <p className="text-muted mt-1.5 text-[12.5px]">paper money to start with</p>

      <dl className="border-border mt-5 space-y-3 border-t pt-5 text-[13px]">
        <Row name="Markets" value={marketsText(d.markets)} />
        {d.strategies.length > 0 && <Row name="Strategies" value={d.strategies.join(", ")} />}
        <Row name="Rules" value={rules.length > 0 ? rules : "No rules"} />
        {d.questions.length > 0 && <Row name="Checklist" value={d.questions} />}
        {d.levels.length > 0 && (
          <Row
            name="Levels"
            value={d.levels.map((l, i) => `${i + 1}. ${l.name || "No name yet"}`)}
          />
        )}
        <Row
          name="Lessons"
          value={(!problems.lessons && lessonText(d.lessons, d.timeZone)) || "No fixed days"}
        />
        <Row name="Language" value={languageName(d.language)} />
        <Row
          name="Joining"
          value={d.approveStudents ? "The mentor approves each student" : "Open to the link"}
        />
      </dl>

      <div className="border-border mt-5 border-t pt-4 text-[13px] leading-relaxed">
        <p className="font-semibold">Your mentor sees class trades only.</p>
        <p className="text-muted">Your own practice accounts stay private.</p>
      </div>
    </aside>
  );
}

function Row({ name, value }: { name: string; value: string | string[] }) {
  return (
    <div className="grid grid-cols-[76px_1fr] gap-2">
      <dt className="text-muted">{name}</dt>
      <dd className="tabular space-y-1 font-medium">
        {[value].flat().map((line) => (
          <p key={line} className="first-letter:uppercase">
            {line}
          </p>
        ))}
      </dd>
    </div>
  );
}

function marketsText(markets: string[]): string {
  if (markets.length === 0) return "All markets";
  const named = markets.slice(0, MARKETS_NAMED).map(marketName).join(", ");
  const more = markets.length - MARKETS_NAMED;
  return more > 0 ? `${named} and ${more} more` : named;
}
