import { z } from "zod";
import { adminClient } from "@/lib/server/supabase";
import { endpoint, checkOrigin, requireOrganization, limitedBody, HttpError, rpcError } from "@/lib/server/http";
import { MAX_BYTES, validateFile, ExtractionError } from "@/lib/extract";
export const runtime = "nodejs";
export const POST = endpoint(async req => {
  checkOrigin(req);
  const { db, organizationId } = await requireOrganization(req, true);
  const bytes = await limitedBody(req, MAX_BYTES + 65536);
  const form = await new Response(bytes as BodyInit, { headers: { "Content-Type": req.headers.get("content-type") || "" } }).formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Wybierz plik.");
  const name = z.string().trim().min(1).max(200).parse(file.name.replace(/[\x00-\x1f\\/]/g, "_"));
  const metadata = z.object({ family: z.string().trim().min(1).max(150), revision: z.string().trim().min(1).max(50), date: z.union([z.iso.date(), z.literal("")]) }).parse({ family: form.get("family"), revision: form.get("revision"), date: form.get("date") || "" });
  const buffer = new Uint8Array(await file.arrayBuffer());
  let kind: "pdf" | "docx";
  try { kind = validateFile(name, buffer); } catch (e) { if (e instanceof ExtractionError) throw new HttpError(400, e.message); throw e; }
  const { data: doc, error } = await db.rpc("reserve_document", { org: organizationId, filename: name, filekind: kind, filesize: buffer.length, doc_family: metadata.family, doc_revision: metadata.revision, doc_date: metadata.date || null });
  rpcError(error);
  const admin = adminClient();
  const { error: uploadError } = await admin.storage.from("documents").upload(doc.storage_path, buffer, { contentType: kind === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document", upsert: false });
  if (uploadError) {
    await admin.from("documents").update({ status: "deleting" }).eq("id", doc.id).eq("organization_id", organizationId);
    throw new Error("UPLOAD_FAILED");
  }
  const { data: queued, error: queueError } = await admin.from("documents").update({ status: "queued" }).eq("id", doc.id).eq("organization_id", organizationId).eq("status", "uploading").select("id").maybeSingle();
  if (queueError || !queued) throw new Error("QUEUE_FAILED");
  return Response.json({ id: doc.id, status: "queued" }, { status: 201 });
});
