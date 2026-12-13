"use client";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

export default function ShellError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center py-24 text-center">
      <AlertTriangle className="h-8 w-8 text-warn" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">{t("Something went wrong")}</h1>
      <p className="mt-1 text-sm text-muted">We couldn't load this page. {error.digest ? `Reference: ${error.digest}` : ""}</p>
      <Button className="mt-5" onClick={reset}>
        {t("Try again")}
      </Button>
    </div>
  );
}
