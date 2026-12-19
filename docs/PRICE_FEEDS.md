# Licensed prices and gold: how to get there

**Today:** fine for free practice, not for a paid product. Crypto is Binance's public feed, four forex pairs Kraken's, the
rest of forex Yahoo's unofficial feed. Gold is off since 12 Dec 2026: our stand-in was about $20 away from real gold.

**What the licence must allow, in writing:** showing live prices to our users inside our product (display, or
"redistribution"); using them to fill practice orders; keeping history for replays; a free tier with many users.

Leads from one search on 19 Dec 2026. None is confirmed:

| Supplier               | What was found                                                                                                                                                 | Still to ask                                        |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Twelve Data            | Has gold spot. Its gold page says no extra commercial licence is needed; its forex help page says passing data on needs a separate agreement. They don't agree | Which holds for XAU/USD and forex shown in our app? |
| TraderMade             | Gold and forex, live feed (WebSocket)                                                                                                                          | Display terms and price                             |
| EODHD                  | Gold history, "from $19.99"                                                                                                                                    | Live or delayed? Display rights?                    |
| Pyth, Polygon, Finnhub | Nothing about rights found                                                                                                                                     | Everything                                          |

**The message to send** (the founder sends it, from their own address):

> Hello. We run a web app where people practise trading with paper money. No real orders. We want to show live XAU/USD and
> 12 forex pairs to our users, use those prices to fill practice orders, and keep candles for replay. Today we have fewer
> than 100 users; we hope for 5,000 within a year, most of them free. Which plan allows this, what does it cost at 100,
> 1,000 and 5,000 users, and can you confirm the display rights in writing?

Check the numbers of users before sending. **Then:** compare their gold with a broker's for a week (the $20 gap is why ours
is off), and only then switch gold on. The app takes a new supplier through one adapter (`features/market`), so the choice
can change later.
