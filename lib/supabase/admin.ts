import { createClient } from "@supabase/supabase-js";
import {
  getPublicEnv,
  getServerSupabaseServiceRoleKey,
  isSupabaseConfigured,
} from "@/lib/env";

export function createAdminSupabaseClient() {
  if (typeof window !== "undefined") {
    throw new Error("Admin Supabase client can only run on the server.");
  }

  if (!isSupabaseConfigured()) {
    throw new Error("Supabase environment variables are not configured.");
  }

  const { supabaseUrl } = getPublicEnv();
  const serviceRoleKey = getServerSupabaseServiceRoleKey();

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
