import { expect, test } from "@playwright/test";

test.describe("Resident Portal Auth, Navigation, Mobile Layout, and Health", () => {
  test("loads the login page with homeowner registration link", async ({
    page,
  }) => {
    await page.goto("/login");

    await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
    await expect(page.getByLabel("Email Address")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Create Homeowner Account" }),
    ).toBeVisible();
  });

  test("loads the invitation-based homeowner registration page", async ({
    page,
  }) => {
    await page.goto("/register");

    await expect(
      page.getByRole("heading", { name: "Enter Invitation Code" }),
    ).toBeVisible();
    await expect(page.getByLabel("Invitation Code")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Continue with Code" }),
    ).toBeVisible();
  });

  test("loads the forgot password page", async ({ page }) => {
    await page.goto("/forgot-password");

    await expect(
      page.getByRole("heading", { name: "Reset Password" }),
    ).toBeVisible();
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
    await page.setViewportSize({ width: 360, height: 800 });

    for (const route of [
      "/register",
      "/dashboard",
      "/accounts",
      "/logbook",
      "/check-in",
      "/settings",
      "/homeowner/dashboard",
      "/homeowner/residents",
    ]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow, `Horizontal overflow detected on ${route}`).toBe(false);
    }
  });
});
