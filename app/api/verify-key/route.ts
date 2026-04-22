import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getClientIp, verifyTurnstile } from "@/lib/turnstile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

export async function POST(req: Request) {
  let key = "";
  let verifyToken: string | null = null;
  try {
    const body = (await req.json()) as { key?: unknown; verifyToken?: unknown };
    if (typeof body.key === "string") key = body.key;
    if (typeof body.verifyToken === "string") verifyToken = body.verifyToken;
  } catch {
    return NextResponse.json({ error: "Malformed JSON." }, { status: 400 });
  }

  const verification = await verifyTurnstile(verifyToken, getClientIp(req));
  if (!verification.ok) {
    return NextResponse.json({ error: verification.reason }, { status: 403 });
  }

  if (!key || !timingSafeEqual(key, env.uploadKey)) {
    return NextResponse.json(
      {
        error:
          "Invalid upload key. Unauthorized. Leave. Go away. I promice you'll never guess the key. It's very secret. No one else has it. Not even my closest friends. Don't try to brute-force it, you'll just lock yourself out.",
      },
      { status: 401 },
    );
  }

  return NextResponse.json({ ok: true });
}
