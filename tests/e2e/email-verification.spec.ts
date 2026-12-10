import { expect, test } from "@playwright/test";

test.describe("Email verification form", () => {
  test("submits the selected role and accepts a pasted code with separators", async ({ page }) => {
    let payload: unknown;
    await page.route("**/api/v1/auth/register", async (route) => {
      payload = JSON.parse(route.request().postData() ?? "{}");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ message: "sent" }),
      });
    });

    await page.goto("/login");
    await page.getByRole("button", { name: /hire locally/i }).click();
    await page.getByLabel(/email address/i).fill("codex-flow-test@example.invalid");
    await page.getByRole("button", { name: /send verification email/i }).click();

    await expect(page.getByRole("status")).toContainText("codex-flow-test@example.invalid");
    expect(payload).toEqual({ email: "codex-flow-test@example.invalid", role: "employer" });
    await expect(page.getByRole("button", { name: /verify with code/i })).toBeDisabled();

    await page.getByLabel(/verification code/i).fill("12-34 56");
    await expect(page.getByLabel(/verification code/i)).toHaveValue("123456");
    await expect(page.getByRole("button", { name: /verify with code/i })).toBeEnabled();
  });

  test("shows the email service error and keeps the email form available", async ({ page }) => {
    await page.route("**/api/v1/auth/register", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Email service unavailable" }),
      });
    });

    await page.goto("/login");
    await page.getByLabel(/email address/i).fill("codex-flow-test@example.invalid");
    await page.getByRole("button", { name: /send verification email/i }).click();

    await expect(page.locator("p[role=alert]")).toContainText("Email service unavailable");
    await expect(page.getByLabel(/email address/i)).toBeVisible();
  });
});
