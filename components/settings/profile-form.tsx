"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { removeAvatarAction, updateProfileAction } from "@/app/actions/settings";
import { Field } from "@/components/auth/field";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { FieldError, Label, Textarea } from "@/components/ui/input";
import { useStorageUpload } from "@/hooks/use-storage-upload";
import type { FormState } from "@/lib/validation";
import { useT } from "@/lib/i18n/client";

export function ProfileForm({ displayName, bio, avatarUrl, username }: { displayName: string; bio: string; avatarUrl: string | null; username: string }) {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(updateProfileAction, {});
  const [avatar, setAvatar] = useState(avatarUrl ?? "");
  const [name, setName] = useState(displayName);
  const up = useStorageUpload("avatars");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.ok) toast.success(state.message ?? "Saved");
    else if (state.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="space-y-6 rounded-2xl border border-line bg-card p-6" noValidate>
      <input type="hidden" name="avatarUrl" value={avatar && avatar !== avatarUrl ? avatar : ""} />
      <div className="flex items-center gap-5">
        <Avatar name={name || username} src={avatar || null} size={72} />
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            aria-label={t("Upload avatar")}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const res = await up.upload(f);
              if (res?.publicUrl) setAvatar(res.publicUrl);
              e.target.value = "";
            }}
          />
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" loading={up.busy} onClick={() => fileRef.current?.click()}>
              {t("Change photo")}
            </Button>
            {avatar && (
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await removeAvatarAction();
                  setAvatar("");
                  toast.success(t("Photo removed"));
                }}
              >
                {t("Remove")}
              </Button>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">{up.hint}</p>
          <FieldError message={up.error ?? state.fieldErrors?.avatarUrl} />
        </div>
      </div>
      <Field id="username" label={t("Username")} defaultValue={username} disabled hint={t("Usernames can't be changed.")} />
      <Field id="displayName" label={t("Display name")} value={name} onChange={(e) => setName(e.target.value)} required maxLength={50} error={state.fieldErrors?.displayName} />
      <div>
        <Label htmlFor="bio">{t("Bio")}</Label>
        <Textarea id="bio" name="bio" defaultValue={bio} maxLength={280} placeholder={t("Tell friends what you like to watch")} />
        <FieldError message={state.fieldErrors?.bio} />
      </div>
      <div className="flex justify-end">
        <Button type="submit" loading={pending} disabled={up.busy}>
          {t("Save changes")}
        </Button>
      </div>
    </form>
  );
}
