"use client";
import { useCallback, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type Bucket = "avatars" | "room-covers" | "room-media";

const RULES: Record<Bucket, { maxBytes: number; types: Record<string, string>; label: string }> = {
  avatars: { maxBytes: 2 * 1024 * 1024, types: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }, label: "PNG, JPEG or WebP up to 2 MB" },
  "room-covers": { maxBytes: 5 * 1024 * 1024, types: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }, label: "PNG, JPEG or WebP up to 5 MB" },
  "room-media": { maxBytes: 50 * 1024 * 1024, types: { "video/mp4": "mp4", "video/webm": "webm" }, label: "MP4 or WebM up to 50 MB" },
};

export function useStorageUpload(bucket: Bucket) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rules = RULES[bucket];

  const upload = useCallback(
    async (file: File): Promise<{ path: string; publicUrl: string | null } | null> => {
      setError(null);
      const ext = rules.types[file.type];
      if (!ext) {
        setError(`Unsupported file type. Use ${rules.label}.`);
        return null;
      }
      if (file.size > rules.maxBytes) {
        setError(`File is too large. Use ${rules.label}.`);
        return null;
      }
      setBusy(true);
      try {
        const supabase = supabaseBrowser();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error("Please sign in again.");
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: "3600", upsert: false });
        if (upErr) throw upErr;
        const publicUrl = bucket === "room-media" ? null : supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
        return { path, publicUrl };
      } catch (e) {
        setError(e instanceof Error ? e.message : "Upload failed. Please try again.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [bucket, rules],
  );

  return { upload, busy, error, hint: rules.label, setError };
}
