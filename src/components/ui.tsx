import { AlertTriangle, Check, Clock3, FileText, LoaderCircle } from "lucide-react";
import type { DocumentRecord, DocumentStatus } from "@/lib/types";

export const statusLabels: Record<DocumentStatus, string> = { uploading: "Przesyłanie", queued: "W kolejce", indexing: "Indeksowanie", ready: "Gotowy", error: "Błąd indeksowania", deleting: "Usuwanie" };
export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const Icon = status === "ready" ? Check : status === "error" ? AlertTriangle : status === "indexing" || status === "uploading" ? LoaderCircle : Clock3;
  return <span className={`status ${status}`}><Icon size={12} className={status === "indexing" || status === "uploading" ? "spin" : undefined}/>{statusLabels[status]}</span>;
}
export function FileIcon({ kind, compact = false }: { kind: DocumentRecord["kind"]; compact?: boolean }) {
  return <span className={`file-icon ${kind} ${compact ? "compact" : ""}`} aria-hidden="true"><FileText size={compact ? 18 : 22}/>{!compact && <small>{kind.toUpperCase()}</small>}</span>;
}
export function bytesLabel(bytes: number) {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} MB` : `${Math.ceil(bytes / 1000)} KB`;
}
