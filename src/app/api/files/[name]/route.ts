import { currentUserId } from "@/auth";
import { userOwnsDocument } from "@/lib/documents";
import { filePath, readFile } from "@/lib/storage";
import { jsonError, unauthorized } from "@/lib/http";

export const runtime = "nodejs";

/** Serves one of the signed-in user's PDFs. Citation links point here with #page=N. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const filename = (await params).name; // Next.js already URL-decodes params

  if (!(await userOwnsDocument(userId, filename))) return jsonError("Not found", 404);
  let data: Buffer;
  try {
    data = await readFile(filePath(userId, filename));
  } catch {
    return jsonError("Not found", 404);
  }
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
