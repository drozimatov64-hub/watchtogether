"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useAudioSettings } from "@/lib/audio-settings";
import { useT } from "@/lib/i18n/client";

type Device = { deviceId: string; label: string };

export function AudioSettingsForm() {
  const t = useT();
  const { settings, update, loaded } = useAudioSettings();
  const [inputs, setInputs] = useState<Device[]>([]);
  const [outputs, setOutputs] = useState<Device[]>([]);
  const [perm, setPerm] = useState<"unknown" | "granted" | "denied" | "unsupported">("unknown");
  const [level, setLevel] = useState(0);
  const [testing, setTesting] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return setPerm("unsupported");
    const list = await navigator.mediaDevices.enumerateDevices();
    setInputs(list.filter((d) => d.kind === "audioinput").map((d) => ({ deviceId: d.deviceId, label: d.label || "Microphone" })));
    setOutputs(list.filter((d) => d.kind === "audiooutput").map((d) => ({ deviceId: d.deviceId, label: d.label || "Speakers" })));
  }, []);

  useEffect(() => {
    void refreshDevices();
    navigator.mediaDevices?.addEventListener?.("devicechange", refreshDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.("devicechange", refreshDevices);
      stopRef.current?.();
    };
  }, [refreshDevices]);

  async function toggleTest() {
    if (testing) {
      stopRef.current?.();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) return setPerm("unsupported");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: settings.inputDeviceId !== "default" ? { exact: settings.inputDeviceId } : undefined,
          echoCancellation: settings.echoCancellation,
          noiseSuppression: settings.noiseSuppression,
          autoGainControl: settings.autoGainControl,
        },
      });
      setPerm("granted");
      await refreshDevices();
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      let raf = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
        setLevel(Math.min(1, peak / 64));
        raf = requestAnimationFrame(tick);
      };
      tick();
      setTesting(true);
      stopRef.current = () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        setTesting(false);
        setLevel(0);
        stopRef.current = null;
      };
    } catch (e) {
      setPerm(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "unsupported");
    }
  }

  if (!loaded) return null;
  const sinkSupported = typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

  return (
    <div className="space-y-6">
      <section className="space-y-5 rounded-2xl border border-line bg-card p-6">
        <h2 className="text-[15px] font-semibold">{t("Microphone")}</h2>
        <div>
          <Label htmlFor="mic">{t("Input device")}</Label>
          <select id="mic" value={settings.inputDeviceId} onChange={(e) => update({ inputDeviceId: e.target.value })} className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30">
            <option value="default">{t("System default")}</option>
            {inputs.filter((d) => d.deviceId && d.deviceId !== "default").map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-4">
          <Button variant="secondary" onClick={toggleTest}>
            {testing ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />} {testing ? t("Stop test") : t("Test microphone")}
          </Button>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-fg/10" role="meter" aria-label={t("Microphone level")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
            <div className="h-full rounded-full bg-success transition-[width] duration-75" style={{ width: `${level * 100}%` }} />
          </div>
        </div>
        {perm === "denied" && <p role="alert" className="text-[13px] text-danger">{t("Microphone access is blocked. Allow it in your browser's site settings, then try again.")}</p>}
        {perm === "unsupported" && <p role="alert" className="text-[13px] text-warn">{t("This browser or connection doesn't support microphone access (voice requires HTTPS).")}</p>}
        <div className="divide-y divide-line">
          {(
            [
              ["echoCancellation", "Echo cancellation"],
              ["noiseSuppression", "Noise suppression"],
              ["autoGainControl", "Automatic gain control"],
              ["joinMuted", "Join voice muted"],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className="flex items-center justify-between py-3">
              <Label htmlFor={`a-${k}`} className="mb-0 text-sm">
                {t(label)}
              </Label>
              <Switch id={`a-${k}`} checked={settings[k]} onCheckedChange={(v) => update({ [k]: v })} />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border border-line bg-card p-6">
        <h2 className="text-[15px] font-semibold">{t("Playback")}</h2>
        <div>
          <Label htmlFor="vol">
            Default volume <span className="tabular-nums text-muted">{Math.round(settings.volume * 100)}%</span>
          </Label>
          <div className="flex items-center gap-3">
            <Volume2 className="h-4 w-4 text-muted" aria-hidden />
            <Slider id="vol" min={0} max={100} step={1} value={[Math.round(settings.volume * 100)]} onValueChange={(v) => update({ volume: v[0] / 100 })} thumbLabel={t("Default volume")} />
          </div>
        </div>
        <div>
          <Label htmlFor="spk">{t("Output device")}</Label>
          <select id="spk" disabled={!sinkSupported} value={settings.outputDeviceId} onChange={(e) => update({ outputDeviceId: e.target.value })} className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-sm disabled:opacity-50 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30">
            <option value="default">{t("System default")}</option>
            {outputs.filter((d) => d.deviceId && d.deviceId !== "default").map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label}
              </option>
            ))}
          </select>
          {!sinkSupported && <p className="mt-1.5 text-xs text-muted">{t("Your browser doesn't support choosing an output device. The system default is used.")}</p>}
        </div>
      </section>
      <p className="text-xs text-muted">{t("These settings are stored in this browser only.")}</p>
    </div>
  );
}
