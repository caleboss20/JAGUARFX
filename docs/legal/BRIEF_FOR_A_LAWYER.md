# Privacy and terms: a brief for a lawyer

**Not legal advice and not a policy.** It lists what Jaguar really does, so a lawyer can write the privacy policy and the
terms faster. Nothing here is shown to users. Written 19 Dec 2026 from the code.

## Urgent

Ghana's Data Protection Commission says every organisation that collects or processes personal data in Ghana must
register with it, and that processing without registering is an offence (Act 843, sections 27, 56 and 97). **Ask first: must
Jaguar register now, as a student's project with sign-ups open, and how?** Fees weren't found; the Commission sets them by
size. Sources: https://dataprotection.org.gh/compliance/ and https://dataprotection.org.gh/registration/

## What Jaguar keeps

| What                                                                       | Where                                                       | Who can see it                                  |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------- |
| Name, email, password (kept by the sign-in service, never seen by us)      | Supabase                                                    | The person                                      |
| Profile photo                                                              | Supabase storage; anyone with its exact address can open it | A class, if the person chose to show it         |
| Paper trades, journal, notes, drawings, plans, settings                    | The person's browser, and Supabase once signed in           | The person                                      |
| Class trades: market, prices, times, risk %, result %, order type, answers | Supabase                                                    | That class's mentor                             |
| Balance when a class trade opened                                          | Supabase                                                    | Nobody but the person (not shown to the mentor) |
| Address of a device for alerts                                             | Supabase                                                    | Nobody                                          |
| Broker history a person imports                                            | Their browser and Supabase                                  | The person                                      |
| Coming: mentors' registration, replies, reports                            | Supabase                                                    | See CLASS_TRUST_PLAN.md                         |

No real money, no card details, no bank details. No advertising and no tracking tool was found in the code.

## Who helps us run it

Supabase (accounts and data), Vercel (the website), Google (sign-in, if chosen), the push services of Google, Apple,
Mozilla and Microsoft (alerts). Prices and news come from outside suppliers; crypto prices are fetched by the person's own
browser, so that supplier sees their internet address.

## Questions for the lawyer

1. Registering in Ghana: when, as what, and what does it cost?
2. Minimum age, for accounts and for classes. What proof is enough?
3. The mentor as a second party: what may they do with students' trades, and what must they promise?
4. Data kept outside Ghana: what must we say or sign?
5. Deleting an account: what must go, and may reports be kept without names?
6. Wording that keeps Jaguar education: "paper money only", no advice, no promise of profit.
7. Mentors who post live setups: is that a trading signal that needs a licence, in Ghana and in the students' countries?
8. What "verified mentor" may and may not promise.
9. Students in the EU, UK or US: what changes?

## What we can build meanwhile

A page for each text, a link at sign-up and in the footer, a record of which version a person accepted, "download my data"
(exists: Settings, Backup) and "delete my account".
