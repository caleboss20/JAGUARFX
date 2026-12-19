"use client";
/**
 * Where a mentor's link leads (/join/...). A student makes an account or logs
 * in, sees the class and its rules, types the code, and waits for the mentor.
 * It works on a phone, because that is where most links are opened, and says
 * early that trading needs a bigger screen.
 *
 * What shows, in order:
 *
 *   not signed in      make an account or log in, then straight back here
 *   link doesn't work  ask the mentor for a new one
 *   your own class     the mentor tried their own link
 *   never asked        the name and code form
 *   waiting, in or refused: says so; while waiting it looks for the answer
 *
 * Opening a link never joins anything by itself, and nothing about the class
 * shows before signing in: the database refuses to tell.
 */
import { useParams } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { Button, ButtonLink } from "@/components/ui/button";
import { useAccount } from "@/features/auth/auth-store";
import { accountsOn } from "@/lib/supabase";
import { LIMITS } from "../../shared/rules/class-rules";
import { askToJoin, lookAt, wordsOf } from "../../shared/server/class-server";
import { joinProblem, type ClassCard } from "../../shared/server/joining";
import { STANDING_TEXT } from "../../shared/server/mentors";
import { useLookAgain } from "../../shared/server/use-look-again";
import { ClassPreview } from "../../shared/components/class-preview";
import { Field } from "../../shared/components/form-field";

/** While they wait, the page looks for the mentor's answer this often. */
const LOOK_AGAIN_MS = 20_000;

/**
 * One address, several moments: no account, the class and its code, waiting, or in. Each has
 * its own part below.
 */
export function JoinPage() {
  const { link } = useParams<{ link: string }>();
  const account = useAccount();
  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-8 md:py-12">
      <Logo />
      <div className="mt-8 md:mt-12">
        {!accountsOn ? (
          <Message
            title="Joining isn't available here"
            text="This copy of Jaguar has no accounts."
          />
        ) : account ? (
          <Invited link={link} name={account.name} />
        ) : account === null ? (
          <NeedsAccount link={link} />
        ) : (
          <Opening />
        )}
      </div>
    </main>
  );
}

const Opening = () => (
  <p role="status" className="text-muted text-[15px]">
    Opening the invite...
  </p>
);

/** One heading and one line: every state of this page speaks the same way. */
function Message({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="max-w-lg">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-balance md:text-[38px] md:leading-tight">
        {title}
      </h1>
      <p className="text-muted mt-3 text-[15px] leading-relaxed">{text}</p>
      {children}
    </div>
  );
}

const OnAPhone = () => (
  <p className="text-muted mt-6 text-[13.5px] leading-relaxed md:hidden">
    You can join from a phone. To trade you&apos;ll need a tablet or laptop, because the chart needs
    the room.
  </p>
);

/** `next` brings them back here after signing up or logging in (safeNext in auth-rules.ts). */
function NeedsAccount({ link }: { link: string }) {
  const back = `?next=${encodeURIComponent(`/join/${link}`)}`;
  return (
    <Message
      title="A mentor invited you to their class"
      text="Make a free account or log in, and you'll come back here to see the class. Trading in Jaguar uses paper money, never real money."
    >
      <div className="mt-6 flex flex-wrap gap-2">
        <ButtonLink href={`/signup${back}`} className="h-11 px-6 font-semibold">
          Make a free account
        </ButtonLink>
        <ButtonLink href={`/login${back}`} variant="secondary" className="h-11 px-5">
          Log in
        </ButtonLink>
      </div>
      <OnAPhone />
    </Message>
  );
}

