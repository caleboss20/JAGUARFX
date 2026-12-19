"use client";
/**
 * Registering to teach. A mentor may build a class without it; it is needed before the first
 * invite (the database refuses one otherwise). Then they can start at once with five
 * students, and this page says how to be verified, which takes the limit away.
 */
import { useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { useAccount } from "@/features/auth/auth-store";
import { cn } from "@/lib/utils";
import { addressOf } from "../../shared/class-places";
import { ClassTrail } from "../../shared/components/class-trail";
import { FLAT_CARD } from "../../shared/components/figures";
import { Opening } from "../../shared/components/opening";
import { EMPTY_REGISTRATION, SERVICES, type MentorMe } from "../../shared/server/mentors";
import { useRegistration } from "../use-registration";
import { RegisterForm } from "./register-form";

const DASHBOARD = addressOf({ at: "dashboard", example: false });

export function RegisterPage() {
  const account = useAccount();
  const { mentor, problem, look } = useRegistration();
  const [isEditing, setIsEditing] = useState(false);
  const page = () => {
    if (account === null)
      return <p className="text-muted text-[15px]">Log in to register as a mentor.</p>;
    if (mentor === undefined)
      return problem ? (
        <p role="alert" className="text-brand-ink text-[14px] font-medium">
          {problem}
        </p>
      ) : (
        <Opening />
      );
    if (mentor && !isEditing)
      return <Registered mentor={mentor} onEdit={() => setIsEditing(true)} />;
    return (
      <>
        <Title
          title="Tell us who you are"
          text="Students trust a mentor with their learning, so we ask before the first invite. It takes two minutes, and you can start right after."
        />
        <RegisterForm
          first={mentor?.about ?? { ...EMPTY_REGISTRATION, name: account?.name ?? "" }}
          isNew={!mentor}
          onSaved={async () => {
            await look();
            setIsEditing(false);
          }}
        />
      </>
    );
  };
  return (
    <div className="@container mx-auto max-w-3xl space-y-5 pb-6">
      <ClassTrail back={[{ label: "Class", href: DASHBOARD }]} here="Register as a mentor" />
      {page()}
    </div>
  );
}

const Title = ({ title, text }: { title: string; text: string }) => (
  <header>
    <h1 className="font-display text-3xl font-semibold tracking-tight md:text-[38px] md:leading-tight">
      {title}
    </h1>
    <p className="text-muted mt-2 max-w-xl text-[15px] leading-relaxed">{text}</p>
  </header>
);

/** Where they stand, and for a starter the way to be verified. */
function Registered({ mentor, onEdit }: { mentor: MentorMe; onEdit: () => void }) {
  if (mentor.standing === "stopped")
    return (
      <Title
        title="You can't teach on Jaguar"
        text="Jaguar stopped this account from teaching. Your own trading, journal and notes are untouched."
      />
    );
  if (mentor.standing === "verified")
    return (
      <Title
        title="You are verified"
        text="Students see that Jaguar checked who you are, and your classes have no starter limit."
      />
    );
  const [channel] = mentor.about.channels;
  return (
    <>
      <Title
        title="You can start teaching"
        text="As a starter mentor you can have 5 students, in all your classes together. More can ask to join: they wait for you."
      />
      <section className={cn(FLAT_CARD, "p-6 md:p-8")}>
        <h2 className="text-[17px] font-semibold">Get verified, for more students</h2>
        <p className="mt-2 text-[14.5px] leading-relaxed">
          Put this in the bio of your{" "}
          {channel ? (
            <>
              {SERVICES[channel.on]}, <bdi className="font-semibold">{channel.name}</bdi>
            </>
          ) : (
            "channel"
          )}
          , and leave it there until we have looked. It only shows that the channel is yours.
        </p>
        <p className="font-display tabular mt-4 text-[28px] leading-none font-bold tracking-tight select-all">
          {mentor.proof}
        </p>
        <p className="text-muted mt-5 max-w-lg text-[13.5px] leading-relaxed">
          Verified means you are who you say you are. It says nothing about how well you trade.
        </p>
      </section>
      <div className="flex flex-wrap items-center gap-4">
        <ButtonLink href={DASHBOARD} className="h-11 px-6 font-semibold">
          Go to your classes
        </ButtonLink>
        <button
          type="button"
          onClick={onEdit}
          className="text-[13.5px] font-medium underline underline-offset-2"
        >
          Change my answers
        </button>
      </div>
    </>
  );
}
