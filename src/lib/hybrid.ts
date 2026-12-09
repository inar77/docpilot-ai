import { createIndex, search, type SearchChunk } from "./keyword-search";
import type { KeywordRow, Source } from "./types";

/** Reciprocal rank fusion: a chunk scores Σ 1 / (RRF_K + rank) over the lists that contain it. */
const RRF_K = 60;
export const MAX_SOURCES = 10;
/** Keyword candidates fetched from the database per question; it returns chunks with the question's codes first. */
export const KEYWORD_ROWS = 200;
/** At most this many chunks with an exact code from the question are put in front. */
const MAX_PINNED = 6;

export const keywordChunk = (row: KeywordRow): SearchChunk => ({ id: row.id, documentId: row.document_id, text: row.content, page: row.page, locator: row.locator });

export type Retrieval = { sources: Source[]; codes: string[]; missingCodes: string[] };

/**
 * Sources for an answer from both retrievers. Semantic (vector) search finds meaning: "czas rozpędzania" → ACC.
 * Keyword search finds the exact code: F0012, never its neighbour F0021, which sits close to it in vector space.
 * The two rankings are fused by reciprocal rank, and chunks that contain a code from the question go first.
 * `missingCodes`: codes from the question that no candidate contains, i.e. that the documents do not have.
 */
export function fuseSources(question: string, semantic: Source[], keyword: KeywordRow[], max = MAX_SOURCES): Retrieval {
  const result = search(createIndex(keyword.map(keywordChunk)), question, { limit: 50 });
  const lexical = result.hits.filter(hit => hit.exact || hit.coverage >= 0.5);
  const rows = new Map<string, Source>();
  for (const row of keyword) rows.set(row.id, { ...row, similarity: 0 });
  for (const source of semantic) rows.set(source.id, source);
  const score = new Map<string, number>();
  const add = (id: string, rank: number) => score.set(id, (score.get(id) ?? 0) + 1 / (RRF_K + rank + 1));
  semantic.forEach((source, rank) => add(source.id, rank));
  lexical.forEach((hit, rank) => add(hit.chunk.id, rank));
  const byScore = (a: string, b: string) => score.get(b)! - score.get(a)!;
  const codesFound = result.codes.length > result.missingCodes.length;
  const pinned = codesFound ? lexical.filter(hit => hit.exact).map(hit => hit.chunk.id).sort(byScore).slice(0, MAX_PINNED) : [];
  const rest = [...score.keys()].filter(id => !pinned.includes(id)).sort(byScore);
  return { sources: [...pinned, ...rest].slice(0, max).map(id => rows.get(id)!), codes: result.codes, missingCodes: result.missingCodes };
}
