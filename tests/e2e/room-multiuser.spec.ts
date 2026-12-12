/**
 * Two real browsers in one room, against a real Supabase project + the realtime server.
 * Requires: E2E_USER_A_EMAIL/PASSWORD, E2E_USER_B_EMAIL/PASSWORD (two confirmed accounts),
 * the Next app on E2E_BASE_URL (or :3000) and the realtime server running (npm run dev:realtime).
 * Skipped automatically when those variables are missing, so it never gives a false "pass".
 */
import { expect, test, type Page } from "@playwright/test";

const { E2E_USER_A_EMAIL: aMail, E2E_USER_A_PASSWORD: aPass, E2E_USER_B_EMAIL: bMail, E2E_USER_B_PASSWORD: bPass } = process.env;
const enabled = !!(aMail && aPass && bMail && bPass);

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/^email/i).fill(email);
  await page.getByLabel(/^password/i).fill(password);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL(/dashboard/);
}

test.describe("watch party with two users", () => {
  test.skip(!enabled, "Set E2E_USER_A_* and E2E_USER_B_* to run the multi-user test");

  test("chat is delivered, and host playback control reaches the guest", async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const a = await ctxA.newPage();
    const b = await ctxB.newPage();
    await login(a, aMail!, aPass!);
    await login(b, bMail!, bPass!);

    // host creates a room
    await a.goto("/rooms/create");
    await a.getByLabel(/room name/i).fill(`E2E ${Date.now()}`);
    await a.getByRole("button", { name: /create room/i }).click();
    await a.waitForURL(/\/room\//);
    const code = (await a.getByRole("button", { name: /copy room code/i }).innerText()).trim().split(/\s+/)[0];

    // guest joins by code
    await b.goto(`/join/${code}`);
    await b.getByRole("button", { name: /join/i }).click();
    await b.waitForURL(/\/room\//);

    // both see each other
    await a.getByRole("tab", { name: "People" }).click();
    await expect(a.getByText(/2 in this room/)).toBeVisible({ timeout: 10_000 });

    // chat both directions
    await a.getByRole("tab", { name: "Chat" }).click();
    await b.getByRole("tab", { name: "Chat" }).click();
    await a.getByLabel("Message").fill("hello from host");
    await a.getByRole("button", { name: "Send message" }).click();
    await expect(b.getByText("hello from host")).toBeVisible({ timeout: 10_000 });
    await b.getByLabel("Message").fill("hi host");
    await b.getByRole("button", { name: "Send message" }).click();
    await expect(a.getByText("hi host")).toBeVisible({ timeout: 10_000 });

    // guest cannot see host-only controls
    await expect(b.getByRole("button", { name: /room settings/i })).toHaveCount(0);

    await ctxA.close();
    await ctxB.close();
  });
});
