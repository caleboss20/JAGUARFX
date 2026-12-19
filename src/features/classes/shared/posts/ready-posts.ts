/**
 * Posts a mentor can start from. Everything in them can be changed, and nothing is sent by
 * itself. The words are Jaguar's own: never copy a real mentor's post in here.
 */
import { EMPTY_DRAFT, type PostDraft } from "./post";

export type ReadyPost = { name: string; about: string; draft: PostDraft };

const make = (name: string, about: string, draft: Partial<PostDraft>): ReadyPost => ({
  name,
  about,
  draft: { ...EMPTY_DRAFT, ...draft },
});

export const READY_POSTS: ReadyPost[] = [
  make("Daily motivation", "A flyer and a few words", {
    title: "One good decision at a time",
    words:
      "Nobody wins every trade. What you control is the next decision: the plan, the risk, and when to stop.\n\nA loss that followed your plan is a good day's work.",
    topic: "Mindset",
    style: "amber",
    choices: ["I'm in today"],
  }),
  make("A short lesson", "One idea, and did it happen to you?", {
    title: "Let the candle finish",
    words:
      "Price can push through your level and be back before the candle closes. Traders who jump in early are left holding the wrong side.\n\n→ Wait for the close beyond your level\n→ Closed back inside? Then nothing broke, and there is no trade\n\nWaiting for one candle costs nothing.",
    topic: "Entries",
    choices: ["It has happened to me", "Not yet"],
  }),
  make("One-page trading plan", "Lines every student fills in", {
    title: "My trading plan",
    words: "Short enough to read before every trade. Fill in each line in your own words.",
    topic: "Plan",
    lines: [
      { label: "What I trade", hint: "Gold only" },
      { label: "When I trade", hint: "London session, 8:00 to 11:00" },
      { label: "My setup", hint: "Break of structure, then a retest" },
      { label: "Risk per trade", hint: "1% of my account" },
      { label: "Daily stop", hint: "Two losses and I'm done" },
      { label: "Trade management", hint: "Stop to entry at 1R, close at 2R" },
      { label: "When I don't trade", hint: "Big news, or when I'm angry" },
    ],
  }),
  make("Before the week starts", "What to watch, with your screenshot", {
    title: "This week",
    words:
      "What I'm watching:\n→ \n\nWhat would change my mind:\n→ \n\nMark your own chart before you read mine again.",
    topic: "Week ahead",
  }),
];
