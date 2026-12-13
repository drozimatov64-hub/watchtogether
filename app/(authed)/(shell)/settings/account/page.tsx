import type { Metadata } from "next";
import { DeleteAccountForm, EmailForm, PasswordForm, SignOutEverywhere } from "@/components/settings/account-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/server/auth";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Account settings" };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const t = await getT();
  const user = await requireUser();
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("Email")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <EmailForm email={user.email ?? ""} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("Password")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <PasswordForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("Sessions")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <p className="mb-4 text-sm text-muted">{t("Signed in somewhere you don't recognize? Sign out everywhere, including this device.")}</p>
          <SignOutEverywhere />
        </CardContent>
      </Card>
      <Card className="border-danger/30">
        <CardHeader>
          <CardTitle className="text-danger">{t("Delete account")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <DeleteAccountForm />
        </CardContent>
      </Card>
    </>
  );
}
