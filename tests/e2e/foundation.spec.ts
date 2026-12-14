import { expect, test } from "@playwright/test";

test.describe("Resident Portal Auth, Navigation, Mobile Layout, and Health", () => {
  test("loads the login page with homeowner registration and password recovery links", async ({
    page,
  }) => {
    await page.goto("/login");

    await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: /Email Address/i }),
    ).toBeVisible();
    await expect(page.locator("#password")).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Forgot Password/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Create Homeowner Account" }),
    ).toBeVisible();
  });

  test("loads the direct homeowner registration page without invitation code", async ({
    page,
  }) => {
    await page.goto("/register");

    await expect(
      page.getByRole("heading", { name: "Create Homeowner Account" }),
    ).toBeVisible();
    await expect(page.locator("#reg-email")).toBeVisible();
    await expect(page.locator("#reg-password")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create Account" }),
    ).toBeVisible();
    await expect(page.getByLabel("Invitation Code")).toHaveCount(0);
  });

  test("loads the 6-digit email verification page", async ({ page }) => {
    await page.goto("/verify-email?email=resident%40example.com");

    await expect(
      page.getByRole("heading", { name: "Verify Your Email" }),
    ).toBeVisible();
    await expect(page.locator("#verify-email")).toHaveValue(
      "resident@example.com",
    );
    await expect(page.locator("#verify-code")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Verify Email" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Resend Code/i }),
    ).toBeVisible();
  });

  test("loads the forgot password page", async ({ page }) => {
    await page.goto("/forgot-password");

    await expect(
      page.getByRole("heading", { name: "Recover Your Password" }),
    ).toBeVisible();
    await expect(page.locator("#recovery-email")).toBeVisible();
  });

  test("returns JSON from the health endpoint with Asia/Manila timezone", async ({
    request,
  }) => {
    const response = await request.get("/api/health");
    expect([200, 503]).toContain(response.status());

    const payload = await response.json();
    expect(payload).toHaveProperty("status");
    expect(payload).toHaveProperty("timezone", "Asia/Manila");
  });

  test("renders key modules cleanly without horizontal overflow on mobile (360px)", async ({
    page,
  }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width: 360, height: 800 });

    for (const route of [
      "/register",
      "/verify-email?email=resident%40example.com",
      "/forgot-password",
      "/dashboard",
      "/accounts",
      "/logbook",
      "/check-in",
      "/settings",
      "/homeowner/dashboard",
      "/homeowner/residents",
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(300);

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow, `Horizontal overflow detected on ${route}`).toBe(false);
    }
  });
});
