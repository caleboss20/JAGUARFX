/**
 * Posts a mentor can start from. Everything in them can be changed, and nothing is sent by
 * itself. The words are Jaguar's own: never copy a real mentor's post in here. They teach a
 * habit and promise nothing: no "this always works", and no buy or sell.
 */
import { EMPTY_DRAFT, type PostDraft } from "./post";

/** Each has a flyer, so its card shows what it is about. */
export type ReadyPost = { name: string; about: string; draft: PostDraft };

const make = (name: string, about: string, draft: Partial<PostDraft>): ReadyPost => ({
  name,
  about,
  draft: { ...EMPTY_DRAFT, ...draft },
});

export const READY_POSTS: ReadyPost[] = [
  make("Mark the Asian range", "A morning routine before London", {
    title: "Two lines before London opens",
    words:
      "Mark the highest and lowest price of the Asian session on your chart.\n\nMany stops sit just outside that range. When London starts, price often reaches past one side first, and the first break can be a trap.\n\n→ Price goes past your line and closes back inside: the break failed\n→ Price closes outside and stays there: the break is holding\n→ Neither: wait\n\nIt doesn't happen every day. The lines show you where to look, not what to do.",
    style: "ink",
    art: "range",
    topic: "Routine",
    choices: ["I'll mark it today", "Already done"],
  }),
  make("Stop watching the money", "Judge the trade by the chart", {
    title: "Watch the chart, not the money",
    words:
      "When the profit number moves, it is easy to forget why you took the trade. A little up and you want to close. A little down and you want to move the stop.\n\nFor your next trade:\n→ Set the stop and the target before you enter\n→ Look at the chart only when a candle closes\n→ Count the result when the trade is over, not before\n\nA level got you in. Let a level get you out.",
    style: "violet",
    art: "cover",
    topic: "Mindset",
    choices: ["Guilty", "I'm working on it", "Not me"],
  }),
  make("After a loss", "Stop the next bad trade", {
    title: "The trade after a loss",
    words:
      "The loss isn't the danger. The trade you take five minutes later often is.\n\n→ Step away from the chart\n→ Write one line: did I follow my plan?\n→ Come back only for a setup that is in your plan\n\nSame risk as before. Never bigger to win it back.",
    style: "sky",
    art: "pause",
    topic: "Mindset",
    choices: ["I needed this", "I did this today"],
  }),
  make("Risk first", "Before every entry", {
    title: "How much can this trade cost you?",
    words:
      "Answer that before you think about how much it can make.\n\n→ Put the stop where your idea is wrong, not where the loss feels small\n→ Then choose the size that fits your risk\n→ If the size feels too small, the trade is too big for your account\n\nAsk yourself: could I lose this ten times in a row and still trade?",
    style: "amber",
    art: "risk",
    topic: "Risk",
    choices: ["I check this every time", "I'll start today"],
  }),
  make("News day", "Before a big release", {
    title: "Big news today",
    words:
      "What comes out, and when:\n→ \n\nSpreads can widen and stops can fill at a worse price.\n\nNo trade is a good choice too. If you do trade, decide before the news, not during it.",
    style: "ink",
    art: "news",
    topic: "Routine",
    choices: ["I'm staying out", "I have a plan"],
  }),
  make("Friday review", "Lines about the week", {
    title: "Look back before you look ahead",
    words: "Five honest minutes. It isn't about the money you made.",
    style: "violet",
    art: "review",
    topic: "Review",
    lines: [
      { label: "My best decision", hint: "I waited for the close on Tuesday" },
      { label: "The rule I broke most", hint: "Moved my stop twice" },
      { label: "What I felt before my worst trade", hint: "I wanted to win it back" },
      { label: "One thing for next week", hint: "Two trades a day, no more" },
    ],
  }),
  make("Daily motivation", "A flyer and a few words", {
    title: "One good decision at a time",
    words:
      "Nobody wins every trade. What you control is the next decision: the plan, the risk, and when to stop.\n\nA loss that followed your plan is a good day's work.",
    style: "amber",
    art: "climb",
    topic: "Mindset",
    choices: ["I'm in today"],
  }),
  make("A short lesson", "One idea, and did it happen to you?", {
    title: "Let the candle finish",
    words:
      "Price can push through your level and be back before the candle closes. Traders who jump in early are left holding the wrong side.\n\n→ Wait for the close beyond your level\n→ Closed back inside? Then nothing broke, and there is no trade\n\nWaiting for one candle costs nothing.",
    style: "sky",
    art: "close",
    topic: "Entries",
    choices: ["It has happened to me", "Not yet"],
  }),
  make("One-page trading plan", "Lines every student fills in", {
    title: "My trading plan",
    words: "Short enough to read before every trade. Fill in each line in your own words.",
    style: "amber",
    art: "page",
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
    style: "sky",
    art: "paths",
    topic: "Week ahead",
  }),
];
