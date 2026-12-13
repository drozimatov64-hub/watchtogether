"use client";
import { toast as base, type ExternalToast } from "sonner";
import { rt } from "@/lib/i18n/runtime";

type Msg = string | undefined | null;
const wrap = (fn: (m: string, d?: ExternalToast) => string | number) => (m: Msg, d?: ExternalToast) => fn(m ? rt(m) : "", d);

/** sonner's toast with automatic translation of English source messages. */
const fn = wrap(base);
export const toast = Object.assign((m: Msg, d?: ExternalToast) => fn(m, d), {
  success: wrap(base.success),
  error: wrap(base.error),
  info: wrap(base.info),
  warning: wrap(base.warning),
  message: fn,
  dismiss: base.dismiss,
});
