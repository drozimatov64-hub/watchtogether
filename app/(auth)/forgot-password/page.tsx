import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { ForgotForm } from "@/components/auth/forgot-form";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Forgot password" };

export default async function ForgotPasswordPage() {
  const t = await getT();
  return (
    <AuthShell
      title={t("Reset your password")}
      subtitle={t("Enter your email and we'll send you a reset link.")}
      footer={
        <Link href="/login" className="text-fg underline-offset-4 hover:underline">
          {t("Back to sign in")}
        </Link>
      }
    >
      <ForgotForm />
    </AuthShell>
  );
}
