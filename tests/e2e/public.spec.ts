import { expect, test } from "@playwright/test";

test.describe("public site", () => {
  test("landing page shows the product promise and CTAs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/together/i);
    await expect(page.getByRole("link", { name: "Start Watching Together" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Explore Features" }).first()).toBeVisible();
    const badge = page.getByText("Preview", { exact: true }).first();
    await badge.scrollIntoViewIfNeeded();
    await expect(badge).toBeVisible(); // the demo is labelled, never passed off as live
  });

  test("features and about pages render", async ({ page }) => {
    for (const path of ["/features", "/about"]) {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });

  test("landing has no fabricated testimonials", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText(/testimonial/i)).toHaveCount(0);
  });

  test("unknown routes don't leak app pages to guests", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
  });
});

test.describe("route protection", () => {
  for (const path of ["/dashboard", "/rooms", "/rooms/create", "/friends", "/notifications", "/history", "/settings", "/settings/audio", "/room/00000000-0000-4000-8000-000000000000", "/join/ABCD2345"]) {
    test(`guest is redirected from ${path}`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    });
  }

  test("token API refuses unauthenticated callers with JSON, not a redirect", async ({ request }) => {
    const res = await request.post("/api/livekit/token", { data: { roomId: "00000000-0000-4000-8000-000000000000" } });
    expect([401, 503]).toContain(res.status());
    expect((await res.json()).error).toBeTruthy();
  });

  test("health endpoint is public", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.ok()).toBeTruthy();
  });
});

test.describe("installable app (PWA)", () => {
  test("manifest, service worker and icons are public and valid", async ({ request }) => {
    const m = await request.get("/manifest.webmanifest");
    expect(m.ok()).toBeTruthy();
    const manifest = await m.json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.some((i: { sizes: string }) => i.sizes === "512x512")).toBeTruthy();
    expect((await request.get("/sw.js")).ok()).toBeTruthy();
    expect((await request.get("/offline.html")).ok()).toBeTruthy();
    for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBeTruthy();
  });
});
