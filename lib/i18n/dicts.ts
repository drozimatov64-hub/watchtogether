import type { Dict, Locale } from "./core";
import { uz } from "./uz";
import { ru } from "./ru";

export function dictFor(locale: Locale): Dict | null {
  return locale === "uz" ? uz : locale === "ru" ? ru : null;
}
