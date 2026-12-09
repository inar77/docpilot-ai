import { z } from "zod";
import { embed, generateAnswer } from "@/lib/ai";
import { databaseQuery } from "@/lib/keyword-search";
import { fuseSources, KEYWORD_ROWS } from "@/lib/hybrid";
import { noAnswer } from "@/lib/rag";
import { endpoint, checkOrigin, jsonBody, requireOrganization, rpcError, audit, HttpError } from "@/lib/server/http";
import type { Answer, KeywordRow, Source } from "@/lib/types";
export const maxDuration = 180;
export const POST = endpoint(async req => {
  checkOrigin(req);
  const { db, user, organizationId } = await requireOrganization(req);
  const body = z.object({ question: z.string().trim().min(3).max(2000), includeArchived: z.boolean().default(false) }).parse(await jsonBody(req));
  if (!process.env.OPENAI_API_KEY) throw new HttpError(503, "Administrator musi skonfigurować API AI.");
  const limit = await db.rpc("consume_query_limit", { org: organizationId }); rpcError(limit.error);
  // Hybrid retrieval: keyword candidates (exact codes, words) by index and the question's vector, in parallel.
  const { tsquery, keys } = databaseQuery(body.question);
  const [keyword, [vector]] = await Promise.all([
    tsquery || keys.length
      ? db.rpc("keyword_chunks", { org: organizationId, ts_query: tsquery, code_keys: keys, include_archived: body.includeArchived, max_rows: KEYWORD_ROWS })
      : Promise.resolve({ data: [], error: null }),
    embed([body.question])
  ]);
  rpcError(keyword.error);
  const semantic = await db.rpc("match_chunks", { org: organizationId, query_embedding: JSON.stringify(vector), include_archived: body.includeArchived });
  rpcError(semantic.error);
  const retrieval = fuseSources(body.question, (semantic.data ?? []) as Source[], (keyword.data ?? []) as KeywordRow[]);
  // Codes the documents do not contain get no answer: the model is never offered F0021 for a question about F0099.
  const answer: Answer = retrieval.codes.length && retrieval.missingCodes.length === retrieval.codes.length
    ? { ...noAnswer(), notice: `W dostępnych dokumentach nie ma: ${retrieval.missingCodes.join(", ")}. Sprawdź kod lub dodaj dokument, który go opisuje.` }
    : await generateAnswer(body.question, retrieval.sources);
  // Re-check access after external model calls; do not return deleted/expired sources.
  if (answer.sources.length) {
    const [{ data, error }, { data: versions, error: versionError }] = await Promise.all([
      db.from("chunks").select("id").in("id", answer.sources.map(s => s.id)),
      db.from("documents").select("id,is_current,revision,effective_date").in("id", [...new Set(answer.sources.map(s => s.document_id))])
    ]);
    const changed = answer.sources.some(source => !versions?.some(doc => doc.id === source.document_id && doc.is_current === source.is_current && doc.revision === source.revision && doc.effective_date === source.effective_date));
    if (error || versionError || data?.length !== answer.sources.length || changed) throw new HttpError(409, "Dokumenty zmieniły się podczas odpowiedzi. Zadaj pytanie ponownie.");
  }
  const { data: stillMember } = await db.from("memberships").select("role").eq("organization_id", organizationId).eq("user_id", user.id).maybeSingle();
  if (!stillMember) throw new HttpError(403, "Dostęp do organizacji został zmieniony.");
  await audit(organizationId, user.id, `question.${answer.status}`);
  return Response.json(answer);
});
