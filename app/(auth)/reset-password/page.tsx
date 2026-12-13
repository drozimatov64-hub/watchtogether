import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { ResetForm } from "@/components/auth/reset-form";
import { supabaseServer } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage() {
  const t = await getT();
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return (
    <AuthShell title={t("Choose a new password")} subtitle={user ? "Pick something strong you haven't used before." : undefined}>
      {user ? (
        <ResetForm />
      ) : (
        <div className="text-sm text-muted">
          This reset link is invalid or has expired.{" "}
          <Link href="/forgot-password" className="text-fg underline-offset-4 hover:underline">
            {t("Request a new one")}
          </Link>
          .
        </div>
      )}
    </AuthShell>
  );
}
