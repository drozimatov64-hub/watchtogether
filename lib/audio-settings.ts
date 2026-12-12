"use client";
import { useCallback, useEffect, useState } from "react";

export interface AudioSettings {
  inputDeviceId: string;
  outputDeviceId: string;
  volume: number; // 0..1 default room volume
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
  joinMuted: boolean;
}

export const DEFAULT_AUDIO: AudioSettings = {
  inputDeviceId: "default",
  outputDeviceId: "default",
  volume: 0.8,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  joinMuted: false,
};

const KEY = "wt.audio.v1";

export function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_AUDIO;
    return { ...DEFAULT_AUDIO, ...(JSON.parse(raw) as Partial<AudioSettings>) };
  } catch {
    return DEFAULT_AUDIO;
  }
}

export function useAudioSettings() {
  const [settings, setSettings] = useState<AudioSettings>(DEFAULT_AUDIO);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setSettings(loadAudioSettings());
    setLoaded(true);
  }, []);
  const update = useCallback((patch: Partial<AudioSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable (private mode): keep in memory only */
      }
      return next;
    });
  }, []);
  return { settings, update, loaded };
}
