import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "@/lib/db";
import { jsonError } from "@/lib/http";

const schema = z.object({
  name: z.string().trim().max(100).optional().default(""),
  email: z.string().trim().toLowerCase().email("Please enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(parsed.error.issues[0]?.message ?? "Invalid input", 400);
  const { name, email, password } = parsed.data;

  const hash = await bcrypt.hash(password, 12);
  try {
    await pool.query("INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)", [name || null, email, hash]);
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return jsonError("An account with this email already exists", 409);
    throw err;
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
