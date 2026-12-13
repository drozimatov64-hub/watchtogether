import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Calendar, Lock } from "lucide-react";
import { FriendAction } from "@/components/friends/friend-action";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/server/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { usernameSchema } from "@/lib/validation";
import { getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username}` };
}

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const t = await getT();
  const me = await requireUser();
  const { username: raw } = await params;
  const parsed = usernameSchema.safeParse(decodeURIComponent(raw));
  if (!parsed.success) notFound();

  const supabase = await supabaseServer();
  const { data: profile } = await supabase.from("profiles").select("id, username, display_name, avatar_url, bio, created_at, profile_visibility").ilike("username", parsed.data).maybeSingle();
  if (!profile) notFound();

  const isSelf = profile.id === me.id;
  const { data: fs } = await supabase
    .from("friendships")
    .select("id, requester_id, addressee_id, status")
    .or(`and(requester_id.eq.${me.id},addressee_id.eq.${profile.id}),and(requester_id.eq.${profile.id},addressee_id.eq.${me.id})`)
    .maybeSingle();
  const status = !fs ? "none" : fs.status === "accepted" ? "friends" : fs.requester_id === me.id ? "sent" : "received";
  const canSeeDetails = isSelf || profile.profile_visibility === "public" || status === "friends";

  return (
    <div className="mx-auto max-w-xl">
      <Card>
        <CardContent className="flex flex-col items-center p-8 text-center">
          <Avatar name={profile.display_name} src={profile.avatar_url} size={96} />
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">{profile.display_name}</h1>
          <p className="text-sm text-muted">@{profile.username}</p>
          {canSeeDetails ? (
            <>
              {profile.bio && <p className="mt-4 max-w-md whitespace-pre-line text-sm text-fg/90">{profile.bio}</p>}
              <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted">
                <Calendar className="h-3.5 w-3.5" aria-hidden /> Joined {new Date(profile.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
              </p>
            </>
          ) : (
            <p className="mt-4 inline-flex items-center gap-1.5 text-sm text-muted">
              <Lock className="h-4 w-4" aria-hidden /> {t("This profile is visible to friends only.")}
            </p>
          )}
          <div className="mt-6">
            {isSelf ? (
              <Link href="/settings" className={buttonVariants({ variant: "secondary" })}>
                {t("Edit profile")}
              </Link>
            ) : (
              <FriendAction username={profile.username} status={status as "none" | "friends" | "sent" | "received"} friendshipId={fs?.id} />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
