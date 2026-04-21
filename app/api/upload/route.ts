import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getClientIp, verifyTurnstile } from "@/lib/turnstile";
import { getGuestFolderId, uploadToZipline } from "@/lib/zipline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

function bad(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: Request) {
  const maxBytes = env.maxUploadBytes;

  const lenHeader = req.headers.get("content-length");
  if (lenHeader) {
    const len = Number(lenHeader);
    if (Number.isFinite(len) && len > maxBytes) {
      return bad(413, `File too large. Max ${maxBytes} bytes.`);
    }
  }

  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    return bad(415, "Expected multipart/form-data.");
  }

  if (!req.body) {
    return bad(400, "Empty body.");
  }

  let exceeded = false;
  let total = 0;
  const limitedBody = req.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        total += chunk.byteLength;
        if (total > maxBytes) {
          exceeded = true;
          controller.error(new Error("payload too large"));
          return;
        }
        controller.enqueue(chunk);
      },
    }),
  );
  const limitedReq = new Request(req.url, {
    method: "POST",
    headers: req.headers,
    body: limitedBody,
    // @ts-expect-error Node fetch requires duplex for streamed request bodies
    duplex: "half",
  });

  let form: FormData;
  try {
    form = await limitedReq.formData();
  } catch {
    if (exceeded) return bad(413, `File too large. Max ${maxBytes} bytes.`);
    return bad(400, "Malformed form data.");
  }

  const key = (form.get("key") as string | null) ?? "";
  if (!key || !timingSafeEqual(key, env.uploadKey)) {
    return bad(401, "Invalid upload key. Unauthorized. Leave. Go away. I promice you'll never guess the key. It's very secret. No one else has it. Not even my closest friends. Don't try to brute-force it, you'll just lock yourself out.");
  }

  const turnstileToken = (form.get("turnstileToken") as string | null) ?? null;
  const turnstile = await verifyTurnstile(turnstileToken, getClientIp(req));
  if (!turnstile.ok) {
    return bad(403, turnstile.reason);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return bad(400, "No file provided.");
  }
  if (file.size === 0) {
    return bad(400, "File is empty.");
  }

  let folderId: string;
  try {
    folderId = await getGuestFolderId();
  } catch (err) {
    return bad(502, `Could not resolve upload folder: ${(err as Error).message}`);
  }

  try {
    const result = await uploadToZipline({ file, folderId });
    const first = result.files?.[0];
    if (!first?.url) {
      return bad(502, "Zipline returned no URL.");
    }
    return NextResponse.json({ url: first.url, name: first.name });
  } catch (err) {
    return bad(502, `Upload failed: ${(err as Error).message}`);
  }
}
