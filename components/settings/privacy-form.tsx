"use client";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { updatePrivacyAction } from "@/app/actions/settings";
import { PrefSwitches } from "./pref-switches";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

export function PrivacyForm({ showOnlineStatus, allowFriendRequests, profileVisibility }: { showOnlineStatus: boolean; allowFriendRequests: boolean; profileVisibility: "public" | "friends" }) {
  const t = useT();
  const [visibility, setVisibility] = useState(profileVisibility);
  const [flags, setFlags] = useState({ showOnlineStatus, allowFriendRequests });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-line bg-card p-6">
        <PrefSwitches
          initial={flags}
          rows={[
            { key: "showOnlineStatus", label: "Show when I'm online", hint: "Friends see a green dot. Takes effect next time you connect." },
            { key: "allowFriendRequests", label: "Allow friend requests", hint: "Turn off to stop receiving new requests" },
          ]}
          onSave={async (next) => {
            const res = await updatePrivacyAction({ showOnlineStatus: next.showOnlineStatus, allowFriendRequests: next.allowFriendRequests, profileVisibility: visibility });
            if (res.ok) setFlags({ showOnlineStatus: next.showOnlineStatus, allowFriendRequests: next.allowFriendRequests });
            return res;
          }}
        />
      </div>
      <fieldset className="rounded-2xl border border-line bg-card p-6">
        <legend className="px-1 text-sm font-semibold">{t("Who can see my profile details")}</legend>
        <p className="mb-4 text-xs text-muted">{t("Your name, username and photo are always visible so people can find you. This controls your bio and join date.")}</p>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup">
          {(
            [
              ["public", "Everyone", "Any signed-in user"],
              ["friends", "Friends only", "Only people you've added"],
            ] as const
          ).map(([value, title, body]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={visibility === value}
              onClick={async () => {
                const prev = visibility;
                setVisibility(value);
                const res = await updatePrivacyAction({ ...flags, profileVisibility: value });
                if (res.ok) toast.success(t("Privacy settings saved"));
                else {
                  setVisibility(prev);
                  toast.error(res.error ?? "Couldn't save");
                }
              }}
              className={cn(
                "rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                visibility === value ? "border-accent bg-accent/15" : "border-line bg-surface hover:border-fg/30",
              )}
            >
              <p className="text-sm font-medium">{t(title)}</p>
              <p className="mt-0.5 text-xs text-muted">{t(body)}</p>
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
