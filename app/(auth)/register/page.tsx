import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { GoogleButton } from "@/components/auth/google-button";
import { RegisterForm } from "@/components/auth/register-form";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage() {
  const t = await getT();
  return (
    <AuthShell
      title={t("Create your account")}
      subtitle={t("Start watching together in a minute.")}
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="text-fg underline-offset-4 hover:underline">
            {t("Sign in")}
          </Link>
        </>
      }
    >
      <GoogleButton />
      <RegisterForm />
    </AuthShell>
  );
}
