/**
 * The Guide's words: Jaguar explained for someone who knows nothing about
 * trading yet. Short sentences, everyday words, a real example for every
 * rule, and the reason behind it. Kept apart from the page so the words are
 * easy to read and change in one place.
 */
import {
  APEX_COOL_OFF_MIN,
  APEX_DAILY_LOSS_PERCENT,
  APEX_MAX_RISK_PERCENT,
  APEX_WILD_DAYS,
} from "@/features/trade/apex";

export type Level = {
  id: "cub" | "wild" | "apex";
  name: string;
  oneLine: string;
  forWho: string;
  money: string;
  facts: { q: string; a: string }[];
};

export const LEVELS: Level[] = [
  {
    id: "cub",
    name: "Cub",
    oneLine: "A safe place to learn. Nothing here can really hurt you.",
    forWho: "You're new, or you want to try something without pressure.",
    money: "Pretend money, any size from $10 to $100,000.",
    facts: [
      {
        q: "Can I start again?",
        a: "Yes, any time, as many times as you want. Mistakes in Cub are how you learn.",
      },
      {
        q: "Which amount should I pick?",
        a: "Any. Small amounts ($10 to $100) are what most new traders can really put in a real account. The big ones ($5,000 to $100,000) are prop-firm sizes, if you want to practise a challenge-sized account.",
      },
      {
        q: "What do I do here?",
        a: "Learn to place a trade, set a stop loss, keep a journal and follow your rules. Every closed trade can be explained to you in plain words: click its result in Closed positions.",
      },
    ],
  },
  {
    id: "wild",
    name: "Wild",
    oneLine: "Pretend money, but you treat it like your own.",
    forWho: "You know the basics and want your choices to count.",
    money:
      "What you'd really deposit, from $10 up to $100,000. You also say where it comes from and how long it took to save.",
    facts: [
      {
        q: "What's different from Cub?",
        a: "Wild is like a real account. Cub lets you reset any time; Wild never does. No reset, no top-up, no delete, from the first second. If you blow it, it's written on your record, and your daily streak goes back to zero.",
      },
      {
        q: 'What is "blown"?',
        a: "If you lose 90% of the money (for example $50 goes down to $5), the account is blown. You can't trade on it anymore. It stays on your record. You can open a new Wild account the same day.",
      },
      {
        q: "Can I have two Wild accounts?",
        a: "No. One at a time, like one real account you grow for a long time. A new one opens only if the current one is blown.",
      },
      {
        q: "Can I reset it or add money?",
        a: "No. Wild is locked from the first second, like a real account: the money you start with is the money you have. Only two things end it: blowing it (on your record), or graduating to Apex: 30 days in a row above your line (10% under your start), trading on at least 10 different days, ending at least 5% up. Want to experiment freely? That's what Cub is for.",
      },
    ],
  },
  {
    id: "apex",
    name: "Apex",
    oneLine: "The closest thing to real money, without risking real money.",
    forWho: "You survived Wild and want to prove you're ready for a real account.",
    money: "Exactly what you grew in Wild. No more, no less.",
    facts: [
      {
        q: "How do I get to Apex?",
        a: `You "graduate" from Wild. You need 4 things: your Wild account is at least ${APEX_WILD_DAYS} days old, it's not blown, it has at least as much money as when you started it, and it has no open trades. Then you answer 4 quick questions about the rules.`,
      },
      {
        q: "What happens to my Wild money?",
        a: "It moves into Apex. If your Wild account grew from $50 to $65, Apex starts with $65. Your Wild account closes and goes on your record as a win.",
      },
      {
        q: "Can I add money?",
        a: "Only one way: a monthly deposit you choose once, when Apex opens (or none). It arrives by itself every month on the same day. You can never change it.",
      },
      {
        q: "Can I start Apex again?",
        a: "No. Apex is locked from the first second. If you lose 30% of what you put in, it's blown: on your record, your streak goes to zero, and Apex stays closed for 30 days. You start a new Wild account and climb again.",
      },
    ],
  },
];

export type Rule = {
  title: string;
  /** In one simple sentence. */
  simple: string;
  /** A small story with real numbers. */
  example: string;
  why: string;
  /** "broker": real brokers work like this too. "training": Jaguar's own rule, to build the habit. */
  kind: "broker" | "training";
};

