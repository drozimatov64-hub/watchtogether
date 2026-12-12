/**
 * Video source validation. Pure functions, used by the server (authoritative) and the UI (instant feedback).
 *
 * Product rules:
 *  - YouTube only through the official IFrame Player API.
 *  - Direct links only for https MP4/WebM/OGG files the user is authorized to use.
 *  - DRM / protected streaming services are NOT supported and never will be without an authorized integration.
 */

export type VideoSource = "youtube" | "direct" | "upload";

export type ParsedVideo =
  | { ok: true; source: "youtube"; videoId: string; url: string }
  | { ok: true; source: "direct"; url: string }
  | { ok: false; code: VideoErrorCode; message: string };

export type VideoErrorCode =
  | "EMPTY"
  | "INVALID_URL"
  | "UNSAFE_PROTOCOL"
  | "PROTECTED_SERVICE"
  | "UNSUPPORTED_FORMAT"
  | "PRIVATE_ADDRESS"
  | "YOUTUBE_ID_MISSING";

export const PROTECTED_SERVICES: Record<string, string> = {
  "netflix.com": "Netflix",
  "disneyplus.com": "Disney+",
  "hotstar.com": "Disney+ Hotstar",
  "primevideo.com": "Prime Video",
  "hulu.com": "Hulu",
  "max.com": "Max",
  "hbomax.com": "Max",
  "tv.apple.com": "Apple TV+",
  "peacocktv.com": "Peacock",
  "paramountplus.com": "Paramount+",
  "crunchyroll.com": "Crunchyroll",
  "spotify.com": "Spotify",
};

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
]);

const DIRECT_EXTENSIONS = [".mp4", ".webm", ".m4v", ".ogv", ".ogg"];
const YT_ID = /^[A-Za-z0-9_-]{11}$/;

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return true;
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function protectedServiceName(hostname: string): string | null {
  const h = hostname.toLowerCase();
  for (const [domain, name] of Object.entries(PROTECTED_SERVICES)) {
    if (h === domain || h.endsWith(`.${domain}`)) return name;
  }
  return null;
}

export function extractYouTubeId(u: URL): string | null {
  const host = u.hostname.toLowerCase();
  let id: string | null = null;
  if (host === "youtu.be") {
    id = u.pathname.split("/")[1] ?? null;
  } else if (u.pathname === "/watch") {
    id = u.searchParams.get("v");
  } else {
    const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/);
    id = m ? m[1] : null;
  }
  return id && YT_ID.test(id) ? id : null;
}

export function parseVideoUrl(input: string): ParsedVideo {
  const raw = (input ?? "").trim();
  if (!raw) return { ok: false, code: "EMPTY", message: "Paste a video link first." };
  if (raw.length > 2048) return { ok: false, code: "INVALID_URL", message: "That link is too long." };

  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, code: "INVALID_URL", message: "That doesn't look like a valid link." };
  }

  if (u.protocol !== "https:") {
    return {
      ok: false,
      code: "UNSAFE_PROTOCOL",
      message: "Only secure https:// links are supported.",
    };
  }
  if (u.username || u.password) {
    return { ok: false, code: "INVALID_URL", message: "Links containing credentials are not allowed." };
  }

  const protectedName = protectedServiceName(u.hostname);
  if (protectedName) {
    return {
      ok: false,
      code: "PROTECTED_SERVICE",
      message: `${protectedName} can't be watched together. Protected streaming services are not supported without an authorized integration.`,
    };
  }

  if (YOUTUBE_HOSTS.has(u.hostname.toLowerCase())) {
    const videoId = extractYouTubeId(u);
    if (!videoId) {
      return {
        ok: false,
        code: "YOUTUBE_ID_MISSING",
        message: "Couldn't find a video in that YouTube link. Playlists and channels aren't supported, paste a video link.",
      };
    }
    return { ok: true, source: "youtube", videoId, url: `https://www.youtube.com/watch?v=${videoId}` };
  }

  if (isPrivateHost(u.hostname)) {
    return { ok: false, code: "PRIVATE_ADDRESS", message: "Links to local or private network addresses are not allowed." };
  }

  const path = u.pathname.toLowerCase();
  if (!DIRECT_EXTENSIONS.some((ext) => path.endsWith(ext))) {
    return {
      ok: false,
      code: "UNSUPPORTED_FORMAT",
      message: "Direct links must point to an .mp4 or .webm file. For other sites, use a YouTube link.",
    };
  }
  return { ok: true, source: "direct", url: u.toString() };
}

/** Upload paths are `<uid>/<file>.<mp4|webm>` inside the private `room-media` bucket. */
export function isValidUploadPath(path: string, userId: string): boolean {
  if (typeof path !== "string" || path.length > 300) return false;
  const re = /^([0-9a-f-]{36})\/[A-Za-z0-9._-]{1,120}\.(mp4|webm)$/i;
  const m = path.match(re);
  return !!m && m[1].toLowerCase() === userId.toLowerCase() && !path.includes("..");
}

export function sourceLabel(source: VideoSource | "none"): string {
  switch (source) {
    case "youtube":
      return "YouTube";
    case "direct":
      return "Direct link";
    case "upload":
      return "Uploaded video";
    default:
      return "No video";
  }
}

/** What the sync engine can control for a given source. Used to degrade gracefully. */
export interface SourceCapabilities {
  play: boolean;
  pause: boolean;
  seek: boolean;
  rate: boolean;
  /** Rate values allowed by the provider */
  rates: number[];
}

export function capabilitiesFor(source: VideoSource | "none"): SourceCapabilities {
  switch (source) {
    case "youtube":
      // IFrame API: setPlaybackRate only accepts the values from getAvailablePlaybackRates()
      return { play: true, pause: true, seek: true, rate: true, rates: [0.5, 0.75, 1, 1.25, 1.5, 2] };
    case "direct":
    case "upload":
      return { play: true, pause: true, seek: true, rate: true, rates: [0.5, 0.75, 1, 1.25, 1.5, 2] };
    default:
      return { play: false, pause: false, seek: false, rate: false, rates: [1] };
  }
}
