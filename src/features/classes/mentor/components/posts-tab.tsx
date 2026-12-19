"use client";
/**
 * A class's Posts tab: write to the whole class, and find anything written before. The form has
 * its own address (&view=posts&new=1), so Back closes it. Only a class with an invite is in the
 * database, so before that the page says what to do first.
 */
import { useState, type ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { addressOf } from "../../shared/class-places";
import { AskFirst } from "../../shared/components/ask-first";
import { studentCount } from "../../shared/components/words";
import { examplePosts } from "../../shared/example/example-posts";
import type { MentorClass, Student } from "../../shared/rules/class-rules";
import { draftOf, isForLater, type Post, type PostDraft } from "../../shared/posts/post";
import { PostCard } from "../../shared/posts/post-card";
import { PostLibrary } from "../../shared/posts/post-library";
import { usePosts } from "../../shared/posts/use-posts";
import { postPictureOf, removePost } from "../../shared/server/posts-server";
import { PostAnswers } from "./post-answers";
import { PostForm } from "./post-form";

type Props = {
  cls: MentorClass;
  students: Student[];
  now: number;
  example: boolean;
  /** The form is open. */
  adding: boolean;
  onNew: () => void;
  /** Back to the list. */
  onClose: () => void;
};

/** `isOpen`: students can join this class, so it is in the database. */
export function PostsTab({ isOpen, ...props }: Props & { isOpen: boolean }) {
  if (isOpen || props.example) return <Posts {...props} />;
  return (
    <Note title="Invite your students first">
      Posts go to the students in this class. Make the link and code on Today, and this page opens.
      <br />
      <ButtonLink
        href={addressOf({ at: "class", classId: props.cls.id, example: false })}
        className="mt-4 h-10 px-5 font-semibold"
      >
        Go to Today
      </ButtonLink>
    </Note>
  );
}

function Posts({ cls, students, now, example, adding, onNew, onClose }: Props) {
  const [sample] = useState(() =>
    example ? examplePosts(now, "mentor", students.length) : undefined,
  );
  const library = usePosts(cls.id, sample);
  const at = Math.max(now, library.readAt);
  /** An old post to start the form from. */
  const [from, setFrom] = useState<PostDraft | undefined>(undefined);
  const by = `${cls.mentorName}, ${cls.name}`;

  if (adding && !example)
    return (
      <PostForm
        cls={cls}
        by={by}
        now={now}
        studentCount={students.length}
        from={from}
        onCancel={() => {
          setFrom(undefined);
          onClose();
        }}
        onPosted={() => {
          setFrom(undefined);
          void library.look();
          onClose();
        }}
      />
    );

  const writeAgain = async (post: Post) => {
    // The list doesn't carry pictures. Without it the post can still be used again.
    const picture = post.hasPicture ? await postPictureOf(post.id).catch(() => null) : null;
    setFrom({ ...draftOf(post), picture: picture?.split(",")[1] ?? null });
    onNew();
  };
  return (
    <PostLibrary
      library={library}
      canSave={false}
      empty={
        <Note title="Nothing posted yet">
          A thought for the morning, a short lesson, a screenshot of your chart, or a page every
          student fills in. Old posts stay here, easy to find.
        </Note>
      }
    >
      {(post) => (
        <PostCard
          key={post.id}
          post={post}
          by={by}
          now={at}
          actions={
            !example && (
              <>
                <button
                  type="button"
                  onClick={() => void writeAgain(post)}
                  className="text-muted hover:text-foreground text-[13px] font-medium underline underline-offset-2"
                >
                  Use again
                </button>
                <AskFirst
                  action="Take back"
                  title={`Take back "${post.title || "this post"}"?`}
                  text="Students won't see it any more, and you won't see their answers. Someone may have read it already."
                  yes="Take it back"
                  no="Keep it"
                  onYes={() =>
                    void library
                      .change(post, null, () => removePost(post.id))
                      // The months and topics count one less now.
                      .then(library.look)
                  }
                />
              </>
            )
          }
        >
          {post.counts && !isForLater(post, at) && (
            <p className="text-muted tabular text-[13px]">
              Seen by {studentCount(post.counts.seen)}
              {post.lines.length > 0 && `, filled in by ${post.counts.filled}`}
            </p>
          )}
          {!example && hasAnswers(post) && <PostAnswers post={post} students={students} />}
        </PostCard>
      )}
    </PostLibrary>
  );
}

const hasAnswers = ({ counts }: Post) =>
  !!counts && (counts.filled > 0 || counts.tapped.some((n) => n > 0));

const Note = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="bg-surface max-w-2xl rounded-2xl p-6">
    <p className="text-[16px] font-semibold">{title}</p>
    <div className="text-muted mt-1 max-w-md text-[13.5px] leading-relaxed">{children}</div>
  </div>
);
