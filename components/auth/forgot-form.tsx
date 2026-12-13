"use client";
import { useActionState } from "react";
import { requestPasswordResetAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/validation";
import { Field } from "./field";
import { useT, Tr } from "@/lib/i18n/client";

export function ForgotForm() {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordResetAction, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.ok && (
        <p role="status" className="rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-[13px] text-success">
          <Tr>{state.message}</Tr>
        </p>
      )}
      <Field id="email" label={t("Email")} type="email" autoComplete="email" required error={state.fieldErrors?.email} placeholder="you@example.com" />
      <Button type="submit" className="w-full" loading={pending}>
        {t("Send reset link")}
      </Button>
    </form>
  );
}
