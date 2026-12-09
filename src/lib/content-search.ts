import { searchDocuments, type SearchHit, type SearchIndex } from "./keyword-search";
import type { ContentHit, ContentSearch } from "./types";

/**
 * Library search in the text of documents: documents with a chunk that holds most of the query's weight (codes
 * weigh most) and, when the query names codes found in the library, at least one of them. Each document comes
 * with its best highlighted fragments. The demo runs it on the synthetic files in the
 * browser; /api/search runs it on the chunks the database found for the query.
 */
export const LIBRARY_SEARCH = { minCoverage: 0.6, requireExact: true, perDocument: 2, snippetTokens: 22, limit: 50 } as const;
export const MIN_LIBRARY_QUERY = 2;

export function toContentHit(hit: SearchHit): ContentHit {
  return { chunk_id: hit.chunk.id, page: hit.chunk.page ?? null, locator: hit.chunk.locator ?? "", snippet: hit.snippet, quote: hit.quote, matched: hit.matched };
}

export function contentSearch(index: SearchIndex, query: string, documentIds?: Iterable<string>): ContentSearch {
  const result = searchDocuments(index, query, { ...LIBRARY_SEARCH, documentIds });
  return {
    documents: result.documents.map(match => ({ document_id: match.documentId, count: match.count, hits: match.hits.map(toContentHit) })),
    missing: result.missing, missingCodes: result.missingCodes
  };
}
