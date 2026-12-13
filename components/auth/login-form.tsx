"use client";
import { useActionState } from "react";
import Link from "next/link";
import { signInAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/validation";
import { Field } from "./field";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signInAction, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      {state.error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
          {state.error}
        </p>
      )}
      <Field id="identifier" label="Email or username" type="text" autoComplete="username" autoCapitalize="none" required error={state.fieldErrors?.identifier} placeholder="you@example.com or username" />
      <div>
        <Field id="password" label="Password" type="password" autoComplete="current-password" required error={state.fieldErrors?.password} />
        <div className="mt-2 text-right">
          <Link href="/forgot-password" className="text-[13px] text-muted hover:text-fg">
            Forgot password?
          </Link>
        </div>
      </div>
      <Button type="submit" className="w-full" loading={pending}>
        Sign in
      </Button>
    </form>
  );
}
