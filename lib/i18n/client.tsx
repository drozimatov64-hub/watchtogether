"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { makeT, type Dict, type Locale, type TFn } from "./core";
import { setRuntimeT } from "./runtime";

type Ctx = { locale: Locale; t: TFn };
const I18nContext = createContext<Ctx>({ locale: "en", t: makeT(null) });

export function I18nProvider({ locale, dict, children }: { locale: Locale; dict: Dict | null; children: ReactNode }) {
  const value = useMemo(() => ({ locale, t: makeT(dict) }), [locale, dict]);
  setRuntimeT(value.t);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useT = (): TFn => useContext(I18nContext).t;
export const useLocale = (): Locale => useContext(I18nContext).locale;

/** Translates a message that arrives as data (server action errors, realtime replies). Unknown text passes through. */
export function Tr({ children }: { children: string | null | undefined }) {
  const t = useT();
  return <>{children ? t(children) : null}</>;
}
