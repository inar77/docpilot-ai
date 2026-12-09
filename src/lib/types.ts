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
export type Claim = { text: string; citations: { source_id: string; quote: string }[] };
export type Answer = { status: "answered" | "not_found" | "conflict"; claims: Claim[]; sources: Source[]; notice: string; mode: "demo" | "live" };
export type AuditEvent = { id: string; action: string; created_at: string; resource_id: string | null };
