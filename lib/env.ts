export interface PublicEnv {
  appName: string;
  appUrl: string;
  appTimezone: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

const PLACEHOLDER_PREFIXES = ["https://your-project-ref", "your-supabase-"];

function isPlaceholder(value: string | undefined): boolean {
  if (!value || value.trim() === "") {
    return true;
  }

  return PLACEHOLDER_PREFIXES.some((prefix) => value.startsWith(prefix));
}

export function getPublicEnv(): PublicEnv {
  return {
    appName: process.env.NEXT_PUBLIC_APP_NAME ?? "Resident Portal",
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    appTimezone: process.env.NEXT_PUBLIC_APP_TIMEZONE ?? "Asia/Manila",
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    supabaseAnonKey:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      "",
  };
}

export function isSupabaseConfigured(): boolean {
  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();
  return !isPlaceholder(supabaseUrl) && !isPlaceholder(supabaseAnonKey);
}

export function getServerSupabaseServiceRoleKey(): string {
  if (typeof window !== "undefined") {
    throw new Error("Server environment values are not available in the browser.");
  }

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (isPlaceholder(key)) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured.");
  }

  return key;
}
