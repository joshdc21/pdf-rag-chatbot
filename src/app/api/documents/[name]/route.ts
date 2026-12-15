import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/auth";
import { deleteDocument, renameDocument } from "@/lib/documents";
import { jsonError, unauthorized } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ name: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const { name } = await params; // already URL-decoded by Next.js

  const body = z.object({ newName: z.string() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return jsonError("newName is required", 400);

  try {
    const error = await renameDocument(userId, name, body.data.newName);
    if (error) return jsonError(error, 400);
  } catch (err) {
    return jsonError(`Error renaming document: ${(err as Error).message}`, 500);
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const { name } = await params; // already URL-decoded by Next.js
  try {
    await deleteDocument(userId, name);
  } catch (err) {
    return jsonError(`Error deleting document: ${(err as Error).message}`, 400);
  }
  return NextResponse.json({ ok: true });
}
