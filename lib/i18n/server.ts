import "server-only";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, THEME_COOKIE, isLocale, isTheme, makeT, pickFromAcceptLanguage, type Locale, type TFn, type Theme } from "./core";
import { dictFor } from "./dicts";

export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(c)) return c;
  try {
    return pickFromAcceptLanguage((await headers()).get("accept-language"));
  } catch {
    return DEFAULT_LOCALE;
  }
}

export async function getTheme(): Promise<Theme> {
  const c = (await cookies()).get(THEME_COOKIE)?.value;
  return isTheme(c) ? c : "system";
}

export async function getT(): Promise<TFn> {
  return makeT(dictFor(await getLocale()));
}
