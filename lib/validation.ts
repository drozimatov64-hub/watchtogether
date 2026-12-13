import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters")
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number");
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, "3-20 characters: lowercase letters, numbers or underscores");
export const displayNameSchema = z.string().trim().min(1, "Required").max(50, "Max 50 characters");

export const loginSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(1, "Enter your email or username").max(254),
  password: z.string().min(1, "Enter your password").max(72),
});
export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  username: usernameSchema,
  displayName: displayNameSchema,
});

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, "Give your room a name").max(80),
  description: z.string().trim().max(500).default(""),
  visibility: z.enum(["public", "private"]),
  maxParticipants: z.coerce.number().int().min(2).max(50),
  password: z.string().max(72).optional().default(""),
  videoUrl: z.string().trim().max(2048).optional().default(""),
  uploadPath: z.string().trim().max(300).optional().default(""),
  coverUrl: z.string().trim().max(500).optional().default(""),
  membersCanChat: z.coerce.boolean().default(true),
  membersCanReact: z.coerce.boolean().default(true),
  membersCanControlPlayback: z.coerce.boolean().default(false),
});

export type FormState = {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
  redirectTo?: string;
};

export function zodFieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Only allow same-site relative redirects (prevents open redirects). */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
