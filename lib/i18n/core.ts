export const LOCALES = ["en", "uz", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "wt-lang";
export const THEME_COOKIE = "wt-theme";
export type Theme = "light" | "dark" | "system";

export const LOCALE_LABEL: Record<Locale, { short: string; name: string }> = {
  en: { short: "EN", name: "English" },
  uz: { short: "UZ", name: "O'zbekcha" },
  ru: { short: "RU", name: "Русский" },
};

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);
export const isTheme = (v: unknown): v is Theme => v === "light" || v === "dark" || v === "system";

export type Dict = Record<string, string>;
export type Vars = Record<string, string | number>;

/** Picks the best supported locale from an Accept-Language header. */
export function pickFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  for (const part of header.split(",")) {
    const tag = part.split(";")[0].trim().toLowerCase().slice(0, 2);
    if (isLocale(tag)) return tag;
  }
  return DEFAULT_LOCALE;
}

/**
 * Translation keys are the English source text. A missing translation falls back to English,
 * so the UI never shows blank labels. `{name}` placeholders are interpolated.
 */
export function makeT(dict: Dict | null) {
  return (key: string, vars?: Vars): string => {
    let out = dict?.[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
    return out;
  };
}
export type TFn = ReturnType<typeof makeT>;
