import { NextResponse } from "next/server";
import { sessionClient } from "@/lib/server/supabase";
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("code");
  const origin = process.env.APP_ORIGIN || "http://localhost:3200";
  if (code) {
    const db = await sessionClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/app", origin));
  }
  return NextResponse.redirect(new URL("/login?error=confirmation", origin));
}
