"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { updatePasswordAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/validation";
import { Field } from "./field";
import { useT, Tr } from "@/lib/i18n/client";

export function ResetForm() {
  const t = useT();
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(updatePasswordAction, {});
  useEffect(() => {
    if (state.ok && state.redirectTo) {
      const t = setTimeout(() => router.replace(state.redirectTo!), 900);
      return () => clearTimeout(t);
    }
  }, [state, router]);
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
          <Tr>{state.error}</Tr>
        </p>
      )}
      {state.ok && (
        <p role="status" className="rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-[13px] text-success">
          <Tr>{state.message}</Tr> {t("Redirecting…")}
        </p>
      )}
      <Field id="password" label={t("New password")} type="password" autoComplete="new-password" required minLength={8} error={state.fieldErrors?.password} />
      <Field id="confirm" label={t("Confirm new password")} type="password" autoComplete="new-password" required error={state.fieldErrors?.confirm} />
      <Button type="submit" className="w-full" loading={pending} disabled={state.ok}>
        {t("Update password")}
      </Button>
    </form>
  );
}
