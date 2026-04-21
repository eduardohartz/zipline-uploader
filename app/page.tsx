import UploadForm from "@/components/UploadForm";
import { env } from "@/lib/env";

export default function Page() {
  const maxBytes = env.maxUploadBytes;
  const turnstileSiteKey = env.turnstileSiteKey;
  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-xl">
        <header className="mb-8">
          <p className="text-xs uppercase tracking-[0.18em] text-white/50">Eduardo's Upload Portal</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
            Send a file directly to me.
          </h1>
          <p className="mt-2 text-sm text-white/60">
            Drop a file below, enter the upload key, and you&apos;ll get a shareable link back, I will also get the file.
          </p>
        </header>
        <UploadForm maxBytes={maxBytes} turnstileSiteKey={turnstileSiteKey} />
        <footer className="mt-10 text-center text-xs text-white/30">
          Secure file upload. Authorized people only. Max file size: {(maxBytes / 1e6).toFixed(0)} MB.
        </footer>
      </div>
    </main>
  );
}
