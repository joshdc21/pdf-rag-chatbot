import { promises as fs } from "node:fs";
import path from "node:path";

const UPLOAD_ROOT = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.UPLOAD_DIR || "uploads");

/** Returns an error message if the filename is unsafe/invalid, otherwise null. */
export function validateFilename(name: string): string | null {
  if (!name || !name.trim()) return "Filename can not be empty";
  if (name.length > 200) return "Filename is too long";
  if (/[\\/]/.test(name) || name.includes("..") || /[\x00-\x1f<>:"|?*]/.test(name)) {
    return "Filename contains invalid characters";
  }
  if (!name.toLowerCase().endsWith(".pdf")) return "Filename must end with .pdf";
  return null;
}

function userDir(userId: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error("Invalid user id");
  return path.join(UPLOAD_ROOT, userId);
}

export function filePath(userId: string, filename: string): string {
  const err = validateFilename(filename);
  if (err) throw new Error(err);
  const dir = userDir(userId);
  const full = path.join(dir, filename);
  if (path.dirname(full) !== dir) throw new Error("Invalid path");
  return full;
}

export async function writeTempFile(userId: string, data: Uint8Array): Promise<string> {
  const dir = userDir(userId);
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `.upload-${crypto.randomUUID()}.tmp`);
  await fs.writeFile(tmp, data);
  return tmp;
}

export async function removeQuietly(p: string): Promise<void> {
  await fs.rm(p, { force: true }).catch(() => {});
}

export const moveFile = (from: string, to: string) => fs.rename(from, to);
export const readFile = (p: string) => fs.readFile(p);
