"use client";
import { useRef, useState } from "react";
import { Link2, Upload } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError, Input, Label } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStorageUpload } from "@/hooks/use-storage-upload";
import { parseVideoUrl } from "@/lib/shared/video";
import type { useRoom } from "@/hooks/use-room";
import { useT } from "@/lib/i18n/client";

type Actions = ReturnType<typeof useRoom>["actions"];

export function ChangeVideoDialog({ open, onOpenChange, actions }: { open: boolean; onOpenChange: (o: boolean) => void; actions: Actions }) {
  const t = useT();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const up = useStorageUpload("room-media");
  const fileRef = useRef<HTMLInputElement>(null);

  async function submitUrl(e: React.FormEvent) {
    e.preventDefault();
    // Same validator the server runs, so mistakes are caught instantly with a clear message.
    const parsed = parseVideoUrl(url);
    if (!parsed.ok) return setError(parsed.message);
    setError(null);
    setBusy(true);
    const res = await actions.setVideoUrl(url.trim());
    setBusy(false);
    if (res.ok) {
      toast.success(t("Video changed for everyone"));
      setUrl("");
      onOpenChange(false);
    } else setError(res.message);
  }

  async function onFile(file: File) {
    const result = await up.upload(file);
    if (!result) return;
    setBusy(true);
    const res = await actions.setVideoUpload(result.path, file.name.replace(/\.[^.]+$/, ""));
    setBusy(false);
    if (res.ok) {
      toast.success(t("Video uploaded and shared"));
      onOpenChange(false);
    } else setError(res.message);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Choose a video")}</DialogTitle>
          <DialogDescription>{t("Everyone in the room will switch to it.")}</DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="url">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="url">
              <Link2 className="mr-1.5 h-4 w-4" aria-hidden /> {t("Link")}
            </TabsTrigger>
            <TabsTrigger value="upload">
              <Upload className="mr-1.5 h-4 w-4" aria-hidden /> {t("Upload")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="url">
            <form onSubmit={submitUrl} className="space-y-3" noValidate>
              <div>
                <Label htmlFor="video-url">{t("Video URL")}</Label>
                <Input id="video-url" value={url} onChange={(e) => { setUrl(e.target.value); setError(null); }} placeholder="https://www.youtube.com/watch?v=… or https://…/video.mp4" autoComplete="off" aria-invalid={!!error} />
                <FieldError message={error ?? undefined} />
              </div>
              <p className="text-xs text-muted">{t("Works with YouTube links and direct .mp4 / .webm files you have the right to share. Subscription streaming services (Netflix, Disney+, Prime Video…) can't be played here.")}</p>
              <Button type="submit" className="w-full" loading={busy} disabled={!url.trim()}>
                {t("Play for everyone")}
              </Button>
            </form>
          </TabsContent>
          <TabsContent value="upload">
            <div className="space-y-3">
              <input ref={fileRef} type="file" accept="video/mp4,video/webm" className="sr-only" aria-label={t("Choose a video file")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={up.busy || busy}
                className="flex w-full flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-8 text-center transition-colors hover:border-accent/50 hover:bg-fg/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
              >
                <Upload className="h-6 w-6 text-muted" aria-hidden />
                <span className="text-sm font-medium">{up.busy ? t("Uploading…") : busy ? t("Sharing…") : "Choose a video file"}</span>
                <span className="text-xs text-muted">{up.hint}</span>
              </button>
              <FieldError message={up.error ?? error ?? undefined} />
              <p className="text-xs text-muted">{t("Only upload videos you own or have permission to share. Uploads are private and only room members can watch them.")}</p>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