export const APEX_RULES_SIMPLE: Rule[] = [
  {
    title: `${APEX_MAX_RISK_PERCENT}% a trade`,
    simple: `One trade can never lose more than ${APEX_MAX_RISK_PERCENT}% of your money.`,
    example: `You have $100. ${APEX_MAX_RISK_PERCENT}% of $100 is $2. So if your stop loss would lose more than $2, Jaguar says no. You can fix it with a smaller size or a stop loss closer to your entry.`,
    why: "One bad trade should never hurt you badly. Even 10 losses in a row leave most of your money.",
    kind: "training",
  },
  {
    title: `${APEX_DAILY_LOSS_PERCENT}% a day`,
    simple: `If you lose ${APEX_DAILY_LOSS_PERCENT}% in one day, you stop until tomorrow.`,
    example: `You start the day with $100. You lose $3, then $2. That's $5, which is ${APEX_DAILY_LOSS_PERCENT}%. Trading is closed until tomorrow.`,
    why: "Bad days happen to everyone. The danger is trying to fix a bad day by trading more. Stopping protects you from yourself.",
    kind: "training",
  },
  {
    title: `${APEX_COOL_OFF_MIN} minutes off after a loss`,
    simple: `After a losing trade, you wait ${APEX_COOL_OFF_MIN} minutes before the next one.`,
    example: `Your trade hits its stop loss at 2:00. You feel angry and want to jump back in. You can't until 2:${APEX_COOL_OFF_MIN}.`,
    why: "After a loss, people want to \"win it back\" fast. That's called revenge trading, and it's the fastest way to lose an account.",
    kind: "training",
  },
  {
    title: "Type what you could lose",
    simple: "Before every order, you type how much you'd lose if it goes wrong.",
    example:
      'The order screen says you could lose $1.84. You type "1.84". Only then can you press Place.',
    why: "Clicking is easy. Typing the number makes you feel it, like real money. That pause is where good decisions happen.",
    kind: "training",
  },
  {
    title: "A wider stop shows its cost first",
    simple:
      "Like a real broker, you can move your stop further away. But first Jaguar shows how many more dollars you could lose and asks you to confirm. It can never go past 2% of your balance, and every move is noted in your journal.",
    example:
      'You bought at 100 with a stop at 95, risking $20. Price falls to 96 and you drag the stop to 92. Jaguar asks: "This trade can now lose $32 instead of $20. Move it?" You decide, and the journal remembers.',
    why: "People hold losing trades hoping they come back, and they lose far more than planned. A stop you can't move away stops that habit. A real broker lets you move your stop anywhere, so the habit you build here is what protects you there.",
    kind: "training",
  },
  {
    title: "Orders take a moment",
    simple: "Your order takes about a second, and fills at the price when it arrives.",
    example:
      "You click Buy at 1.0820. One second later the price is 1.0821, so you buy at 1.0821. Sometimes it's better, sometimes worse.",
    why: "Real brokers work like this. Learning it here means no surprise later.",
    kind: "broker",
  },
  {
    title: "News costs more",
    simple: "Near big news, the cost of a trade (the spread) is 3 times bigger.",
    example:
      "A big US report comes out at 1:30. Between 1:25 and 1:35, every market order costs 3 times more to open.",
    why: "When big news hits, real prices jump and brokers widen their prices. Many beginners lose money right there.",
    kind: "broker",
  },
  {
    title: "Say what the money is",
    simple: "You write what this money would be in your real life.",
    example:
      'You write "my transport money for two months". When you lose $3, Jaguar says: "That\'s 5% of my transport money for two months."',
    why: '"$3" feels like nothing. "Part of my transport money" feels real. Your brain treats money differently when it has a name.',
    kind: "training",
  },
  {
    title: "A statement every month",
    simple: "Every month you see one honest line: how you started, how you ended.",
    example: "December: started $65, deposits +$10, 12 trades, 7 won, ended $81.",
    why: "Looking at a whole month shows you the truth. One good day can hide a bad month.",
    kind: "broker",
  },
];

