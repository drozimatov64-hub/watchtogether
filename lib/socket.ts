"use client";
import { io, type Socket } from "socket.io-client";
import { supabaseBrowser } from "@/lib/supabase/client";

let socket: Socket | null = null;

export const REALTIME_URL = process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:4000";

/** One shared connection per browser tab. The token is re-read on every (re)connect attempt. */
export function getSocket(): Socket {
  if (!socket) {
    socket = io(REALTIME_URL, {
      autoConnect: false,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 400,
      reconnectionDelayMax: 5000,
      timeout: 10000,
      auth: (cb) => {
        supabaseBrowser()
          .auth.getSession()
          .then(({ data }: { data: { session: { access_token: string } | null } }) => cb({ token: data.session?.access_token ?? "" }))
          .catch(() => cb({ token: "" }));
      },
    });
  }
  return socket;
}

export function ensureConnected(): Socket {
  const s = getSocket();
  if (!s.connected && !s.active) s.connect();
  return s;
}

export function emitAck<T = Record<string, unknown>>(event: string, payload?: unknown, timeoutMs = 8000): Promise<({ ok: true } & T) | { ok: false; code: string; message: string }> {
  const s = getSocket();
  return new Promise((resolve) => {
    if (!s.connected) return resolve({ ok: false, code: "OFFLINE", message: "You're offline. Reconnecting…" });
    s.timeout(timeoutMs).emit(event, payload, (err: Error | null, res: unknown) => {
      if (err) return resolve({ ok: false, code: "TIMEOUT", message: "The server took too long to respond." });
      resolve(res as never);
    });
  });
}
