import { expect, test } from "@playwright/test";

test.describe("ShiftNear public and protected routes", () => {
  test("landing page renders hero, launch localities, and links to jobs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /find work nearby/i })).toBeVisible();
    await expect(page.getByText("Whitefield").first()).toBeVisible();
    await expect(page.getByText("Marathahalli").first()).toBeVisible();
    await expect(page.getByText("Brookefield").first()).toBeVisible();

    await page.getByRole("link", { name: /browse nearby shifts/i }).click();
    await expect(page).toHaveURL(/\/jobs/);
    await expect(page.getByRole("heading", { name: /find work nearby/i })).toBeVisible();
  });

  test("login page displays email verification and role choices", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /sign in or get started/i })).toBeVisible();
    await expect(page.getByLabel(/email address/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /find work/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /hire locally/i })).toBeVisible();
  });

  test("protected routes redirect unauthenticated visitors to login", async ({ page }) => {
    for (const path of ["/dashboard", "/availability", "/messages", "/admin"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
  });
});
