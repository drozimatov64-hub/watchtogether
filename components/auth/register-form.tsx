"use client";
import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { signUpAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/validation";
import { Field } from "./field";
import { useT, Tr } from "@/lib/i18n/client";

export function RegisterForm() {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(signUpAction, {});
  if (state.ok) {
    return (
      <div className="py-4 text-center" role="status">
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-accent/15 text-accent-light">
          <MailCheck className="h-6 w-6" aria-hidden />
        </span>
        <p className="font-medium">{t("Verify your email")}</p>
        <p className="mt-2 text-sm text-muted"><Tr>{state.message}</Tr></p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
          <Tr>{state.error}</Tr>
        </p>
      )}
      <Field id="displayName" label={t("Display name")} autoComplete="name" required maxLength={50} error={state.fieldErrors?.displayName} placeholder={t("Alex Morgan")} />
      <Field id="username" label={t("Username")} autoComplete="username" required maxLength={20} autoCapitalize="none" error={state.fieldErrors?.username} placeholder="alexm" hint={t("Friends find you by this. Lowercase letters, numbers, underscores.")} />
      <Field id="email" label={t("Email")} type="email" autoComplete="email" required error={state.fieldErrors?.email} placeholder="you@example.com" />
      <Field id="password" label={t("Password")} type="password" autoComplete="new-password" required minLength={8} error={state.fieldErrors?.password} hint={t("At least 8 characters, with a letter and a number.")} />
      <Button type="submit" className="w-full" loading={pending}>
        {t("Create account")}
      </Button>
    </form>
  );
}
