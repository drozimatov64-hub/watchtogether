"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { adminConfigured, supabaseAdmin } from "@/lib/supabase/admin";
import { headers } from "next/headers";
import { appUrl } from "@/lib/utils";
import { RateLimiter } from "@/lib/shared/rateLimit";
import { emailSchema, loginSchema, passwordSchema, registerSchema, safeNext, zodFieldErrors, type FormState } from "@/lib/validation";

// Brute-force / email-spam limits (in-memory, per server instance). Supabase enforces its own limits too.
const loginIpLimiter = new RateLimiter(10, 10 / 600);
const loginIdLimiter = new RateLimiter(5, 5 / 900);
const signupLimiter = new RateLimiter(5, 5 / 3600);
const resetIpLimiter = new RateLimiter(4, 4 / 3600);
const resetEmailLimiter = new RateLimiter(2, 2 / 3600);
const TOO_MANY = "Too many attempts. Wait a moment and try again.";

async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim();
}

// Origin of the site the user is actually on (Railway sets x-forwarded-*), so confirmation and
// reset links never depend on a build-time env var that may still say localhost.
async function siteOrigin(): Promise<string> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host && !/^(localhost|127\.0\.0\.1)/.test(host)) {
      const proto = h.get("x-forwarded-proto") ?? "https";
      return `${proto.split(",")[0]}://${host}`;
    }
  } catch {}
  return appUrl();
}

export async function signInAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ identifier: formData.get("identifier"), password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error) };
  const { identifier, password } = parsed.data;
  const ip = await clientIp();
  if (!loginIpLimiter.take(ip) || !loginIdLimiter.take(identifier.toLowerCase())) return { error: TOO_MANY };

  // Accept either an email or a username. A username is resolved to its email on the server;
  // unknown usernames get the same generic error as a wrong password (no account enumeration).
  let email = identifier;
  if (!identifier.includes("@")) {
    if (!/^[a-z0-9_]{3,20}$/.test(identifier) || !adminConfigured()) return { error: "Incorrect email, username or password." };
    const admin = supabaseAdmin();
    const { data: profile } = await admin.from("profiles").select("id").eq("username", identifier).maybeSingle();
    if (!profile) return { error: "Incorrect email, username or password." };
    const { data: userData } = await admin.auth.admin.getUserById(profile.id);
    if (!userData?.user?.email) return { error: "Incorrect email, username or password." };
    email = userData.user.email;
  }

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/confirm/i.test(error.message)) return { error: "Please verify your email first. Check your inbox for the confirmation link." };
    return { error: "Incorrect email, username or password." };
  }
  loginIdLimiter.clear(identifier.toLowerCase());
  redirect(safeNext(String(formData.get("next") ?? "")));
}

export async function signUpAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    username: formData.get("username"),
    displayName: formData.get("displayName"),
  });
  if (!parsed.success) return { fieldErrors: zodFieldErrors(parsed.error) };
  const { email, password, username, displayName } = parsed.data;
  if (!signupLimiter.take(await clientIp())) return { error: TOO_MANY };

  if (adminConfigured()) {
    const { data } = await supabaseAdmin().from("profiles").select("id").ilike("username", username).maybeSingle();
    if (data) return { fieldErrors: { username: "That username is taken" } };
  }

  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/dashboard`, data: { username, display_name: displayName } },
  });
  if (error) {
    if (/registered|already/i.test(error.message)) return { error: "An account with this email already exists. Try signing in." };
    if (/password/i.test(error.message)) return { fieldErrors: { password: error.message } };
    return { error: "We couldn't create your account. Please try again." };
  }
  // With email confirmation enabled there is no session yet.
  if (!data.session) {
    return { ok: true, message: "Check your inbox. We sent you a link to verify your email and finish signing up." };
  }
  redirect("/dashboard");
}

export async function signOutAction() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/");
}

export async function requestPasswordResetAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { fieldErrors: { email: "Enter a valid email address" } };
  if (!resetIpLimiter.take(await clientIp()) || !resetEmailLimiter.take(parsed.data.toLowerCase())) return { error: TOO_MANY };
  const supabase = await supabaseServer();
  await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${await siteOrigin()}/auth/callback?next=/reset-password` });
  // Same response whether or not the account exists (no account enumeration).
  return { ok: true, message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) return { fieldErrors: { password: password.error.issues[0].message } };
  if (formData.get("password") !== formData.get("confirm")) return { fieldErrors: { confirm: "Passwords don't match" } };
  const supabase = await supabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) return { error: error.message };
  return { ok: true, message: "Password updated.", redirectTo: "/dashboard" };
}

export async function signOutEverywhereAction(): Promise<FormState> {
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signOut({ scope: "global" });
  if (error) return { error: "Couldn't sign out of other devices." };
  redirect("/login");
}
