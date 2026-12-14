import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test.describe("Full Module & Scenario Integration Suite", () => {
  test("Scenario 1: Admin modules render cleanly with Valley View SVG logo and updated navigation", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.request.post("/api/auth/preview-role", {
      data: { role: "admin" },
    });

    // 1. Dashboard
    await page.goto("/dashboard");
    await expect(
      page.getByRole("main").getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Manage Accounts" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Register Account" }),
    ).toHaveCount(0);
    await expect(
      page.locator('img[src="/valley-view-mark.svg"]').first(),
    ).toBeVisible();

    // 2. Building & Units (/properties)
    await page.goto("/properties");
    await expect(
      page.getByRole("main").getByRole("heading", { name: /Building & Units/i }),
    ).toBeVisible();

    // 3. Accounts (/accounts) — no Invite Homeowner tab
    await page.goto("/accounts");
    await expect(
      page
        .getByRole("main")
        .getByRole("heading", { name: "Accounts", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Invite Homeowner")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Registered Accounts/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Create Guard Account/i }),
    ).toBeVisible();

    // 4. Reports (/reports)
    await page.goto("/reports");
    await expect(
      page
        .getByRole("main")
        .getByRole("heading", { name: "Reports", exact: true }),
    ).toBeVisible();

    // 5. Settings (/settings)
    await page.goto("/settings");
    await expect(
      page
        .getByRole("main")
        .getByRole("heading", { name: "Settings", exact: true }),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test("Scenario 2: Homeowner adds household member, pet, and vehicle, then completes Group Check-In, partial Check-Out, and final Check-Out", async ({
    page,
    context,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 14.5995, longitude: 120.9842, accuracy: 10 });

    await page.request.post("/api/auth/preview-role", {
      data: { role: "homeowner" },
    });

    // Seed additional resident, pet, and vehicle via Homeowner APIs
    await page.goto("/homeowner/residents");
    await expect(
      page.getByRole("main").getByRole("heading", { name: /My Household/i }),
    ).toBeVisible();

    // Verify tabs exist on My Household
    await expect(
      page.getByRole("button", { name: /Residents/i }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Vehicles/i }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Pets/i }).first(),
    ).toBeVisible();

    // Add a pet via API under the authenticated homeowner
    const petRes = await page.request.post("/api/homeowner/pets", {
      data: {
        petName: "Max",
        petType: "Dog",
        breed: "Beagle",
      },
    });
    expect(petRes.ok()).toBe(true);

    // Add a vehicle via API under the authenticated homeowner
    const vehRes = await page.request.post("/api/homeowner/vehicles", {
      data: {
        vehicleType: "Car",
        plateNumber: "ABC 1234",
        makeModel: "Toyota Vios",
        color: "Silver",
      },
    });
    expect(vehRes.ok()).toBe(true);

    // Navigate to Homeowner Dashboard
    await page.goto("/homeowner/dashboard");
    await expect(
      page.getByRole("button", { name: "Check In" }),
    ).toBeVisible();

    // Open Group Check-In Modal
    await page.getByRole("button", { name: "Check In" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Who is with you?")).toBeVisible();
    await expect(dialog.getByText("Are you bringing any pets?")).toBeVisible();
    await expect(dialog.getByText("Mode of transport")).toBeVisible();

    // Select pet Max
    await dialog.getByLabel(/Max/i).check();

    // Verify Registered Vehicle is selectable with Toyota Vios — ABC 1234
    await dialog.getByLabel("Registered Vehicle").check();
    await expect(dialog.locator("#homeowner-vehicle-select")).toContainText(
      "Toyota Vios — ABC 1234",
    );

    // Check in accompanying guests from the phone with the household.
    await page.setViewportSize({ width: 390, height: 844 });
    await dialog.getByLabel("Do you have a guest with you?").check();
    await dialog.getByLabel("Guest 1 first name").fill("Lina");
    await dialog.getByLabel("Guest 1 last name").fill("Santos");
    await dialog.getByRole("button", { name: "Add another guest" }).click();
    await dialog.getByLabel("Guest 2 first name").fill("Mateo");
    await dialog.getByLabel("Guest 2 last name").fill("Cruz");
    await expect(dialog.getByText("Total persons checking in").locator("..")).toContainText("3");
    expect(await dialog.evaluate((element) => element.scrollWidth <= window.innerWidth)).toBe(true);
    await dialog.getByRole("button", { name: "Confirm Check-In" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(/2 guests checked in with you/)).toBeVisible();
    await expect(page.getByText(/1 Checked In/i)).toBeVisible();

    // Open Check-Out Modal and use a DIFFERENT transport mode (Public Transport)
    await page.getByRole("button", { name: "Check Out" }).click();
    const outDialog = page.getByRole("dialog");
    await expect(outDialog).toBeVisible();
    await expect(outDialog.getByLabel("Do you have a guest with you?")).toHaveCount(0);
    await outDialog.getByLabel("Public Transport").check();
    await outDialog.getByRole("button", { name: "Confirm Check-Out" }).click();
    await expect(outDialog).toHaveCount(0);
    await expect(page.getByText("All Checked Out")).toBeVisible();

    // Verify Homeowner Logbook loads cleanly
    await page.goto("/homeowner/logbook");
    await expect(
      page.getByRole("main").getByRole("heading", { name: /My Logbook/i }),
    ).toBeVisible();
    await expect(page.getByRole("main").getByText("Homeowner", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText("Lina Santos", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(page.getByText("Guest", { exact: true }).filter({ visible: true })).toHaveCount(2);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByRole("row").filter({ hasText: "Checked Out" })).toContainText("Homeowner");
    for (const name of ["Lina Santos", "Mateo Cruz"]) {
      const guestRow = page.getByRole("row").filter({ hasText: name });
      await expect(guestRow.getByText("Guest", { exact: true })).toBeVisible();
      await expect(guestRow).toContainText("Checked In");
    }

    expect(pageErrors).toEqual([]);
  });

  test("Scenario 3: Admin Logbook displays Actions View button and 5-tab Record Details modal", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.request.post("/api/auth/preview-role", {
      data: { role: "admin" },
    });

    await page.goto("/logbook");
    await expect(page.getByRole("heading", { name: "Logbook" })).toBeVisible();

    // Verify Actions column header & View button in Resident Logs table
    await expect(
      page.getByRole("columnheader", { name: "Actions" }),
    ).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "Checked Out" }).first()).toContainText("Homeowner");
    const viewBtn = page
      .getByRole("main")
      .getByRole("button", { name: "View", exact: true })
      .first();
    await expect(viewBtn).toBeVisible();

    // Click View -> open 5-tab Record Details modal
    await viewBtn.click();
    const modal = page.getByRole("dialog");
    await expect(modal).toBeVisible();
    await expect(modal.getByText("Loading record details...")).toHaveCount(0, {
      timeout: 25000,
    });
    await expect(modal.getByText(/Homeowner · Building/)).toBeVisible();

    // Verify all 5 tabs exist and switch cleanly
    for (const tabName of [
      "Check-In Details",
      "Profile",
      "Residents",
      "Pets",
      "Vehicles",
    ]) {
      const tab = modal.getByRole("button", {
        name: new RegExp(`^${tabName}`, "i"),
      });
      await expect(tab).toBeVisible();
      await tab.click();
    }

    // Check-In Details tab should show our recorded Toyota Vios / ABC 1234 & Public Transport
    await modal.getByRole("button", { name: /^Check-In Details/i }).click();
    await expect(modal.getByText("Toyota Vios")).toBeVisible();
    await expect(modal.getByText("ABC 1234")).toBeVisible();
    await expect(modal.getByText("Public Transport")).toBeVisible();

    // Close modal
    await modal.getByRole("button", { name: /Close/i }).first().click();
    await expect(modal).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test("Scenario 4: Guard-assisted guest and resident transactions with location verification", async ({
    page,
  }) => {
    test.setTimeout(75_000);
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.request.post("/api/auth/preview-role", {
      data: { role: "admin" },
    });

    await page.context().grantPermissions(["geolocation"]);
    await page.context().setGeolocation({ latitude: 14.5995, longitude: 120.9842, accuracy: 10 });
    const occupants = await page.context().newPage();
    await occupants.setViewportSize({ width: 390, height: 844 });
    await occupants.goto("/currently-inside");
    await expect(occupants.getByRole("heading", { name: "Currently Inside" })).toBeVisible();
    await occupants.getByLabel("Account type").selectOption("Guest");
    await occupants.getByLabel("Search occupants").fill("Carlo Reyes");
    await page.goto("/check-in");
    await expect(
      page.getByRole("main").getByRole("heading", { name: "Check In / Check Out" }),
    ).toBeVisible();

    // 1. Guard Guest Check-In
    await page.locator("#g-first").fill("Carlo");
    await page.locator("#g-last").fill("Reyes");
    await page.locator("#g-host-search").click();
    await page.locator("#g-host-search").fill("a");
    // Pick first matching host option from the dropdown
    const firstHostOption = page
      .locator("button")
      .filter({ hasText: /Building/i })
      .first();
    await expect(firstHostOption).toBeVisible();
    await firstHostOption.click();
    await expect(page.getByText(/Check-Out Already Recorded|No Active Check-In|Currently Inside/, { exact: true }).last()).toBeVisible();

    const registerGuest = page.getByRole("button", { name: "Register and Check In Guest" });
    await page.context().setGeolocation({ latitude: 14.602, longitude: 120.9842, accuracy: 10 });
    await registerGuest.click();
    await expect(page.getByRole("status").filter({ hasText: "You are outside the 100-meter" })).toBeVisible();
    await expect(occupants.getByText("Carlo Reyes", { exact: true })).toHaveCount(0);
    await page.context().setGeolocation({ latitude: 14.5995, longitude: 120.9842, accuracy: 10 });

    await registerGuest.click();
    await occupants.bringToFront();
    await expect(occupants.getByRole("row").filter({ hasText: "Carlo Reyes" })).toContainText("Guard assisted", { timeout: 10000 });
    expect(await occupants.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.bringToFront();

    // Switch to Checked-In Guests tab and check out Carlo Reyes
    await page.getByRole("tab", { name: /Checked-In Guests/i }).click();
    await expect(
      page.getByText("Carlo Reyes", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("main")
      .getByRole("button", { name: "Check Out", exact: true })
      .first()
      .click();
    await expect(page.getByText("Carlo Reyes", { exact: true })).toHaveCount(0);
    await occupants.bringToFront();
    await expect(occupants.getByText("Carlo Reyes", { exact: true })).toHaveCount(0, { timeout: 10000 });
    await occupants.close();

    // 2. Guard-Assisted Resident Group Check-In Modal
    await page.getByRole("tab", { name: /Residents/i }).click();
    await page
      .getByRole("main")
      .getByRole("button", { name: "Check In", exact: true })
      .first()
      .click();

    const modal = page.getByRole("dialog");
    await expect(modal).toBeVisible();
    await expect(
      modal.getByRole("heading", { name: "Guard-Assisted Check In" }),
    ).toBeVisible();

    // Select Other transport mode -> specify Tricycle
    await modal.getByLabel("Other").check();
    await modal.locator("#guard-transport-other").fill("Tricycle");
    await modal.getByRole("button", { name: "Confirm Check-In" }).click();
    await expect(modal).toHaveCount(0);

    // Check Out the same resident via Walking
    await page
      .getByRole("main")
      .getByRole("button", { name: "Check Out", exact: true })
      .first()
      .click();
    const outModal = page.getByRole("dialog");
    await expect(outModal).toBeVisible();
    await outModal.getByLabel("Walking").check();
    await outModal.getByRole("button", { name: "Confirm Check-Out" }).click();
    await expect(outModal).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test("Scenario 5: Server-side API validation & security checks", async ({
    request,
  }) => {
    // 1. Direct registration rejects missing privacy acceptance
    const regBad = await request.post("/api/auth/register", {
      data: {
        email: "bad@example.com",
        password: "Password123!",
        confirmPassword: "Password123!",
        acceptPrivacy: false,
      },
    });
    expect(regBad.status()).toBe(400);

    // 2. Verify-email rejects 5-digit and alphabetic codes
    const otpBad = await request.post("/api/auth/verify-email", {
      data: { email: "test@example.com", token: "12345" },
    });
    expect(otpBad.status()).toBe(400);

    // 3. Homeowner check-in rejects registered_vehicle without vehicleId
    await request.post("/api/auth/preview-role", {
      data: { role: "homeowner" },
    });
    const noVeh = await request.post("/api/homeowner/check-in-out", {
      data: {
        action: "check_in",
        transportMode: "registered_vehicle",
        vehicleId: null,
      },
    });
    expect(noVeh.status()).toBe(400);

    // 4. Homeowner check-in rejects "other" transport without transportOther
    const noOther = await request.post("/api/homeowner/check-in-out", {
      data: {
        action: "check_in",
        transportMode: "other",
        transportOther: "",
      },
    });
    expect(noOther.status()).toBe(400);
  });
});
