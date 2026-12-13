import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/layout/auth-shell";
import { GoogleButton } from "@/components/auth/google-button";
import { LoginForm } from "@/components/auth/login-form";
import { safeNext } from "@/lib/validation";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const t = await getT();
  const sp = await searchParams;
  const next = safeNext(sp.next);
  return (
    <AuthShell
      title={t("Welcome back")}
      subtitle={t("Sign in to join your rooms.")}
      footer={
        <>
          New here?{" "}
          <Link href="/register" className="text-fg underline-offset-4 hover:underline">
            {t("Create an account")}
          </Link>
        </>
      }
    >
      {sp.error && <p role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">{t("That link is invalid or has expired. Please try again.")}</p>}
      <GoogleButton next={next} />
      <LoginForm next={next} />
    </AuthShell>
  );
}
