import { z } from "zod";
import { createIndex, databaseQuery } from "@/lib/keyword-search";
import { contentSearch, MIN_LIBRARY_QUERY } from "@/lib/content-search";
import { keywordChunk } from "@/lib/hybrid";
import { endpoint, checkOrigin, jsonBody, requireOrganization, rpcError } from "@/lib/server/http";
import type { ContentSearch, KeywordRow } from "@/lib/types";

/**
 * Library search in document text, without AI: the database finds candidate chunks by index (RLS applies),
 * and the same engine as the demo ranks them and cuts the highlighted fragments. Current and archived versions.
 * POST keeps the searched words out of URLs, and so out of access logs, like questions to /api/ask.
 */
export const POST = endpoint(async req => {
  checkOrigin(req);
  const { db, organizationId } = await requireOrganization(req);
  const { query } = z.object({ query: z.string().trim().min(MIN_LIBRARY_QUERY).max(200) }).parse(await jsonBody(req));
  const { tsquery, keys } = databaseQuery(query);
  if (!tsquery && !keys.length) return Response.json({ documents: [], missing: [], missingCodes: [] } satisfies ContentSearch);
  const limit = await db.rpc("consume_search_limit", { org: organizationId }); rpcError(limit.error);
  const { data, error } = await db.rpc("keyword_chunks", { org: organizationId, ts_query: tsquery, code_keys: keys, include_archived: true, max_rows: 300 });
  rpcError(error);
  return Response.json(contentSearch(createIndex(((data ?? []) as KeywordRow[]).map(keywordChunk)), query));
});
