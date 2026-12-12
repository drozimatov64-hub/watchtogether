import { createServer } from "node:http";
import { createClient } from "@supabase/supabase-js";
import { createRealtime } from "./realtime";
import { SupabaseStore } from "./supabaseStore";
import { createVoiceAdmin } from "./voice";

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`[realtime] Missing required environment variable ${name}. See .env.example`);
    process.exit(1);
  }
  return v;
}

const url = need("NEXT_PUBLIC_SUPABASE_URL");
const serviceKey = need("SUPABASE_SERVICE_ROLE_KEY");
const port = Number(process.env.PORT ?? process.env.REALTIME_PORT ?? 4000);
const origins = (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const store = new SupabaseStore(url, serviceKey);
const authClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const http = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "watchtogether-realtime", time: Date.now() }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const voice = createVoiceAdmin();
const rt = createRealtime(http, {
  store,
  allowedOrigins: origins,
  voice,
  resolveYouTubeTitle: async (videoId) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3000);
    try {
      const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`, { signal: ctrl.signal });
      if (!res.ok) return null;
      const json = (await res.json()) as { title?: string };
      return typeof json.title === "string" ? json.title : null;
    } finally {
      clearTimeout(t);
    }
  },
  log: (level, msg, extra) => console[level === "info" ? "log" : level](`[realtime] ${msg}`, extra ?? ""),
  authenticate: async (token) => {
    const { data, error } = await authClient.auth.getUser(token);
    if (error || !data.user) return null;
    return { id: data.user.id, email: data.user.email };
  },
});

http.listen(port, () => {
  console.log(`[realtime] listening on :${port} (origins: ${origins.join(", ")}) voice-admin=${voice ? "on" : "off"}`);
});

const shutdown = async () => {
  console.log("[realtime] shutting down");
  await rt.close();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
