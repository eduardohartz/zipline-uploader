import { env } from "./env";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult =
  | { ok: true }
  | { ok: false; reason: string };

export async function verifyTurnstile(
  token: string | null | undefined,
  remoteIp?: string,
): Promise<TurnstileResult> {
  if (!env.turnstileEnabled) return { ok: true };
  if (!token) return { ok: false, reason: "Missing Turnstile token." };

  const secret = env.turnstileSecret;
  if (!secret) return { ok: false, reason: "Turnstile secret not configured." };

  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token);
  if (remoteIp) body.set("remoteip", remoteIp);

  let res: Response;
  try {
    res = await fetch(VERIFY_URL, { method: "POST", body });
  } catch (err) {
    return { ok: false, reason: `Turnstile network error: ${(err as Error).message}` };
  }

  if (!res.ok) {
    return { ok: false, reason: `Turnstile HTTP ${res.status}` };
  }

  const data = (await res.json().catch(() => null)) as
    | { success?: boolean; "error-codes"?: string[] }
    | null;

  if (data?.success) return { ok: true };
  const codes = data?.["error-codes"]?.join(", ") || "unknown";
  return { ok: false, reason: `Turnstile verification failed (${codes}).` };
}

export function getClientIp(req: Request): string | undefined {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  const xr = req.headers.get("x-real-ip");
  if (xr) return xr;
  return undefined;
}
