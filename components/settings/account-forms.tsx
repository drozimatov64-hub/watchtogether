"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { signOutEverywhereAction, updatePasswordAction } from "@/app/actions/auth";
import { deleteAccountAction, updateEmailAction } from "@/app/actions/settings";
import { Field } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/validation";

function useToastState(state: FormState) {
  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
    else if (state.error) toast.error(state.error);
  }, [state]);
}

export function EmailForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateEmailAction, {});
  useToastState(state);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Field id="email" label="Email address" type="email" defaultValue={email} autoComplete="email" error={state.fieldErrors?.email} hint="We'll email both addresses to confirm a change." />
      <Button type="submit" variant="secondary" loading={pending}>
        Update email
      </Button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePasswordAction, {});
  useToastState(state);
  return (
    <form action={action} className="space-y-4" noValidate key={state.ok ? "done" : "form"}>
      <Field id="password" label="New password" type="password" autoComplete="new-password" error={state.fieldErrors?.password} hint="At least 8 characters, with a letter and a number." />
      <Field id="confirm" label="Confirm new password" type="password" autoComplete="new-password" error={state.fieldErrors?.confirm} />
      <Button type="submit" variant="secondary" loading={pending}>
        Change password
      </Button>
    </form>
  );
}

export function SignOutEverywhere() {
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
      Sign out of all devices
    </Button>
  );
}

export function DeleteAccountForm() {
  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(deleteAccountAction, {});
  const [value, setValue] = useState("");
  useEffect(() => {
    if (state.ok && state.redirectTo) router.replace(state.redirectTo);
    else if (state.error) toast.error(state.error);
  }, [state, router]);
  return (
    <form action={action} className="space-y-4" noValidate>
      <p className="text-sm text-muted">This permanently deletes your account, your rooms, messages and friendships. It can't be undone.</p>
      <Field id="confirm" label="Type DELETE to confirm" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" error={state.fieldErrors?.confirm} />
      <Button type="submit" variant="danger" loading={pending} disabled={value.trim() !== "DELETE"}>
        Delete my account
      </Button>
    </form>
  );
}
