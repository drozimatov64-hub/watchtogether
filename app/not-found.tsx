import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center p-6 text-center">
      <p className="text-sm text-muted">404</p>
      <h1 className="mt-2 text-2xl font-semibold">We couldn't find that page</h1>
      <Link href="/" className={buttonVariants({ className: "mt-6" })}>
        Back home
      </Link>
    </main>
  );
}
