"use client";
/** The picture of a post: fetched when it comes on screen, and a click shows it large. */
import { useRef, useState } from "react";
import { PictureViewer } from "@/components/ui/picture-viewer";
import { wordsOf } from "../server/class-server";
import { postPictureOf } from "../server/posts-server";
import { useOnScreen } from "./use-on-screen";

export function PostPicture({
  postId,
  alt,
  given,
}: {
  postId: string;
  alt: string;
  /** Already here: in the form's preview, and in the example class. */
  given?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [asked, setAsked] = useState<string | { problem: string } | null>(null);
  const [isLarge, setLarge] = useState(false);
  const fetched = given ?? asked;
  const load = () =>
    void postPictureOf(postId)
      .then((src) => setAsked(src ?? { problem: "This picture can't be shown." }))
      .catch((e) => setAsked({ problem: wordsOf(e) }));
  useOnScreen(box, fetched === null ? load : null);

  if (typeof fetched === "string")
    return (
      <>
        <button
          type="button"
          onClick={() => setLarge(true)}
          aria-label={`See it large: ${alt}`}
          className="block w-full cursor-zoom-in overflow-hidden rounded-2xl"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- it is in this page already, so there is nothing to optimise */}
          <img src={fetched} alt={alt} className="max-h-[560px] w-full object-contain" />
        </button>
        {isLarge && (
          <PictureViewer
            pictures={[fetched]}
            index={0}
            onIndex={() => {}}
            onClose={() => setLarge(false)}
          />
        )}
      </>
    );
  return (
    <div
      ref={box}
      className="bg-surface-raised dark:bg-surface text-muted grid h-64 place-items-center rounded-2xl text-[13px]"
    >
      {fetched ? (
        <span role="alert">
          {fetched.problem}{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            Try again
          </button>
        </span>
      ) : (
        "Loading the picture..."
      )}
    </div>
  );
}
