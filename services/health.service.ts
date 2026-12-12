import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import type { SupabaseHealthInfo, SystemHealthResponse } from "@/types";

export async function checkSupabaseConnectivity(): Promise<SupabaseHealthInfo> {
  if (!isSupabaseConfigured()) {
    return {
      configured: false,
      connected: false,
      message: "Supabase environment variables are not configured.",
    };
  }

  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/health`, {
      method: "GET",
      headers: {
        apikey: supabaseAnonKey,
      },
      cache: "no-store",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      return {
        configured: true,
        connected: true,
        message: "Supabase connection verified.",
      };
    }

    return {
      configured: true,
      connected: false,
      message: "Supabase service did not return a healthy response.",
    };
  } catch {
    return {
      configured: true,
      connected: false,
      message: "Unable to reach the Supabase service.",
    };
  }
}

export async function checkSystemHealth(): Promise<SystemHealthResponse> {
  const { appName, appTimezone } = getPublicEnv();
  const supabase = await checkSupabaseConnectivity();

  return {
    status: !supabase.configured || supabase.connected ? "ok" : "degraded",
    appName,
    timezone: appTimezone,
    timestamp: new Date().toISOString(),
    supabase,
  };
}
