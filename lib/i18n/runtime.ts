import { makeT, type TFn } from "./core";

/** Module-level translator for code outside React (toasts, thrown errors). Set by I18nProvider on the client. */
let current: TFn = makeT(null);
export const setRuntimeT = (t: TFn) => {
  current = t;
};
export const rt: TFn = (key, vars) => current(key, vars);
