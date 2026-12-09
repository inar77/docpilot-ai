import { endpoint, requireOrganization } from "@/lib/server/http";
export const GET = endpoint(async req => {
  const { db, organizationId } = await requireOrganization(req, true);
  const { data, error } = await db.from("audit_events").select("id,action,resource_id,created_at").eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("AUDIT_READ_FAILED");
  return Response.json(data);
});
