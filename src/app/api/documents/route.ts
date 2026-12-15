import { NextResponse } from "next/server";
import { currentUserId } from "@/auth";
import { ingestPdf, listDocuments } from "@/lib/documents";
import { unauthorized, jsonError } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_FILE_BYTES = 200 * 1024 * 1024;

export async function GET() {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  return NextResponse.json({ documents: await listDocuments(userId) });
}

/** Multipart upload: one or more `files` fields. Each file is processed independently. */
export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();

  const form = await req.formData().catch(() => null);
  const files = (form?.getAll("files") ?? []).filter((f): f is File => f instanceof File);
  if (files.length === 0) return jsonError("Please select at least one PDF file before processing.", 400);

  const results = [];
  for (const file of files) {
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error("File is larger than 200MB");
      const data = new Uint8Array(await file.arrayBuffer());
      results.push({ ok: true as const, ...(await ingestPdf(userId, file.name, data)) });
    } catch (err) {
      console.error(`Failed to process ${file.name}:`, err);
      results.push({ ok: false as const, filename: file.name, error: (err as Error).message });
    }
  }
  return NextResponse.json({ results, documents: await listDocuments(userId) });
}
