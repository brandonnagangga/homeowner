import { createClient } from "@supabase/supabase-js";
import { getPublicEnv, getServerSupabaseServiceRoleKey } from "@/lib/env";

export function createAdminSupabaseClient() {
  const { supabaseUrl } = getPublicEnv();
  const serviceRoleKey = getServerSupabaseServiceRoleKey();
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
