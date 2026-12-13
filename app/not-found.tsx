import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center p-6 text-center">
      <p className="text-sm text-muted">404</p>
      <h1 className="mt-2 text-2xl font-semibold">{t("We couldn't find that page")}</h1>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>
        {t("Back home")}
      </Link>
    </main>
  );
}
