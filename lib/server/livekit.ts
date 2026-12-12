import "server-only";

/** Voice is only "configured" when all three server-side values exist. Nothing here is ever sent to the browser except the short-lived token. */
export function livekitConfig() {
  const url = process.env.NEXT_PUBLIC_LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) return null;
  return { url, key, secret };
}

export const livekitRoomName = (roomId: string) => `wt-${roomId}`;