export const WORDS: { word: string; simple: string }[] = [
  {
    word: "Buy (long)",
    simple: "You think the price will go up. You make money if it rises.",
  },
  {
    word: "Sell (short)",
    simple: "You think the price will go down. You make money if it falls.",
  },
  {
    word: "Stop loss",
    simple:
      "The price where your trade closes by itself to stop a bigger loss. Like a seat belt. Every trade in Jaguar needs one.",
  },
  {
    word: "Take profit",
    simple: "The price where your trade closes by itself to keep your win.",
  },
  {
    word: "Risk",
    simple: "How much you could lose if the trade hits your stop loss.",
  },
  {
    word: "Spread",
    simple:
      "The small gap between the buy price and the sell price. It's what the broker earns. That's why a new trade starts a little negative.",
  },
  {
    word: "Slippage",
    simple:
      "When your trade closes a little past your price, because the price jumped. Real brokers have it too.",
  },
  {
    word: "Breakeven",
    simple:
      'Moving your stop loss to the price you entered, so the trade ends at about $0 if it turns. "About", because spread and slippage can move it a few cents.',
  },
  {
    word: "Take profit in parts",
    simple:
      "Closing one trade in pieces: for example half when you've made what you risked (1R), the rest at your target. You bank some profit early and still catch the big move. The order ticket works it out on your own order before you place it.",
  },
  {
    word: "Lot",
    simple:
      "How big a forex or gold trade is. 1 lot is big; 0.01 is small. Jaguar works out the size for you from your risk.",
  },
  {
    word: "Cent account",
    simple:
      'An account where trades can be 100 times smaller than normal. Without it, the smallest forex trade risks about $2, too much for a $65 account. Jaguar uses it by itself for accounts under $1,000, like real brokers do for small accounts. See "I\'m confused" below for an example.',
  },
  {
    word: "Leverage",
    simple:
      "Lets you open a trade bigger than your money. It doesn't change how much you lose at your stop loss, but it makes things move faster.",
  },
  {
    word: "Blown",
    simple:
      "An account that lost too much (Wild: 90%, Apex: 30%). It stops and goes on your record.",
  },
  {
    word: "Record",
    simple:
      "Your history in Wild and Apex: every blown account, every restart, every graduation. It never disappears.",
  },
  {
    word: "Streak",
    simple:
      "How many days in a row you traded or practised. Miss a day, or blow an account, and it starts again from zero.",
  },
];

export const CONFUSED: { q: string; a: string }[] = [
  {
    q: "I moved my stop to breakeven, but I still lost a few cents. Why?",
    a: "Breakeven means about $0, not exactly $0. When the price came back, it jumped a tiny bit past your entry before your trade closed (slippage), and you also paid the spread. Click the result of that trade in Closed positions to see exactly what happened.",
  },
  {
    q: "Why can't I trade right now?",
    a: "One of these is probably true: you reached your daily loss limit (wait until tomorrow), you're in the 15-minute cool-off after a loss (Apex), you reached your trades for today, or the account is blown. The Trade screen tells you which one.",
  },
  {
    q: "Can I move my stop further away in Apex? Is it the same at a real broker?",
    a: 'No, a real broker lets you move your stop anywhere, even further away. That freedom is exactly how many traders lose big: the price comes near the stop, they move it "just a bit", then again, and a small loss becomes a big one. So Apex works like a real broker but makes the cost visible: before a stop moves further away you see the extra dollars at risk and confirm, it can never pass 2% of your balance, and the journal notes every move. Want a hard lock? Turn on "stops only get tighter" on the Apex screen.',
  },
  {
    q: "Why did my Apex order take a second?",
    a: "On purpose. Real brokers need a moment too, and your order fills at the price when it arrives. If the price passed your stop loss in that second, nothing opens.",
  },
  {
    q: "How do I get to Apex?",
    a: `Keep your Wild account alive for ${APEX_WILD_DAYS} days, don't let it fall below what you started with, close any open trades, then answer 4 quick questions. Your Wild money moves into Apex.`,
  },
  {
    q: "My Wild account is below where I started. Can I still graduate?",
    a: "Not yet. Grow it back to at least where you started. Apex is earned by surviving and by not losing.",
  },
  {
    q: "What if I blow my Wild account?",
    a: "It goes on your record, your streak goes to zero, and you can open a new Wild account right away. The 30 days start again from day 1.",
  },
  {
    q: "What is a cent account, and why do my trades say 0.0003 lots?",
    a: "Forex is bought in big blocks called lots. The smallest normal size is 0.01 lot, which is 1,000 euros of EUR/USD. With a stop loss 20 pips away, that smallest trade risks about $2. If you have $65, the 2% rule lets you risk only $1.30, so with normal lots the trade would be impossible: even the smallest one is too big. Real brokers fix this with a cent account, where everything is 100 times smaller: the smallest trade is 10 euros instead of 1,000. Jaguar does the same for every account under $1,000, by itself. So when Jaguar says 0.0003 lots, it means a tiny trade of 30 euros, sized so that hitting your stop loss costs you exactly what you chose to risk. Nothing to switch on. At $1,000 and above, sizes go back to normal lots.",
  },
  {
    q: 'What does "take profit in parts" do to my trade?',
    a: "Say you buy Bitcoin at 100,000 with your stop at 99,000 (you risk $100) and your target at 102,000. With \"Half at 1R\": when price reaches 101,000, half the trade closes and you bank +$50, and your stop moves to 100,000, so the rest can't lose any more. If price then reaches 102,000, the other half closes for +$100: +$150 in total, one trade in your journal. If price turns back after 101,000 instead, you still keep the +$50. With one target you'd make +$200 at the top, but lose $100 if price turns first. The order ticket shows this with your own numbers before you place the order.",
  },
  {
    q: "Is any of this real money?",
    a: "No. Everything in Jaguar is pretend money with real prices. That's the point: you make your mistakes here, not with your savings.",
  },
];
