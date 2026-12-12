import { RoomServiceClient } from "livekit-server-sdk";
import type { VoiceAdmin } from "./types";

export const livekitRoomName = (roomId: string) => `wt-${roomId}`;

/** Server-side LiveKit moderation (mute / remove). Returns null when LiveKit isn't configured. */
export function createVoiceAdmin(): VoiceAdmin | null {
  const url = process.env.NEXT_PUBLIC_LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) return null;
  const client = new RoomServiceClient(url.replace(/^wss:/, "https:").replace(/^ws:/, "http:"), key, secret);
  return {
    async muteParticipant(roomId, userId) {
      const p = await client.getParticipant(livekitRoomName(roomId), userId).catch(() => null);
      if (!p) return;
      for (const t of p.tracks) {
        if (t.type === 0 /* AUDIO */ && !t.muted) await client.mutePublishedTrack(livekitRoomName(roomId), userId, t.sid, true);
      }
    },
    async removeParticipant(roomId, userId) {
      await client.removeParticipant(livekitRoomName(roomId), userId).catch(() => {});
    },
  };
}
