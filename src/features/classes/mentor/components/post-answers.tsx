"use client";
/** Under a post: who tapped which button, and the pages students filled in. Asked for on a click. */
import { useState } from "react";
import { Face } from "../../shared/components/face";
import type { Student } from "../../shared/rules/class-rules";
import type { Post, PostAnswer } from "../../shared/posts/post";
import { wordsOf } from "../../shared/server/class-server";
import { answersTo } from "../../shared/server/posts-server";

export function PostAnswers({ post, students }: { post: Post; students: Student[] }) {
  const [answers, setAnswers] = useState<PostAnswer[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const load = async () => {
    try {
      setAnswers(await answersTo(post.id));
      setProblem(null);
    } catch (e) {
      setProblem(wordsOf(e));
    }
  };
  const people = new Map(students.map((s) => [s.id, s]));
  return (
    <div>
      <button
        type="button"
        aria-expanded={answers !== null}
        onClick={() => (answers ? setAnswers(null) : void load())}
        className="text-[13.5px] font-semibold underline underline-offset-2"
      >
        {answers ? "Hide the answers" : "See who answered"}
      </button>
      {problem && (
        <p role="alert" className="text-brand-ink mt-2 text-[13px] font-medium">
          {problem}
        </p>
      )}
      {answers && (
        <ul className="mt-4 space-y-5">
          {answers.map((a) => {
            // Someone who joined a moment ago isn't in the list yet.
            const student = people.get(a.student) ?? {
              id: a.student,
              name: "A student",
              trades: [],
            };
            const tapped = a.choice === null ? undefined : post.choices[a.choice];
            return (
              <li key={a.student} className="flex gap-3">
                <Face student={student} />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px]">
                    <bdi className="font-semibold">{student.name}</bdi>
                    {tapped && (
                      <span className="text-muted">
                        {" "}
                        tapped <bdi>{tapped}</bdi>
                      </span>
                    )}
                  </p>
                  {a.page && (
                    <dl className="mt-2 grid grid-cols-[minmax(0,150px)_minmax(0,1fr)] gap-x-5 gap-y-1.5 text-[13.5px]">
                      {post.lines.map((l, i) => (
                        <div key={i} className="contents">
                          <dt dir="auto" className="text-muted">
                            {l.label}
                          </dt>
                          <dd dir="auto" className="[overflow-wrap:anywhere]">
                            {a.page?.[i] || <span className="text-muted">Left empty</span>}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
