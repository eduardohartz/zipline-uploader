import { createHash } from "crypto";
import { env } from "./env";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const EXPECTED_ACTION = "guest-upload";

export type TurnstileResult =
  | { ok: true }
  | { ok: false; reason: string };

function tokenIdempotencyKey(token: string): string {
  const hash = createHash("sha256").update(token).digest();
  const bytes = Uint8Array.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export async function verifyTurnstile(
  token: string | null | undefined,
  remoteIp?: string,
): Promise<TurnstileResult> {
  if (!env.turnstileEnabled) return { ok: true };
  if (!token) return { ok: false, reason: "Missing verification token." };

  const secret = env.turnstileSecret;
  if (!secret) return { ok: false, reason: "Verification not configured." };

  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token);
  body.set("idempotency_key", tokenIdempotencyKey(token));
  if (remoteIp) body.set("remoteip", remoteIp);

  let res: Response;
  try {
    res = await fetch(VERIFY_URL, { method: "POST", body });
  } catch (err) {
    return { ok: false, reason: `Verification network error: ${(err as Error).message}` };
  }

  if (!res.ok) {
    return { ok: false, reason: `Verification HTTP ${res.status}` };
  }

  const data = (await res.json().catch(() => null)) as
    | { success?: boolean; action?: string; "error-codes"?: string[] }
    | null;

  if (!data?.success) {
    const codes = data?.["error-codes"]?.join(", ") || "unknown";
    return { ok: false, reason: `Verification failed (${codes}).` };
  }

  if (data.action && data.action !== EXPECTED_ACTION) {
    return { ok: false, reason: `Verification action mismatch (${data.action}).` };
  }

  return { ok: true };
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
