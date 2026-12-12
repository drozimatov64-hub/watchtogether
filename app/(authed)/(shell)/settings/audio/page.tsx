import type { Metadata } from "next";
import { AudioSettingsForm } from "@/components/settings/audio-settings-form";

export const metadata: Metadata = { title: "Audio settings" };

export default function AudioSettingsPage() {
  return <AudioSettingsForm />;
}
