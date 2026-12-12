"use client";
import { useActionState } from "react";
import { joinRoomAction } from "@/app/actions/rooms";
import { Field } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/validation";

/** Join by code / invite link, with optional password. `fixedCode` is used on /join/[code]. */
export function JoinForm({ fixedCode, needsPassword, autoFocus }: { fixedCode?: string; needsPassword?: boolean; autoFocus?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(joinRoomAction, {});
  const showPassword = needsPassword || !!state.fieldErrors?.password;
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">
          {state.error}
        </p>
      )}
      {fixedCode ? (
        <input type="hidden" name="code" value={fixedCode} />
      ) : (
        <Field id="code" label="Room code or invite link" placeholder="e.g. K7M2QX9P or https://…/join/K7M2QX9P" autoFocus={autoFocus} autoComplete="off" autoCapitalize="characters" spellCheck={false} error={state.fieldErrors?.code} required />
      )}
      {showPassword && <Field id="password" label="Room password" type="password" autoComplete="off" error={state.fieldErrors?.password} required />}
      <Button type="submit" className="w-full" loading={pending}>
        Join room
      </Button>
    </form>
  );
}
