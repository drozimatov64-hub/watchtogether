"use server";
import { revalidatePath } from "next/cache";
import { getAdmin } from "@/lib/server/admin";
import { supabaseAdmin } from "@/lib/supabase/admin";

async function audit(email: string, action: string, target: string, detail?: string) {
  try {
    await supabaseAdmin().from("admin_audit_log").insert({ admin_email: email, action, target, detail: detail ?? null });
  } catch {}
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function endRoomAction(roomId: string): Promise<{ ok: boolean; error?: string }> {
  const admin = await getAdmin();
  if (!admin) return { ok: false, error: "Not allowed." };
  if (!UUID.test(roomId)) return { ok: false, error: "Invalid room." };
  const { error } = await supabaseAdmin().from("rooms").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", roomId).eq("status", "active");
  if (error) return { ok: false, error: "Couldn't end the room." };
  await audit(admin.email ?? "?", "end_room", roomId);
  revalidatePath("/admin/rooms");
  revalidatePath("/admin");
  return { ok: true };
}

export async function setBanAction(userId: string, banned: boolean): Promise<{ ok: boolean; error?: string }> {
  const admin = await getAdmin();
  if (!admin) return { ok: false, error: "Not allowed." };
  if (!UUID.test(userId)) return { ok: false, error: "Invalid user." };
  if (userId === admin.id) return { ok: false, error: "You can't ban yourself." };
  const { error } = await supabaseAdmin().auth.admin.updateUserById(userId, { ban_duration: banned ? "876000h" : "none" });
  if (error) return { ok: false, error: "Couldn't update the user." };
  await audit(admin.email ?? "?", banned ? "ban_user" : "unban_user", userId);
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function deleteUserAction(userId: string): Promise<{ ok: boolean; error?: string }> {
  const admin = await getAdmin();
  if (!admin) return { ok: false, error: "Not allowed." };
  if (!UUID.test(userId)) return { ok: false, error: "Invalid user." };
  if (userId === admin.id) return { ok: false, error: "You can't delete yourself." };
  const { error } = await supabaseAdmin().auth.admin.deleteUser(userId);
  if (error) return { ok: false, error: "Couldn't delete the user." };
  await audit(admin.email ?? "?", "delete_user", userId);
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return { ok: true };
}
