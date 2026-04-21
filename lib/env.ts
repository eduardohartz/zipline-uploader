const DEFAULT_MAX_BYTES = 524_288_000; // 500 MB

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value.trim();
}

function parseBytes(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.floor(n);
}

export const env = {
  get ziplineUrl() {
    return requireEnv("ZIPLINE_URL").replace(/\/+$/, "");
  },
  get ziplineToken() {
    return requireEnv("ZIPLINE_TOKEN");
  },
  get uploadKey() {
    return requireEnv("UPLOAD_KEY");
  },
  get maxUploadBytes() {
    return parseBytes(process.env.MAX_UPLOAD_BYTES, DEFAULT_MAX_BYTES);
  },
  get folderName() {
    return process.env.GUEST_FOLDER_NAME?.trim() || "Guest Uploads";
  },
  get folderIdOverride() {
    return process.env.ZIPLINE_FOLDER_ID?.trim() || null;
  },
  get turnstileSiteKey() {
    return process.env.TURNSTILE_SITE_KEY?.trim() || null;
  },
  get turnstileSecret() {
    return process.env.TURNSTILE_SECRET_KEY?.trim() || null;
  },
  get turnstileEnabled() {
    return Boolean(
      process.env.TURNSTILE_SITE_KEY?.trim() && process.env.TURNSTILE_SECRET_KEY?.trim(),
    );
  },
};
