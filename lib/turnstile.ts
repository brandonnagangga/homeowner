export interface TurnstileVerificationResult {
  ok: boolean;
  error?: string;
}

export function isTurnstileServerConfigured(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
}

/**
 * Verifies a Cloudflare Turnstile token on the server.
 * When TURNSTILE_SECRET_KEY is not configured (e.g. local dev or automated tests),
 * verification is skipped so local workflows remain functional.
 */
export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp?: string,
): Promise<TurnstileVerificationResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    const siteKeyConfigured = Boolean(
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim(),
    );
    if (process.env.NODE_ENV === "production" && siteKeyConfigured) {
      return {
        ok: false,
        error: "Security verification is not configured on the server.",
      };
    }
    return { ok: true };
  }

  const cleanedToken = token?.trim();
  if (!cleanedToken) {
    return {
      ok: false,
      error: "Complete the security verification before signing in.",
    };
  }

  try {
    const formData = new URLSearchParams();
    formData.set("secret", secret);
    formData.set("response", cleanedToken);
    if (remoteIp && remoteIp !== "local") {
      formData.set("remoteip", remoteIp);
    }

    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formData.toString(),
        cache: "no-store",
      },
    );

    if (!response.ok) {
      return {
        ok: false,
        error: "Unable to verify the security check. Try again.",
      };
    }

    const payload = (await response.json()) as {
      success?: boolean;
      "error-codes"?: string[];
    };

    if (!payload.success) {
      return {
        ok: false,
        error: "Security verification failed. Complete the check and try again.",
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Unable to reach the security verification service. Try again.",
    };
  }
}
