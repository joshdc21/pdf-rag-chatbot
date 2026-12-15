import { NextResponse } from "next/server";

export const jsonError = (message: string, status: number) => NextResponse.json({ error: message }, { status });
export const unauthorized = () => jsonError("Not signed in", 401);
