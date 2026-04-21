"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Turnstile from "./Turnstile";

type Status =
  | { kind: "idle" }
  | { kind: "verifying" }
  | { kind: "uploading"; pct: number }
  | { kind: "done"; url: string; name: string }
  | { kind: "error"; message: string };

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[i]}`;
}

type Props = {
  maxBytes: number;
  turnstileSiteKey: string | null;
};

export default function UploadForm({ maxBytes, turnstileSiteKey }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [key, setKey] = useState("");
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileRound, setTurnstileRound] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  const maxLabel = useMemo(() => formatBytes(maxBytes), [maxBytes]);

  const pickFile = useCallback(
    (f: File | null) => {
      setStatus({ kind: "idle" });
      if (!f) {
        setFile(null);
        return;
      }
      if (f.size === 0) {
        setStatus({ kind: "error", message: "That file is empty." });
        setFile(null);
        return;
      }
      if (f.size > maxBytes) {
        setStatus({
          kind: "error",
          message: `Too big. Max is ${maxLabel}, that file is ${formatBytes(f.size)}.`,
        });
        setFile(null);
        return;
      }
      setFile(f);
    },
    [maxBytes, maxLabel],
  );

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLLabelElement>) => {
      e.preventDefault();
      setDragging(false);
      const f = e.dataTransfer.files?.[0] ?? null;
      pickFile(f);
    },
    [pickFile],
  );

  const submit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!file || !key || status.kind === "uploading" || status.kind === "verifying") return;
      if (turnstileSiteKey && !turnstileToken) return;

      const resetTurnstile = () => {
        if (turnstileSiteKey) {
          setTurnstileToken(null);
          setTurnstileRound((r) => r + 1);
        }
      };

      setStatus({ kind: "verifying" });
      try {
        const res = await fetch("/api/verify-key", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ key }),
        });
        if (!res.ok) {
          let message = `Verification failed (HTTP ${res.status})`;
          try {
            const body = (await res.json()) as { error?: string };
            if (body.error) message = body.error;
          } catch {
            // ignore
          }
          setStatus({ kind: "error", message });
          return;
        }
      } catch {
        setStatus({ kind: "error", message: "Network error during verification." });
        return;
      }

      const form = new FormData();
      form.append("file", file);
      form.append("key", key);
      if (turnstileToken) form.append("turnstileToken", turnstileToken);

      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;
      xhr.open("POST", "/api/upload");

      xhr.upload.onprogress = (evt) => {
        if (!evt.lengthComputable) return;
        const pct = Math.round((evt.loaded / evt.total) * 100);
        setStatus({ kind: "uploading", pct });
      };

      xhr.onload = () => {
        xhrRef.current = null;
        let body: { url?: string; name?: string; error?: string } = {};
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          body = { error: xhr.responseText || `HTTP ${xhr.status}` };
        }
        if (xhr.status >= 200 && xhr.status < 300 && body.url) {
          setStatus({ kind: "done", url: body.url, name: body.name ?? file.name });
          setFile(null);
          if (inputRef.current) inputRef.current.value = "";
        } else {
          setStatus({ kind: "error", message: body.error ?? `Upload failed (HTTP ${xhr.status})` });
        }
        resetTurnstile();
      };

      xhr.onerror = () => {
        xhrRef.current = null;
        setStatus({ kind: "error", message: "Network error during upload." });
        resetTurnstile();
      };

      xhr.onabort = () => {
        xhrRef.current = null;
        setStatus({ kind: "idle" });
      };

      setStatus({ kind: "uploading", pct: 0 });
      xhr.send(form);
    },
    [file, key, status.kind, turnstileSiteKey, turnstileToken],
  );

  const cancel = useCallback(() => {
    xhrRef.current?.abort();
  }, []);

  const copyUrl = useCallback(async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore
    }
  }, []);

  const uploading = status.kind === "uploading";

  return (
    <form
      onSubmit={submit}
      className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 shadow-[0_0_0_1px_rgba(255,255,255,0.02),0_40px_80px_-30px_rgba(0,0,0,0.8)] backdrop-blur"
    >
      <label
        htmlFor="file"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={[
          "group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
          dragging
            ? "border-indigo-400/70 bg-indigo-400/10"
            : "border-white/15 bg-black/20 hover:border-white/30 hover:bg-black/30",
        ].join(" ")}
      >
        <input
          ref={inputRef}
          id="file"
          type="file"
          className="sr-only"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          disabled={uploading}
        />
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          className="mb-3 text-white/60 transition-colors group-hover:text-white/80"
        >
          <path d="M12 16V4M12 4l-4 4M12 4l4 4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
        </svg>
        {file ? (
          <>
            <p className="max-w-full break-all text-sm text-white">{file.name}</p>
            <p className="mt-1 text-xs text-white/50">{formatBytes(file.size)}</p>
          </>
        ) : (
          <>
            <p className="text-sm text-white/80">
              <span className="font-medium text-white">Drop a file</span> or click to browse
            </p>
            <p className="mt-1 text-xs text-white/40">Up to {maxLabel}</p>
          </>
        )}
      </label>

      <div className="mt-4">
        <label htmlFor="key" className="sr-only">
          Upload key
        </label>
        <input
          id="key"
          type="password"
          autoComplete="off"
          placeholder="Upload key"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          disabled={uploading}
          className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 text-sm text-white placeholder:text-white/35 outline-none transition-colors focus:border-indigo-400/60 focus:bg-black/40"
        />
      </div>

      {turnstileSiteKey && (
        <div className="mt-4">
          <Turnstile
            key={turnstileRound}
            siteKey={turnstileSiteKey}
            onVerify={setTurnstileToken}
          />
        </div>
      )}

      {status.kind === "uploading" && (
        <div className="mt-4">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-indigo-400 to-pink-400 transition-[width] duration-150"
              style={{ width: `${status.pct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-white/50">Uploading… {status.pct}%</p>
        </div>
      )}

      {status.kind === "error" && (
        <p className="mt-4 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {status.message}
        </p>
      )}

      {status.kind === "done" && (
        <div className="mt-4 rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-3">
          <p className="break-all text-xs text-emerald-200/80">Uploaded {status.name}</p>
          <div className="mt-2 flex items-center gap-2">
            <a
              href={status.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 truncate rounded-md bg-black/30 px-2.5 py-1.5 font-mono text-xs text-emerald-100 hover:bg-black/40"
            >
              {status.url}
            </a>
            <button
              type="button"
              onClick={() => copyUrl(status.url)}
              className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-white/80 transition-colors hover:border-white/30 hover:bg-white/10"
            >
              Copy
            </button>
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center gap-3">
        {uploading ? (
          <button
            type="button"
            onClick={cancel}
            className="flex-1 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white/80 transition-colors hover:border-white/30 hover:bg-white/10"
          >
            Cancel
          </button>
        ) : (
          <button
            type="submit"
            disabled={!file || !key || (!!turnstileSiteKey && !turnstileToken)}
            className="flex-1 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Upload
          </button>
        )}
      </div>
    </form>
  );
}
