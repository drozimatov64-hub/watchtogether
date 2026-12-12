import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export const getUser = cache(async () => {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export const getMyProfile = cache(async () => {
  const user = await requireUser();
  const supabase = await supabaseServer();
  const { data } = await supabase.from("profiles").select("id, username, display_name, avatar_url, bio, show_online_status, allow_friend_requests, profile_visibility").eq("id", user.id).single();
  return data;
});
