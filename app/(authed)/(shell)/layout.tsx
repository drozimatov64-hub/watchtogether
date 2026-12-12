import { AppShell } from "@/components/layout/app-shell";
import { getMyProfile, requireUser } from "@/lib/server/auth";
import { supabaseServer } from "@/lib/supabase/server";

export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const profile = await getMyProfile();
  const supabase = await supabaseServer();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return (
    <AppShell
      user={{
        id: user.id,
        username: profile?.username ?? "me",
        displayName: profile?.display_name ?? user.email ?? "You",
        avatarUrl: profile?.avatar_url ?? null,
        unread: count ?? 0,
      }}
    >
      {children}
    </AppShell>
  );
}
