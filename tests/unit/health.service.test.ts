import { afterEach, describe, expect, it, vi } from "vitest";
import { checkSystemHealth } from "@/services/health.service";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.restoreAllMocks();
});

describe("System health service", () => {
  it("reports ok when Supabase is not configured yet", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const health = await checkSystemHealth();
    expect(health.status).toBe("ok");
    expect(health.supabase.configured).toBe(false);
    expect(health.supabase.connected).toBe(false);
  });

  it("reports connected when Supabase health endpoint succeeds", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://exampleproject.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "valid-anon-key";

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: "ok" }), { status: 200 }),
    );

    const health = await checkSystemHealth();
    expect(health.status).toBe("ok");
    expect(health.supabase.configured).toBe(true);
    expect(health.supabase.connected).toBe(true);
  });

  it("reports degraded when Supabase health endpoint fails", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://exampleproject.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "valid-anon-key";

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Unavailable", { status: 503 }),
    );

    const health = await checkSystemHealth();
    expect(health.status).toBe("degraded");
    expect(health.supabase.configured).toBe(true);
    expect(health.supabase.connected).toBe(false);
  });
});
