import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/auth";
import { generateRagResponse } from "@/lib/rag";
import { jsonError, unauthorized } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 120;

const schema = z.object({
  message: z.string().trim().min(1).max(4000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(20000) }))
    .max(100)
    .default([]),
});

export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  if (!process.env.GEMINI_API_KEY) return jsonError("GEMINI_API_KEY is not configured on the server.", 503);

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid request", 400);

  try {
    const answer = await generateRagResponse(parsed.data.message, parsed.data.history, userId);
    return NextResponse.json({ answer });
  } catch (err) {
    console.error("Chat failed:", err);
    return jsonError(`Error generating response: ${(err as Error).message}`, 500);
  }
}
