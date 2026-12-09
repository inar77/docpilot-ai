import { z } from "zod";
import { sessionClient, configured } from "@/lib/server/supabase";
import { endpoint, checkOrigin, jsonBody, HttpError } from "@/lib/server/http";
export const POST = endpoint(async req => {
  checkOrigin(req);
  if (!configured()) throw new HttpError(503, "Logowanie będzie dostępne po konfiguracji Supabase. Demo działa bez konta.");
  const body = z.object({ action: z.enum(["login","signup","logout"]), email: z.email().optional(), password: z.string().min(12).max(128).optional() }).parse(await jsonBody(req));
  const db = await sessionClient();
  if (body.action === "logout") { await db.auth.signOut(); return Response.json({ ok: true }); }
  if (!body.email || !body.password) throw new HttpError(400, "Podaj e-mail i hasło (minimum 12 znaków).");
  const result = body.action === "login"
    ? await db.auth.signInWithPassword({ email: body.email, password: body.password })
    : await db.auth.signUp({ email: body.email, password: body.password, options: { emailRedirectTo: `${process.env.APP_ORIGIN || "http://localhost:3200"}/auth/callback` } });
  if (result.error) throw new HttpError(400, "Nie udało się zalogować lub utworzyć konta. Sprawdź dane, potwierdzenie e-mail i limit prób.");
  return Response.json({ ok: true, confirmation: !result.data.session });
});
