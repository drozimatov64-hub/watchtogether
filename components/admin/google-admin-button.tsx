"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabaseBrowser } from "@/lib/supabase/client";

export function GoogleAdminButton() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <Button
        className="w-full"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          const { error } = await supabaseBrowser().auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo: `${window.location.origin}/auth/callback?next=/admin` },
          });
          if (error) {
            setErr("Google sign-in isn't enabled for this project yet.");
            setBusy(false);
          }
        }}
      >
        Continue with Google
      </Button>
      {err && <p role="alert" className="mt-3 text-[13px] text-danger">{err}</p>}
    </div>
  );
}
