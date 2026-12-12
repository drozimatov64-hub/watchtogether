import { PresenceProvider } from "@/components/providers/presence";
import { requireUser } from "@/lib/server/auth";

export default async function AuthedLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <PresenceProvider>{children}</PresenceProvider>;
}