/** Someone signed in, with a link: finds the class and shows where they stand. */
function Invited({ link, name }: { link: string; name: string }) {
  /** undefined until the first answer; null when the link doesn't work. */
  const [card, setCard] = useState<ClassCard | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const look = useCallback(
    () =>
      lookAt(link).then(
        (found) => {
          setCard(found);
          setProblem(null);
        },
        (e) => setProblem(wordsOf(e)),
      ),
    [link],
  );
  const isWaiting = card?.status === "waiting";
  useLookAgain(look, isWaiting ? LOOK_AGAIN_MS : null);

  if (card === undefined && !problem) return <Opening />;
  if (card === undefined)
    return (
      <Message title="The class didn't load" text={problem ?? ""}>
        <Button onClick={look} className="mt-6 h-11 px-6">
          Try again
        </Button>
      </Message>
    );
  if (card === null)
    return (
      <Message
        title="This invite has ended"
        text="Links stop after some days, or when a mentor makes a new one. Ask your mentor for the new link and code."
      />
    );
  if (card.isMine)
    return (
      <Message
        title="This is your own class"
        text="Your invite works. Send this link to your students, and give them the code separately."
      >
        <ButtonLink href="/class" className="mt-6 h-11 px-6">
          Open your classes
        </ButtonLink>
      </Message>
    );
  return (
    <div className="grid items-start gap-8 md:grid-cols-[1fr_340px]">
      <Standing card={card} link={link} name={name} onAsked={look} />
      <ClassPreview draft={card.settings} problems={{}} title="The class" />
    </div>
  );
}

/** Where they stand with this class, and what they can do next. */
function Standing({
  card,
  link,
  name,
  onAsked,
}: {
  card: ClassCard;
  link: string;
  name: string;
  onAsked: () => Promise<void>;
}) {
  if (card.status === "waiting")
    return (
      <Message
        title="Your mentor has your request"
        text="You're in as soon as they say yes. Your class page shows when, and you can practise on your own account while you wait."
      >
        {/* The next step, so the page never ends in a dead end (found 19 Dec 2026). */}
        <ButtonLink href="/class" className="mt-6 hidden h-11 px-6 md:inline-flex">
          Go to your class page
        </ButtonLink>
      </Message>
    );
  if (card.status === "in")
    return (
      <Message
        title="You're in"
        text="Your mentor sees the trades you make for this class. Your own practice accounts stay private."
      >
        <ButtonLink href="/class" className="mt-6 hidden h-11 px-6 md:inline-flex">
          Open Jaguar
        </ButtonLink>
        <OnAPhone />
      </Message>
    );
  if (card.status === "refused")
    return (
      <Message
        title="You can't join this class"
        text="The mentor said no, or removed you. If you think it's a mistake, talk to them: they can still let you in."
      />
    );
  return <AskToJoin link={link} accountName={name} teacher={card.teacher} onAsked={onAsked} />;
}

/**
 * The name and code. The button waits for both, and the database checks them: it
 * stops someone who keeps guessing codes for an hour.
 */
function AskToJoin({
  link,
  accountName,
  teacher,
  onAsked,
}: {
  link: string;
  accountName: string;
  teacher: ClassCard["teacher"];
  onAsked: () => Promise<void>;
}) {
  const [name, setName] = useState(accountName.slice(0, LIMITS.name.max));
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = async () => {
    setBusy(true);
    try {
      const found = joinProblem(await askToJoin(link, code, name.trim()));
      setProblem(found);
      if (!found) await onAsked();
    } catch (e) {
      setProblem(wordsOf(e));
    }
    setBusy(false);
  };
  return (
    <Message
      title="Join this class"
      text="Check the class and its rules, then type the code your mentor gave you."
    >
      {/* Who is teaching, before they join: nobody should join blind. */}
      <p className="mt-3 text-[13.5px] leading-relaxed font-medium">{STANDING_TEXT[teacher]}</p>
      <form
        noValidate
        className="mt-6 max-w-sm space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
      >
        <Field
          id="join-name"
          label="Your name"
          hint="Only your mentor sees it. Use the name they know you by."
          dir="auto"
          autoComplete="name"
          maxLength={LIMITS.name.max}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          id="join-code"
          label="Code"
          placeholder="ABCD-2345"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={12}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        {problem && (
          <p role="alert" className="text-brand-ink text-[13.5px] font-medium">
            {problem}
          </p>
        )}
        <Button
          type="submit"
          disabled={busy || !code.trim() || !name.trim()}
          className="h-11 px-6 font-semibold"
        >
          {busy ? "One moment..." : "Ask to join"}
        </Button>
      </form>
      <OnAPhone />
    </Message>
  );
}
