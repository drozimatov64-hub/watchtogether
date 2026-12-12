"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { displayNameSchema, emailSchema, zodFieldErrors, type FormState } from "@/lib/validation";
import { z } from "zod";

const profileSchema = z.object({
  displayName: displayNameSchema,
  bio: z.string().trim().max(280, "Max 280 characters").default(""),
  avatarUrl: z.string().trim().max(500).optional().default(""),
});

export async function updateProfileAction(_: FormState, formData: FormData): Promise<FormState> {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired." };
  const parsed = profileSchema.safeParse({ displayName: formData.get("displayName"), bio: formData.get("bio") ?? "", avatarUrl: formData.get("avatarUrl") ?? "" });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error) };
  const { displayName, bio, avatarUrl } = parsed.data;

  const patch: Record<string, unknown> = { display_name: displayName, bio };
  if (avatarUrl) {
    const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${user.id}/`;
    if (!avatarUrl.startsWith(prefix)) return { fieldErrors: { avatarUrl: "Invalid avatar image." } };
    patch.avatar_url = avatarUrl;
  }
  const { error } = await supabase.from("profiles").update(patch).eq("id", user.id);
  if (error) return { error: "Couldn't save your profile." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}

export async function removeAvatarAction(): Promise<FormState> {
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired." };
  await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function updatePrivacyAction(input: { showOnlineStatus: boolean; allowFriendRequests: boolean; profileVisibility: "public" | "friends" }): Promise<FormState> {
  const parsed = z.object({ showOnlineStatus: z.boolean(), allowFriendRequests: z.boolean(), profileVisibility: z.enum(["public", "friends"]) }).safeParse(input);
  if (!parsed.success) return { error: "Invalid settings." };
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired." };
  const { error } = await supabase
    .from("profiles")
    .update({ show_online_status: parsed.data.showOnlineStatus, allow_friend_requests: parsed.data.allowFriendRequests, profile_visibility: parsed.data.profileVisibility })
    .eq("id", user.id);
  if (error) return { error: "Couldn't save settings." };
  return { ok: true, message: "Privacy settings saved." };
}

export async function updateNotificationPrefsAction(input: Record<string, boolean>): Promise<FormState> {
  const keys = ["friend_requests", "room_invitations", "friend_activity", "room_updates", "account_events"] as const;
  const patch: Record<string, boolean> = {};
  for (const k of keys) if (typeof input[k] === "boolean") patch[k] = input[k];
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired." };
  const { error } = await supabase.from("notification_preferences").update(patch).eq("user_id", user.id);
  if (error) return { error: "Couldn't save preferences." };
  return { ok: true, message: "Notification preferences saved." };
}

export async function updateEmailAction(_: FormState, formData: FormData): Promise<FormState> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { fieldErrors: { email: "Enter a valid email address" } };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.updateUser({ email: email.data });
  if (error) return { error: error.message };
  return { ok: true, message: "Check both your old and new inbox to confirm the change." };
}

export async function deleteAccountAction(_: FormState, formData: FormData): Promise<FormState> {
  if (String(formData.get("confirm") ?? "").trim() !== "DELETE") return { fieldErrors: { confirm: 'Type DELETE to confirm' } };
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your session expired." };
  const { error } = await supabaseAdmin().auth.admin.deleteUser(user.id);
  if (error) return { error: "Couldn't delete your account. Please try again." };
  await supabase.auth.signOut();
  return { ok: true, redirectTo: "/" };
}
