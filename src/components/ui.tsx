import { AlertTriangle, Check, Clock3, LoaderCircle } from "lucide-react";
import type { DocumentRecord, DocumentStatus } from "@/lib/types";

export const statusLabels: Record<DocumentStatus, string> = { uploading: "Przesyłanie", queued: "W kolejce", indexing: "Indeksowanie", ready: "Gotowy", error: "Błąd indeksowania", deleting: "Usuwanie" };
export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const Icon = status === "ready" ? Check : status === "error" ? AlertTriangle : status === "indexing" || status === "uploading" ? LoaderCircle : Clock3;
  return <span className={`status ${status}`}><Icon size={12} className={status === "indexing" || status === "uploading" ? "spin" : undefined}/>{statusLabels[status]}</span>;
}
/** The mark: a page with one line run over by the highlighter. The same drawing is the tab icon (app/icon.svg). */
export function BrandMark({ size = 28, className = "brand-mark" }: { size?: number; className?: string }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <rect width="32" height="32" rx="7" fill="#1c242d"/>
    <rect x="9" y="6" width="14" height="20" rx="1.5" fill="#fff"/>
    <rect x="10.5" y="13.6" width="11" height="3.6" rx="1" fill="#ffd43b"/>
    <path d="M12 10.5h8M12 15.4h8M12 20.3h5.5" stroke="#1c242d" strokeWidth="1.6" strokeLinecap="round"/>
  </svg>;
}
/**
 * Where a fragment is and which version it comes from, on one plate: s. 138 | v2.1, plus "archiwalna"
 * when the version is no longer current. DOCX has no fixed pages, so it shows the paragraph locator.
 */
export function Plate({ page, locator, revision, current, showCurrent = false }: { page?: number | null; locator?: string; revision: string; current: boolean; showCurrent?: boolean }) {
  return <span className="plate">
    {page ? <span className="plate-page">s. {page}</span> : locator && <span className="plate-page">{locator}</span>}
    <span>v{revision}</span>
    {(showCurrent || !current) && <span className={`plate-state ${current ? "current" : "archived"}`}>{current ? "aktualna" : "archiwalna"}</span>}
  </span>;
}
/** A sheet with the file type on a coloured label: PDF red, DOCX blue. */
export function FileIcon({ kind, compact = false }: { kind: DocumentRecord["kind"]; compact?: boolean }) {
  return <span className={`file-icon ${kind}${compact ? " compact" : ""}`} aria-hidden="true"><span>{kind.toUpperCase()}</span></span>;
}
export function bytesLabel(bytes: number) {
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toLocaleString("pl-PL", { maximumFractionDigits: 1 })} MB` : `${Math.ceil(bytes / 1000)} KB`;
}
/** Page count with the Polish plural: 1 strona, 24 strony, 156 stron. */
export const pages = (count: number) => `${count} ${plural(count, "strona", "strony", "stron")}`;
/** Polish plural: plural(1, "plik", "pliki", "plików") → plik; 3 → pliki; 5, 12 → plików. */
export function plural(count: number, one: string, few: string, many: string) {
  if (count === 1) return one;
  const units = count % 10, tens = count % 100;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}
