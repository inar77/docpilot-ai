import type { Snippet } from "./keyword-search";
export type DocumentStatus = "uploading" | "queued" | "indexing" | "ready" | "error" | "deleting";
export type DocumentRecord = {
  id: string; organization_id: string; name: string; kind: "pdf" | "docx";
  status: DocumentStatus; bytes: number; page_count: number | null; chunk_count: number;
  revision: string; family: string; effective_date: string | null; is_current: boolean;
  created_at: string; expires_at: string; error_message: string | null;
};
export type Organization = { id: string; name: string; retention_days: number };
export type Workspace = { organizations: Organization[]; organization: Organization | null; role: "admin" | "member"; documents: DocumentRecord[]; email: string };
export type Source = { id: string; document_id: string; name: string; page: number | null; locator: string; content: string; revision: string; effective_date: string | null; is_current: boolean; similarity: number };
/** A chunk found by keyword search in the database (public.keyword_chunks): a source without a vector similarity. */
export type KeywordRow = Omit<Source, "similarity">;
export type Claim = { text: string; citations: { source_id: string; quote: string }[] };
/** Demo answers come from keyword search: the highlighted snippet behind each source, and query words found nowhere. */
export type KeywordMatch = { source_id: string; snippet: Snippet; matched: string[]; heading?: string };
export type Answer = { status: "answered" | "not_found" | "conflict"; claims: Claim[]; sources: Source[]; notice: string; mode: "demo" | "live"; matches?: KeywordMatch[]; missing?: string[] };
/** Library search in document text: the best chunks of each matching document. */
export type ContentHit = { chunk_id: string; page: number | null; locator: string; snippet: Snippet; quote: string; matched: string[] };
export type ContentMatch = { document_id: string; count: number; hits: ContentHit[] };
export type ContentSearch = { documents: ContentMatch[]; missing: string[]; missingCodes: string[] };
export type AuditEvent = { id: string; action: string; created_at: string; resource_id: string | null };
