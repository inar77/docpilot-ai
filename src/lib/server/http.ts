import "server-only";
import { z } from "zod";
import { sessionClient, configured, adminClient } from "./supabase";
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const uuid = z.string().uuid();
export function checkOrigin(req: Request) {
  const allowed = process.env.APP_ORIGIN || "http://localhost:3200";
  if (req.headers.get("origin") !== new URL(allowed).origin) throw new HttpError(403, "Nieprawidłowe pochodzenie żądania.");
}
export async function jsonBody(req: Request) {
  if (!req.headers.get("content-type")?.includes("application/json")) throw new HttpError(415, "Wymagany JSON.");
  const bytes = await limitedBody(req, 12000);
  try { return JSON.parse(Buffer.from(bytes).toString("utf8")); } catch { throw new HttpError(400, "Nieprawidłowe dane."); }
}
export async function limitedBody(req: Request, max: number): Promise<Uint8Array> {
  if (Number(req.headers.get("content-length")) > max) throw new HttpError(413, "Przekroczono limit rozmiaru.");
  const reader = req.body?.getReader();
  if (!reader) throw new HttpError(400, "Brak danych.");
  const parts: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel(); throw new HttpError(413, "Przekroczono limit rozmiaru."); }
    parts.push(value);
  }
  return Buffer.concat(parts);
}
export async function requireUser() {
  if (!configured()) throw new HttpError(503, "Tryb firmowy wymaga konfiguracji Supabase. Możesz otworzyć demo.");
  const db = await sessionClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) throw new HttpError(401, "Zaloguj się ponownie.");
  return { db, user };
}
export async function requireOrganization(req: Request, admin = false) {
  const organizationId = uuid.parse(new URL(req.url).searchParams.get("organizationId"));
  const ctx = await requireUser();
  const { data, error } = await ctx.db.from("memberships").select("role").eq("organization_id", organizationId).eq("user_id", ctx.user.id).single();
  if (error || !data || (admin && data.role !== "admin")) throw new HttpError(403, "Brak dostępu do tej organizacji lub czynności.");
  return { ...ctx, organizationId, role: data.role as "admin" | "member" };
}
export async function audit(org: string, actor: string, action: string, resource?: string) {
  const { error } = await adminClient().from("audit_events").insert({ organization_id: org, actor_id: actor, action, resource_id: resource || null });
  if (error) throw new Error("AUDIT_WRITE_FAILED");
}
export function rpcError(error: { message: string } | null) {
  if (!error) return;
  if (/Rate limit/.test(error.message)) throw new HttpError(429, "Osiągnięto limit zapytań. Spróbuj w następnej godzinie lub po odnowieniu limitu dziennego.");
  if (/quota|Organization limit/.test(error.message)) throw new HttpError(409, "Osiągnięto limit prototypu (3 organizacje, 100 plików lub 250 MB na organizację).");
  throw new Error("DATABASE_OPERATION_FAILED");
}
export function endpoint(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    try { return await fn(req); }
    catch (error) {
      if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
      if (error instanceof z.ZodError) return Response.json({ error: "Sprawdź format i długość wprowadzonych danych." }, { status: 400 });
      // Never log document text, prompts, credentials or provider error bodies.
      console.error("DocPilot request failed", error instanceof Error ? error.name : "UnknownError");
      return Response.json({ error: "Nie udało się wykonać operacji. Sprawdź konfigurację usług i spróbuj ponownie." }, { status: 503 });
    }
  };
}
