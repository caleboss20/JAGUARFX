/** The mentor's questions with what a student wrote. Shown as plain text: it is typed by someone else. */
export function Replies({ questions, replies }: { questions: string[]; replies?: string[] }) {
  if (questions.length === 0 || !replies) return null;
  return (
    <dl className="border-border mt-3 space-y-2.5 border-l-2 pl-3.5 text-[13px] leading-relaxed">
      {questions.map((q, i) => (
        <div key={q}>
          <dt dir="auto" className="text-muted text-[12.5px]">
            {q}
          </dt>
          <dd dir="auto" className="break-words">
            {replies[i] || <span className="text-brand-ink font-medium">Left empty</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
