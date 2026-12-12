import { livekitConfig } from "@/lib/server/livekit";

export const dynamic = "force-dynamic";

/** Lets the UI show an honest "voice unavailable" state instead of a button that can't work. */
export function GET() {
  const cfg = livekitConfig();
  return Response.json({ configured: !!cfg, url: cfg?.url ?? null });
}
