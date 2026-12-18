/** Languages a class can be taught in, each written the way its speakers write it. */
export const LANGUAGES = {
  en: "English",
  ar: "العربية",
  bn: "বাংলা",
  zh: "中文",
  nl: "Nederlands",
  fil: "Filipino",
  fr: "Français",
  de: "Deutsch",
  ha: "Hausa",
  hi: "हिन्दी",
  id: "Bahasa Indonesia",
  it: "Italiano",
  ja: "日本語",
  ko: "한국어",
  ms: "Bahasa Melayu",
  fa: "فارسی",
  pl: "Polski",
  pt: "Português",
  ru: "Русский",
  es: "Español",
  sw: "Kiswahili",
  th: "ไทย",
  tr: "Türkçe",
  ak: "Twi",
  uk: "Українська",
  ur: "اردو",
  vi: "Tiếng Việt",
  yo: "Yorùbá",
} as const;

/** Is it a code from the list? What is saved or received may hold anything. */
export const isLanguage = (v: unknown): v is keyof typeof LANGUAGES =>
  typeof v === "string" && Object.hasOwn(LANGUAGES, v);

/** Its name for the screen. */
export const languageName = (code: string) => (isLanguage(code) ? LANGUAGES[code] : code);
