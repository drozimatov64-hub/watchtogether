import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/layout/auth-shell";
import { GoogleAdminButton } from "@/components/admin/google-admin-button";
import { getAdmin } from "@/lib/server/admin";
import { getUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Admin sign in" };
export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  if (await getAdmin()) redirect("/admin");
  const user = await getUser();
  return (
    <AuthShell title="Admin" subtitle="Restricted area. Sign in with the owner's Google account.">
      {user && <p role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-[13px] text-danger">This account doesn't have admin access. Sign in with the owner's Google account.</p>}
      <GoogleAdminButton />
    </AuthShell>
  );
}
