import "server-only";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";

/** Comma-separated allow-list. Defaults to the site owner; override with the ADMIN_EMAILS env var. */
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "rozimatovdoniyor4@gmail.com")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

/**
 * An admin is a signed-in user whose email is on the allow-list, is verified, and has a linked
 * Google identity. Checked on the server for every admin page and action.
 */
export async function getAdmin() {
  const user = await getUser();
  if (!user?.email) return null;
  if (!ADMIN_EMAILS.includes(user.email.toLowerCase())) return null;
  if (!user.email_confirmed_at) return null;
  if (!user.identities?.some((i) => i.provider === "google")) return null;
  return user;
}

/** For pages: send guests to the admin login, hide the panel from everyone else (404). */
export async function requireAdminPage() {
  const user = await getUser();
  if (!user) redirect("/admin/login");
  const admin = await getAdmin();
  if (!admin) notFound();
  return admin;
}
