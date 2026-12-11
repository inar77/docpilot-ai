"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowDownToLine, FileText, PanelRightClose, X, LoaderCircle } from "lucide-react";
import type { DocumentRecord, Source } from "@/lib/types";
import type { Snippet } from "@/lib/keyword-search";
import { FileIcon, Plate } from "./ui";
import { Highlighted } from "./highlighted";
const PdfViewer = dynamic(() => import("./pdf-viewer").then(m => m.PdfViewer), { ssr: false, loading: () => <div className="viewer-state" role="status"><LoaderCircle className="spin" size={20}/>Uruchamiam podgląd PDF…</div> });
/** `snippet`: the fragment found by keyword search, shown with the query's words marked. */
export type SourcePreview = { document: DocumentRecord; source?: Source; quote?: string; snippet?: Snippet };

export function SourceInspector({ preview, demo, organizationId, open, onClose, dialogOnly = false }: {
  preview: SourcePreview | null; demo: boolean; organizationId: string; open: boolean; onClose: () => void; dialogOnly?: boolean;
}) {
  const [wide, setWide] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const media = window.matchMedia("(min-width: 1180px)"); const update = () => setWide(media.matches); update(); media.addEventListener("change", update); return () => media.removeEventListener("change", update); }, []);
  const modal = !wide || dialogOnly;
  useEffect(() => {
    if (!modal) return;
    if (open && preview && dialog.current && !dialog.current.open) dialog.current.showModal();
    else if (dialog.current?.open) dialog.current.close();
  }, [open, preview, modal]);

  const doc = preview?.document;
  const source = preview?.source;
  const fileUrl = doc ? demo ? `/demo-documents/${doc.id}.${doc.kind}` : `/api/documents/${doc.id}/file?organizationId=${encodeURIComponent(organizationId)}` : "";
  const content = <>
    <div className="pane-heading"><div><h2 id={modal ? "source-dialog-title" : undefined}>Podgląd źródła</h2></div>{doc && <button className="icon-button" aria-label="Zamknij podgląd źródła" title="Zamknij podgląd" onClick={onClose}>{modal ? <X size={18}/> : <PanelRightClose size={17}/>}</button>}</div>
    {doc && <>
      <div className="source-document-header"><FileIcon kind={doc.kind} compact/><div><h3 title={doc.name}>{doc.name}</h3><Plate revision={doc.revision} current={doc.is_current} showCurrent/></div><a href={fileUrl} download={demo ? doc.name : undefined} className="icon-button" aria-label="Pobierz oryginał" title="Pobierz oryginał"><ArrowDownToLine size={17}/></a></div>
      {demo && <div className="source-mode-note">Dokument fikcyjny, podgląd oryginalnego pliku</div>}
      {source && <div className="evidence-excerpt"><div><span className="excerpt-label">{preview?.snippet ? "Znaleziony fragment" : "Cytowany fragment"}</span><span className="excerpt-page">{source.page ? `Strona ${source.page}` : source.locator}</span></div><blockquote>{preview?.snippet ? <Highlighted snippet={preview.snippet} lines/> : preview?.quote || source.content}</blockquote></div>}
      {doc.kind === "pdf" ? <PdfViewer key={fileUrl} url={fileUrl} initialPage={source?.page || 1} label={doc.name}/> : <div className="docx-preview"><FileText size={30}/><h3>{source ? "Fragment dokumentu DOCX" : "Dokument tekstowy DOCX"}</h3><p>DOCX nie ma stałej paginacji. Cytaty wskazują akapit, a pełną treść otworzysz w pobranym pliku.</p>{source && <div className="docx-text">{source.content}</div>}<a className="secondary" href={fileUrl} download={demo ? doc.name : undefined}><ArrowDownToLine size={15}/>Pobierz dokument</a></div>}
    </>}
  </>;
  if (modal) return <dialog ref={dialog} className="source-drawer" aria-labelledby="source-dialog-title" onCancel={onClose} onClose={() => { if (open) onClose(); }}>{open && content}</dialog>;
  // Side by side, the sheet appears only with a source to show: until then the conversation keeps the room.
  if (!doc) return null;
  return <aside className="source-inspector" aria-label="Podgląd źródła">{content}</aside>;
}
