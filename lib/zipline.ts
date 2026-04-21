import { env } from "./env";

type Folder = { id: string; name: string };

type UploadResult = {
  files: Array<{ id: string; name: string; type: string; url: string }>;
};

let folderPromise: Promise<string> | null = null;

function authHeaders(extra?: HeadersInit): HeadersInit {
  return {
    Authorization: env.ziplineToken,
    Accept: "application/json",
    ...(extra ?? {}),
  };
}

async function readError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const json = JSON.parse(text) as { error?: string; code?: number };
    return json.error || text || `HTTP ${res.status}`;
  } catch {
    return text || `HTTP ${res.status}`;
  }
}

async function listFolders(): Promise<Folder[]> {
  const res = await fetch(`${env.ziplineUrl}/api/user/folders?noincl=true`, {
    method: "GET",
    headers: authHeaders(),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Failed to list folders: ${await readError(res)}`);
  }
  const data = (await res.json()) as Folder[];
  return Array.isArray(data) ? data : [];
}

async function createFolder(name: string): Promise<Folder> {
  const res = await fetch(`${env.ziplineUrl}/api/user/folders`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ name, isPublic: false }),
  });
  if (!res.ok) {
    throw new Error(`Failed to create folder: ${await readError(res)}`);
  }
  return (await res.json()) as Folder;
}

async function resolveFolderId(): Promise<string> {
  if (env.folderIdOverride) return env.folderIdOverride;
  const name = env.folderName;
  const existing = await listFolders();
  const match = existing.find((f) => f.name === name);
  if (match) return match.id;
  const created = await createFolder(name);
  return created.id;
}

export function getGuestFolderId(): Promise<string> {
  if (!folderPromise) {
    folderPromise = resolveFolderId().catch((err) => {
      folderPromise = null;
      throw err;
    });
  }
  return folderPromise;
}

export async function uploadToZipline(args: {
  file: File;
  folderId: string;
}): Promise<UploadResult> {
  const body = new FormData();
  body.append("file", args.file, args.file.name);

  const res = await fetch(`${env.ziplineUrl}/api/upload`, {
    method: "POST",
    headers: authHeaders({
      "x-zipline-folder": args.folderId,
      "x-zipline-format": "random",
    }),
    body,
  });

  if (!res.ok) {
    throw new Error(await readError(res));
  }
  return (await res.json()) as UploadResult;
}
