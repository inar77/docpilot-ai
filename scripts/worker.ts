import { createClient } from "@supabase/supabase-js";
import { embed } from "../src/lib/ai";
import { extract, chunkParts, ExtractionError } from "../src/lib/extract";

for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "OPENAI_API_KEY"]) {
  if (!process.env[key]) throw new Error(`Brak zmiennej ${key} w .env.local`);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
let stopping = false;
process.on("SIGINT", () => { stopping = true; });
process.on("SIGTERM", () => { stopping = true; });

async function housekeeping() {
  const { error } = await db.rpc("maintenance");
  if (error) throw new Error("MAINTENANCE_FAILED");
  const { data: deleting, error: readError } = await db.from("documents").select("id,organization_id,storage_path").eq("status", "deleting").limit(50);
  if (readError) throw new Error("CLEANUP_READ_FAILED");
  for (const doc of deleting || []) {
    const { error: storageError } = await db.storage.from("documents").remove([doc.storage_path]);
    if (storageError) continue;
    const { error: deleteError } = await db.from("documents").delete().eq("id", doc.id).eq("status", "deleting");
    if (!deleteError) await db.from("audit_events").insert({ organization_id: doc.organization_id, action: "document.deleted", resource_id: doc.id });
  }
}
async function work() {
  await housekeeping();
  const { data, error } = await db.rpc("claim_document");
  if (error) throw new Error("CLAIM_FAILED");
  const doc = data?.[0];
  if (!doc) return false;
  try {
    const { data: blob, error: fileError } = await db.storage.from("documents").download(doc.storage_path);
    if (fileError || !blob) throw new Error("DOWNLOAD_FAILED");
    const result = await extract(new Uint8Array(await blob.arrayBuffer()), doc.kind);
    const chunks = chunkParts(result.parts);
    const vectors: number[][] = [];
    for (let i = 0; i < chunks.length; i += 32) {
      // Renew the lease and stop when deletion or another worker invalidates it.
      const { data: active, error: leaseError } = await db.from("documents").update({ claimed_at: new Date().toISOString() }).eq("id", doc.id).eq("lease_token", doc.lease_token).eq("status", "indexing").select("id").maybeSingle();
      if (leaseError) throw new Error("LEASE_FAILED");
      if (!active) return true;
      vectors.push(...await embed(chunks.slice(i, i + 32).map(c => c.content)));
    }
    const { error: saveError } = await db.rpc("complete_index", {
      doc_id: doc.id, token: doc.lease_token, pages: result.pages,
      parts: chunks.map((c, i) => ({ ...c, embedding: JSON.stringify(vectors[i]) }))
    });
    if (saveError) throw new Error("INDEX_SAVE_FAILED");
    console.log("Index job completed", doc.id);
  } catch (error) {
    const permanent = error instanceof ExtractionError;
    const { error: updateError } = await db.from("documents").update({
      status: permanent || doc.attempts >= 3 ? "error" : "queued", lease_token: null,
      error_message: permanent ? error.message : "Indeksowanie nie powiodło się. Proces ponowi próbę do 3 razy; sprawdź konfigurację usług."
    }).eq("id", doc.id).eq("lease_token", doc.lease_token).eq("status", "indexing");
    if (updateError) console.error("Could not save job failure", doc.id);
    console.error("Index job failed", doc.id, permanent ? "extraction" : "provider_or_storage");
  }
  return true;
}

console.log("DocPilot worker started. No document contents are logged.");
do {
  try { await work(); } catch { console.error("Worker cycle failed; retrying in 10 seconds."); }
  if (process.argv.includes("--once")) break;
  if (!stopping) await new Promise(resolve => setTimeout(resolve, 10000));
} while (!stopping);
