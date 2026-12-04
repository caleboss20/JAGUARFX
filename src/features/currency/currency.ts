/**
 * Your own currency next to dollars. Trading stays in US dollars, like real
 * brokers; this only says what an amount means where you live ("$500 ≈
 * GH₵7,500"). Pure helpers, shared by server and browser (currency.test.ts).
 */

export type Currency = { code: string; name: string };

/** The currencies you can pick, with the countries they're guessed for. */
export const CURRENCIES: (Currency & { regions: string[] })[] = [
  { code: "GHS", name: "Ghanaian cedi", regions: ["GH"] },
  { code: "NGN", name: "Nigerian naira", regions: ["NG"] },
  { code: "KES", name: "Kenyan shilling", regions: ["KE"] },
  { code: "ZAR", name: "South African rand", regions: ["ZA", "LS", "NA"] },
  { code: "UGX", name: "Ugandan shilling", regions: ["UG"] },
  { code: "TZS", name: "Tanzanian shilling", regions: ["TZ"] },
  { code: "RWF", name: "Rwandan franc", regions: ["RW"] },
  { code: "ETB", name: "Ethiopian birr", regions: ["ET"] },
  { code: "ZMW", name: "Zambian kwacha", regions: ["ZM"] },
  {
    code: "XOF",
    name: "West African CFA franc",
    regions: ["SN", "CI", "BJ", "TG", "ML", "BF", "NE", "GW"],
  },
  { code: "XAF", name: "Central African CFA franc", regions: ["CM", "GA", "TD", "CF", "CG", "GQ"] },
  { code: "EGP", name: "Egyptian pound", regions: ["EG"] },
  { code: "MAD", name: "Moroccan dirham", regions: ["MA"] },
  { code: "INR", name: "Indian rupee", regions: ["IN"] },
  { code: "PKR", name: "Pakistani rupee", regions: ["PK"] },
  { code: "BDT", name: "Bangladeshi taka", regions: ["BD"] },
  { code: "LKR", name: "Sri Lankan rupee", regions: ["LK"] },
  { code: "NPR", name: "Nepalese rupee", regions: ["NP"] },
  { code: "PHP", name: "Philippine peso", regions: ["PH"] },
  { code: "IDR", name: "Indonesian rupiah", regions: ["ID"] },
  { code: "VND", name: "Vietnamese dong", regions: ["VN"] },
  { code: "MYR", name: "Malaysian ringgit", regions: ["MY"] },
  { code: "THB", name: "Thai baht", regions: ["TH"] },
  { code: "CNY", name: "Chinese yuan", regions: ["CN"] },
  { code: "JPY", name: "Japanese yen", regions: ["JP"] },
  { code: "TRY", name: "Turkish lira", regions: ["TR"] },
  { code: "AED", name: "UAE dirham", regions: ["AE"] },
  { code: "SAR", name: "Saudi riyal", regions: ["SA"] },
  { code: "BRL", name: "Brazilian real", regions: ["BR"] },
  { code: "MXN", name: "Mexican peso", regions: ["MX"] },
  { code: "COP", name: "Colombian peso", regions: ["CO"] },
  { code: "ARS", name: "Argentine peso", regions: ["AR"] },
  { code: "CLP", name: "Chilean peso", regions: ["CL"] },
  { code: "PEN", name: "Peruvian sol", regions: ["PE"] },
  { code: "JMD", name: "Jamaican dollar", regions: ["JM"] },
  { code: "GBP", name: "British pound", regions: ["GB"] },
  {
    code: "EUR",
    name: "Euro",
    regions: [
      "DE",
      "FR",
      "IT",
      "ES",
      "NL",
      "BE",
      "PT",
      "IE",
      "AT",
      "FI",
      "GR",
      "SK",
      "SI",
      "LT",
      "LV",
      "EE",
      "LU",
      "MT",
      "CY",
      "HR",
    ],
  },
  { code: "CAD", name: "Canadian dollar", regions: ["CA"] },
  { code: "AUD", name: "Australian dollar", regions: ["AU"] },
];

/** "en-GH" -> "GHS". Undefined for US dollar countries and places not listed. */
export function guessCurrency(locale: string | undefined): string | undefined {
  const region = locale?.split(/[-_]/)[1]?.toUpperCase();
  if (!region) return undefined;
  return CURRENCIES.find((c) => c.regions.includes(region))?.code;
}

/** "GH₵7,500" (no decimals once it's 100 or more, so big numbers stay readable). */
export function formatLocal(usd: number, code: string, rate: number, locale?: string): string {
  const v = usd * rate;
  const big = Math.abs(v) >= 100;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
      maximumFractionDigits: big ? 0 : 2,
      minimumFractionDigits: big ? 0 : 2,
    }).format(v);
  } catch {
    return `${v.toLocaleString(locale, { maximumFractionDigits: big ? 0 : 2 })} ${code}`;
  }
}

/** Rates per 1 US dollar, from the exchange-rate feed's answer. Only currencies we list. */
export function pickRates(raw: unknown): Record<string, number> {
  const rates = (raw as { rates?: Record<string, unknown> })?.rates ?? {};
  const out: Record<string, number> = {};
  for (const c of CURRENCIES) {
    const r = Number(rates[c.code]);
    if (Number.isFinite(r) && r > 0) out[c.code] = r;
  }
  return out;
}
