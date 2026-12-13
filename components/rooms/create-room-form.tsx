"use client";
import { useActionState, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Film, ImagePlus, Link2, Lock, Globe, Upload, X } from "lucide-react";
import { createRoomAction } from "@/app/actions/rooms";
import { Field } from "@/components/auth/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError, Label, Textarea } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStorageUpload } from "@/hooks/use-storage-upload";
import { parseVideoUrl } from "@/lib/shared/video";
import { cn } from "@/lib/utils";
import type { FormState } from "@/lib/validation";
import { useT, Tr } from "@/lib/i18n/client";

export function CreateRoomForm() {
  const t = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(createRoomAction, {});
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [max, setMax] = useState(10);
  const [videoUrl, setVideoUrl] = useState("");
  const [sourceTab, setSourceTab] = useState("link");
  const [coverUrl, setCoverUrl] = useState("");
  const [uploadPath, setUploadPath] = useState("");
  const [uploadName, setUploadName] = useState("");
  const cover = useStorageUpload("room-covers");
  const media = useStorageUpload("room-media");
  const coverInput = useRef<HTMLInputElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => (videoUrl.trim() ? parseVideoUrl(videoUrl) : null), [videoUrl]);

  return (
    <form action={action} className="space-y-8" noValidate>
      {state.error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-3 text-[13px] text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <Tr>{state.error}</Tr>
        </p>
      )}
      <input type="hidden" name="coverUrl" value={coverUrl} />
      <input type="hidden" name="uploadPath" value={sourceTab === "upload" ? uploadPath : ""} />
      <input type="hidden" name="videoUrl" value={sourceTab === "link" ? videoUrl : ""} />
      <input type="hidden" name="visibility" value={visibility} />
      <input type="hidden" name="maxParticipants" value={max} />

      <Section title={t("Basics")}>
        <Field id="name" label={t("Room name")} required maxLength={80} placeholder={t("Friday movie night")} error={state.fieldErrors?.name} />
        <div>
          <Label htmlFor="description">{t("Description")}</Label>
          <Textarea id="description" name="description" maxLength={500} placeholder={t("What are we watching?")} />
          <FieldError message={state.fieldErrors?.description} />
        </div>
        <div>
          <Label>{t("Cover image")}</Label>
          <div className="flex items-center gap-4">
            <div className="relative flex h-20 w-36 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {coverUrl ? <img src={coverUrl} alt={t("Room cover preview")} className="h-full w-full object-cover" /> : <ImagePlus className="h-5 w-5 text-muted" aria-hidden />}
            </div>
            <div className="space-y-2">
              <input
                ref={coverInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label={t("Upload cover image")}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const res = await cover.upload(f);
                  if (res?.publicUrl) setCoverUrl(res.publicUrl);
                  e.target.value = "";
                }}
              />
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" loading={cover.busy} onClick={() => coverInput.current?.click()}>
                  {coverUrl ? t("Replace") : t("Upload")}
                </Button>
                {coverUrl && (
                  <Button size="sm" variant="ghost" onClick={() => setCoverUrl("")}>
                    {t("Remove")}
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted">{cover.hint}</p>
            </div>
          </div>
          <FieldError message={cover.error ?? state.fieldErrors?.coverUrl} />
        </div>
      </Section>

      <Section title={t("Privacy")}>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t("Visibility")}>
          {(
            [
              ["public", "Public", "Listed in Discover. Anyone signed in can join.", Globe],
              ["private", "Private", "Not listed. Join with the code or link only.", Lock],
            ] as const
          ).map(([value, title, body, Icon]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={visibility === value}
              onClick={() => setVisibility(value)}
              className={cn(
                "rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                visibility === value ? "border-accent bg-accent/15" : "border-line bg-surface hover:border-fg/30",
              )}
            >
              <Icon className="h-4 w-4 text-accent-light" aria-hidden />
              <p className="mt-2 text-sm font-medium">{t(title)}</p>
              <p className="mt-1 text-[13px] text-muted">{t(body)}</p>
            </button>
          ))}
        </div>
        <Field id="password" label={t("Password (optional)")} type="password" autoComplete="new-password" maxLength={72} hint={t("People with the link will also need this password.")} error={state.fieldErrors?.password} />
        <div>
          <Label htmlFor="max-slider">
            Maximum participants: <span className="font-semibold tabular-nums">{max}</span>
          </Label>
          <Slider id="max-slider" min={2} max={50} step={1} value={[max]} onValueChange={(v) => setMax(v[0])} thumbLabel={t("Maximum participants")} />
        </div>
      </Section>

      <Section title={t("Video")} hint={t("You can also choose or change the video later from inside the room.")}>
        <Tabs value={sourceTab} onValueChange={setSourceTab}>
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger value="link">
              <Link2 className="h-3.5 w-3.5" /> {t("Link")}
            </TabsTrigger>
            <TabsTrigger value="upload">
              <Upload className="h-3.5 w-3.5" /> {t("Upload")}
            </TabsTrigger>
            <TabsTrigger value="later">
              <Film className="h-3.5 w-3.5" /> {t("Choose later")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="link" className="mt-4 space-y-2">
            <Label htmlFor="video-link">{t("YouTube link or direct MP4/WebM URL")}</Label>
            <input
              id="video-link"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              inputMode="url"
              className="h-10 w-full rounded-xl border border-line bg-surface px-3.5 text-sm placeholder:text-muted/60 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
              aria-invalid={parsed ? !parsed.ok : undefined}
            />
            {parsed &&
              (parsed.ok ? (
                <p className="flex items-center gap-2 text-[13px] text-success">
                  <CheckCircle2 className="h-4 w-4" aria-hidden /> {parsed.source === "youtube" ? t("YouTube video detected") : t("Direct video link")} <Badge variant="success">{t("Supported")}</Badge>
                </p>
              ) : (
                <p role="alert" className="flex items-start gap-2 text-[13px] text-danger">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <Tr>{parsed.message}</Tr>
                </p>
              ))}
            <FieldError message={state.fieldErrors?.videoUrl} />
          </TabsContent>
          <TabsContent value="upload" className="mt-4 space-y-2">
            <input
              ref={mediaInput}
              type="file"
              accept="video/mp4,video/webm"
              className="sr-only"
              aria-label={t("Upload video file")}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const res = await media.upload(f);
                if (res) {
                  setUploadPath(res.path);
                  setUploadName(f.name);
                }
                e.target.value = "";
              }}
            />
            <div className="flex items-center gap-3 rounded-xl border border-dashed border-line bg-surface p-4">
              <Upload className="h-5 w-5 text-muted" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{uploadName || t("No file selected")}</p>
                <p className="text-xs text-muted">{t(media.hint)}. {t("Only upload videos you're authorized to share.")}</p>
              </div>
              <Button size="sm" variant="secondary" loading={media.busy} onClick={() => mediaInput.current?.click()}>
                {uploadPath ? t("Replace") : t("Choose file")}
              </Button>
              {uploadPath && (
                <Button
                  size="iconSm"
                  variant="ghost"
                  aria-label={t("Remove uploaded video")}
                  onClick={() => {
                    setUploadPath("");
                    setUploadName("");
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            <FieldError message={media.error ?? state.fieldErrors?.videoUrl} />
          </TabsContent>
          <TabsContent value="later" className="mt-4 text-sm text-muted">
            {t("You'll pick a video once you're inside the room.")}
          </TabsContent>
        </Tabs>
        <p className="text-xs text-muted">{t("Netflix, Disney+ and other DRM-protected services aren't supported.")}</p>
      </Section>

      <Section title={t("Permissions")} hint={t("You're always the host. Moderators can be assigned later.")}>
        <Toggle name="membersCanChat" label={t("Members can chat")} defaultChecked />
        <Toggle name="membersCanReact" label={t("Members can send reactions")} defaultChecked />
        <Toggle name="membersCanControlPlayback" label={t("Members can control playback")} hint={t("Off: only you (and anyone you transfer host to) can play, pause and seek.")} />
      </Section>

      <div className="flex justify-end gap-3 border-t border-line pt-6">
        <Button type="submit" size="lg" loading={pending} disabled={media.busy || cover.busy}>
          {t("Create room")}
        </Button>
      </div>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-6">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {hint && <p className="mt-1 text-[13px] text-muted">{hint}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function Toggle({ name, label, hint, defaultChecked }: { name: string; label: string; hint?: string; defaultChecked?: boolean }) {
  const id = `sw-${name}`;
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <Label htmlFor={id} className="mb-0">
          {label}
        </Label>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      <Switch id={id} name={name} defaultChecked={defaultChecked} />
    </div>
  );
}
