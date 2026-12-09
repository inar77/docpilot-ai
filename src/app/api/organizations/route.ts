import { z } from "zod";
import { endpoint, checkOrigin, jsonBody, requireUser, rpcError } from "@/lib/server/http";
export const POST = endpoint(async req => {
  checkOrigin(req);
  const { db } = await requireUser();
  const body = z.object({ name: z.string().trim().min(2).max(100) }).parse(await jsonBody(req));
  const { data, error } = await db.rpc("create_organization", { org_name: body.name });
  rpcError(error);
  return Response.json({ id: data }, { status: 201 });
});
