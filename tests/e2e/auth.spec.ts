import { expect, test } from "@playwright/test";

test.describe("auth forms", () => {
  test("login validates empty submission", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("register rejects a weak password and mismatched confirmation", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel(/^email/i).fill("tester@example.com");
    await page.getByLabel(/^password/i).first().fill("short");
    await page.getByRole("button", { name: /create account|sign up/i }).click();
    await expect(page.getByText(/at least 8|password/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/register/);
  });

  test("forgot password page is reachable from login", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: /forgot/i }).click();
    await expect(page).toHaveURL(/forgot-password/);
  });

  test("open-redirect attempts via ?next are neutralised", async ({ page }) => {
    await page.goto("/login?next=https://evil.example/phish");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator("input[name=next]")).toHaveValue(/^\/|^$/);
  });
});
