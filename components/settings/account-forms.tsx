"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { signOutEverywhereAction, updatePasswordAction } from "@/app/actions/auth";
import { deleteAccountAction, updateEmailAction } from "@/app/actions/settings";
import { Field } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/validation";
import { useT } from "@/lib/i18n/client";

function useToastState(state: FormState) {
  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
    else if (state.error) toast.error(state.error);
  }, [state]);
}

export function EmailForm({ email }: { email: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(updateEmailAction, {});
  useToastState(state);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Field id="email" label={t("Email address")} type="email" defaultValue={email} autoComplete="email" error={state.fieldErrors?.email} hint={t("We'll email both addresses to confirm a change.")} />
      <Button type="submit" variant="secondary" loading={pending}>
        {t("Update email")}
      </Button>
    </form>
  );
}

export function PasswordForm() {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(updatePasswordAction, {});
  useToastState(state);
  return (
    <form action={action} className="space-y-4" noValidate key={state.ok ? "done" : "form"}>
      <Field id="password" label={t("New password")} type="password" autoComplete="new-password" error={state.fieldErrors?.password} hint={t("At least 8 characters, with a letter and a number.")} />
      <Field id="confirm" label={t("Confirm new password")} type="password" autoComplete="new-password" error={state.fieldErrors?.confirm} />
      <Button type="submit" variant="secondary" loading={pending}>
        {t("Change password")}
      </Button>
    </form>
  );
}

export function SignOutEverywhere() {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="secondary"
      loading={pending}
      onClick={() =>
        start(async () => {
          const res = await signOutEverywhereAction();
          if (res?.error) toast.error(res.error);
        })
      }
    >
      {t("Sign out of all devices")}
    </Button>
  );
}

export function DeleteAccountForm() {
  const t = useT();
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(deleteAccountAction, {});
  const [value, setValue] = useState("");
  useEffect(() => {
    if (state.ok && state.redirectTo) router.replace(state.redirectTo);
    else if (state.error) toast.error(state.error);
  }, [state, router]);
  return (
    <form action={action} className="space-y-4" noValidate>
      <p className="text-sm text-muted">{t("This permanently deletes your account, your rooms, messages and friendships. It can't be undone.")}</p>
      <Field id="confirm" label={t("Type DELETE to confirm")} value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" error={state.fieldErrors?.confirm} />
      <Button type="submit" variant="danger" loading={pending} disabled={value.trim() !== "DELETE"}>
        {t("Delete my account")}
      </Button>
    </form>
  );
}
