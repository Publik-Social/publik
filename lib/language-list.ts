/**
 * Languages a post can be written in (ISO 639-1 codes, as the fediverse
 * labels them in contentMap). Client-safe: no database here. Named in
 * their own language, with the English name for searching and sorting.
 */
export type Language = { code: string; name: string; english: string };

export const LANGUAGES: Language[] = [
  { code: "ar", name: "العربية", english: "Arabic" },
  { code: "eu", name: "Euskara", english: "Basque" },
  { code: "bg", name: "Български", english: "Bulgarian" },
  { code: "ca", name: "Català", english: "Catalan" },
  { code: "zh", name: "中文", english: "Chinese" },
  { code: "hr", name: "Hrvatski", english: "Croatian" },
  { code: "cs", name: "Čeština", english: "Czech" },
  { code: "da", name: "Dansk", english: "Danish" },
  { code: "nl", name: "Nederlands", english: "Dutch" },
  { code: "en", name: "English", english: "English" },
  { code: "eo", name: "Esperanto", english: "Esperanto" },
  { code: "et", name: "Eesti", english: "Estonian" },
  { code: "fi", name: "Suomi", english: "Finnish" },
  { code: "fr", name: "Français", english: "French" },
  { code: "gl", name: "Galego", english: "Galician" },
  { code: "de", name: "Deutsch", english: "German" },
  { code: "el", name: "Ελληνικά", english: "Greek" },
  { code: "he", name: "עברית", english: "Hebrew" },
  { code: "hi", name: "हिन्दी", english: "Hindi" },
  { code: "hu", name: "Magyar", english: "Hungarian" },
  { code: "is", name: "Íslenska", english: "Icelandic" },
  { code: "id", name: "Bahasa Indonesia", english: "Indonesian" },
  { code: "ga", name: "Gaeilge", english: "Irish" },
  { code: "it", name: "Italiano", english: "Italian" },
  { code: "ja", name: "日本語", english: "Japanese" },
  { code: "ko", name: "한국어", english: "Korean" },
  { code: "lv", name: "Latviešu", english: "Latvian" },
  { code: "lt", name: "Lietuvių", english: "Lithuanian" },
  { code: "no", name: "Norsk", english: "Norwegian" },
  { code: "fa", name: "فارسی", english: "Persian" },
  { code: "pl", name: "Polski", english: "Polish" },
  { code: "pt", name: "Português", english: "Portuguese" },
  { code: "ro", name: "Română", english: "Romanian" },
  { code: "ru", name: "Русский", english: "Russian" },
  { code: "se", name: "Davvisámegiella", english: "Northern Sami" },
  { code: "sr", name: "Српски", english: "Serbian" },
  { code: "sk", name: "Slovenčina", english: "Slovak" },
  { code: "sl", name: "Slovenščina", english: "Slovenian" },
  { code: "es", name: "Español", english: "Spanish" },
  { code: "sv", name: "Svenska", english: "Swedish" },
  { code: "th", name: "ไทย", english: "Thai" },
  { code: "tr", name: "Türkçe", english: "Turkish" },
  { code: "uk", name: "Українська", english: "Ukrainian" },
  { code: "vi", name: "Tiếng Việt", english: "Vietnamese" },
  { code: "cy", name: "Cymraeg", english: "Welsh" },
];

const BY_CODE = new Map(LANGUAGES.map((l) => [l.code, l]));

/** "sv-SE" → "sv"; Norwegian Bokmål/Nynorsk read as Norwegian. Null for anything unknown. */
export function normalizeLanguage(tag: unknown): string | null {
  if (typeof tag !== "string") return null;
  let code = tag.trim().toLowerCase().split(/[-_]/)[0];
  if (code === "nb" || code === "nn") code = "no";
  return BY_CODE.has(code) ? code : null;
}

export function languageName(code: string | null | undefined): string | null {
  return code ? (BY_CODE.get(code)?.name ?? null) : null;
}
