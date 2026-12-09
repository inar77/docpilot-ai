import { endpoint, requireUser, uuid, HttpError } from "@/lib/server/http";
export const GET = endpoint(async req => {
  const { db, user } = await requireUser();
  const { data: organizations, error: orgError } = await db.from("organizations").select("id,name,retention_days").order("created_at");
  if (orgError) throw new Error("WORKSPACE_FAILED");
  const requested = new URL(req.url).searchParams.get("organizationId");
  if (requested) uuid.parse(requested);
  const organization = requested ? organizations.find(o => o.id === requested) : organizations[0];
  if (requested && !organization) throw new HttpError(403, "Brak dostępu do organizacji.");
  if (!organization) return Response.json({ organizations, organization: null, documents: [], role: "member", email: user.email });
  const [{ data: member }, { data: documents, error }] = await Promise.all([
    db.from("memberships").select("role").eq("organization_id", organization.id).eq("user_id", user.id).single(),
    db.from("documents").select("id,organization_id,name,kind,status,bytes,page_count,chunk_count,revision,family,effective_date,is_current,created_at,expires_at,error_message").eq("organization_id", organization.id).order("created_at", { ascending: false })
  ]);
  if (error || !member) throw new Error("WORKSPACE_FAILED");
  return Response.json({ organizations, organization, documents, role: member.role, email: user.email });
});
