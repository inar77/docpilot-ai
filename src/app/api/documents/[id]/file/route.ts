import { endpoint, requireOrganization, HttpError, uuid, audit } from "@/lib/server/http";
export const GET = endpoint(async req => {
  const { db, user, organizationId } = await requireOrganization(req);
  const id = uuid.parse(new URL(req.url).pathname.split("/").at(-2));
  const { data: doc } = await db.from("documents").select("name,kind,storage_path").eq("id", id).eq("organization_id", organizationId).not("status", "in", "(deleting,uploading)").gt("expires_at", new Date().toISOString()).single();
  if (!doc) throw new HttpError(404, "Dokument niedostępny.");
  const { data, error } = await db.storage.from("documents").download(doc.storage_path);
  if (error || !data) throw new HttpError(404, "Plik niedostępny.");
  await audit(organizationId, user.id, "document.downloaded", id);
  // Downloads are attachments: untrusted PDF scripts never execute in the app origin.
  return new Response(data, { headers: { "Content-Type": doc.kind === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.name)}`, "Cache-Control": "private, no-store", "Content-Security-Policy": "sandbox" } });
});
