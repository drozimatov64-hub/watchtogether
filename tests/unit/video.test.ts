import { describe, expect, it } from "vitest";
import { isValidUploadPath, parseVideoUrl } from "@/lib/shared/video";

describe("parseVideoUrl", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?t=42", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=abc", "dQw4w9WgXcQ"],
  ])("accepts YouTube link %s", (url, id) => {
    const r = parseVideoUrl(url);
    expect(r.ok && r.source === "youtube" && r.videoId).toBe(id);
  });

  it("accepts https direct mp4/webm", () => {
    expect(parseVideoUrl("https://cdn.example.com/movie.mp4?x=1").ok).toBe(true);
    expect(parseVideoUrl("https://cdn.example.com/a/b.WEBM").ok).toBe(true);
  });

  it.each([
    ["javascript:alert(1)", "UNSAFE_PROTOCOL"],
    ["data:text/html,<script>1</script>", "UNSAFE_PROTOCOL"],
    ["file:///etc/passwd", "UNSAFE_PROTOCOL"],
    ["http://cdn.example.com/a.mp4", "UNSAFE_PROTOCOL"],
    ["ftp://x.com/a.mp4", "UNSAFE_PROTOCOL"],
  ])("rejects dangerous protocol %s", (url, code) => {
    const r = parseVideoUrl(url);
    expect(!r.ok && r.code).toBe(code);
  });

  it.each(["https://www.netflix.com/watch/80100172", "https://www.disneyplus.com/video/x", "https://www.primevideo.com/detail/abc", "https://play.max.com/x"])(
    "refuses protected service %s",
    (url) => {
      const r = parseVideoUrl(url);
      expect(!r.ok && r.code).toBe("PROTECTED_SERVICE");
    },
  );

  it.each(["https://localhost/a.mp4", "https://127.0.0.1/a.mp4", "https://192.168.1.4/a.mp4", "https://10.0.0.1/a.mp4", "https://169.254.169.254/a.mp4", "https://[::1]/a.mp4", "https://nas.local/a.mp4"])(
    "refuses private address %s",
    (url) => {
      const r = parseVideoUrl(url);
      expect(!r.ok && r.code).toBe("PRIVATE_ADDRESS");
    },
  );

  it("refuses credentials in URL, unsupported formats and junk", () => {
    expect(parseVideoUrl("https://user:pw@cdn.example.com/a.mp4").ok).toBe(false);
    expect(parseVideoUrl("https://example.com/page.html").ok).toBe(false);
    expect(parseVideoUrl("https://www.youtube.com/playlist?list=PL123").ok).toBe(false);
    expect(parseVideoUrl("").ok).toBe(false);
    expect(parseVideoUrl("not a url").ok).toBe(false);
  });
});

describe("isValidUploadPath", () => {
  const uid = "11111111-1111-1111-1111-111111111111";
  it("accepts own folder", () => expect(isValidUploadPath(`${uid}/movie-1.mp4`, uid)).toBe(true));
  it("rejects someone else's folder", () => expect(isValidUploadPath(`22222222-2222-2222-2222-222222222222/a.mp4`, uid)).toBe(false));
  it("rejects traversal and wrong extension", () => {
    expect(isValidUploadPath(`${uid}/../x.mp4`, uid)).toBe(false);
    expect(isValidUploadPath(`${uid}/a.exe`, uid)).toBe(false);
  });
});
