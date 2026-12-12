import { afterEach, describe, expect, it } from "vitest";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { paginationSchema, requiredTextSchema } from "@/validations/common";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("Environment configuration", () => {
  it("returns default public environment values", () => {
    delete process.env.NEXT_PUBLIC_APP_NAME;
    delete process.env.NEXT_PUBLIC_APP_TIMEZONE;

    const env = getPublicEnv();
    expect(env.appName).toBe("Resident Portal");
    expect(env.appTimezone).toBe("Asia/Manila");
  });

  it("treats placeholder Supabase credentials as unconfigured", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://your-project-ref.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "your-supabase-anon-key";

    expect(isSupabaseConfigured()).toBe(false);
  });

  it("recognizes valid Supabase credentials as configured", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://exampleproject.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";

    expect(isSupabaseConfigured()).toBe(true);
  });
});

describe("Common validations", () => {
  it("validates required text and trims whitespace", () => {
    const schema = requiredTextSchema("Building No.");
    expect(schema.parse("  Bldg 1  ")).toBe("Bldg 1");
    expect(() => schema.parse("   ")).toThrow("Building No. is required.");
  });

  it("applies default pagination bounds", () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });
});
