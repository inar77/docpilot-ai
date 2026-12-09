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
/** Polish plural: plural(1, "plik", "pliki", "plików") → plik; 3 → pliki; 5, 12 → plików. */
export function plural(count: number, one: string, few: string, many: string) {
  if (count === 1) return one;
  const units = count % 10, tens = count % 100;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}
