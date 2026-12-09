import { z } from "zod";
import { adminClient } from "@/lib/server/supabase";
import { endpoint, checkOrigin, requireOrganization, HttpError, uuid, audit, jsonBody } from "@/lib/server/http";
function docId(req: Request) { return uuid.parse(new URL(req.url).pathname.split("/").at(-1)); }
export const DELETE = endpoint(async req => {
  checkOrigin(req);
  const { db, user, organizationId } = await requireOrganization(req, true);
  const id = docId(req);
  const { data: doc } = await db.from("documents").select("storage_path").eq("id", id).eq("organization_id", organizationId).single();
  if (!doc) throw new HttpError(404, "Dokument nie istnieje.");
  const admin = adminClient();
  await audit(organizationId, user.id, "document.delete_requested", id);
  const { error: markError } = await admin.from("documents").update({ status: "deleting", lease_token: null }).eq("id", id).eq("organization_id", organizationId);
  if (markError) throw new Error("DELETE_FAILED");
  // Deleting immediately removes RLS access to chunks and storage. The worker
  // retries removal if storage is unavailable or the request is interrupted.
  const { error } = await admin.storage.from("documents").remove([doc.storage_path]);
  if (error) return Response.json({ pending: true }, { status: 202 });
  const { error: deleteError } = await admin.from("documents").delete().eq("id", id).eq("organization_id", organizationId).eq("status", "deleting");
  if (deleteError) throw new Error("DELETE_FAILED");
  return Response.json({ ok: true });
});
export const PATCH = endpoint(async req => {
  checkOrigin(req);
  const { db, user, organizationId } = await requireOrganization(req, true);
  const id = docId(req);
  const body = z.object({ is_current: z.boolean() }).parse(await jsonBody(req));
  const { data: doc } = await db.from("documents").select("id").eq("id", id).eq("organization_id", organizationId).eq("status", "ready").single();
  if (!doc) throw new HttpError(404, "Nie znaleziono gotowego dokumentu.");
  await audit(organizationId, user.id, body.is_current ? "document.activated" : "document.archived", id);
  const { error } = await adminClient().from("documents").update(body).eq("id", id).eq("organization_id", organizationId).eq("status", "ready");
  if (error) throw new Error("UPDATE_FAILED");
  return Response.json({ ok: true });
});
