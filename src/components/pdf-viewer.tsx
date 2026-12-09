"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, AlertCircle, LoaderCircle, Maximize2 } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";

export function PdfViewer({ url, initialPage = 1, label }: { url: string; initialPage?: number; label: string }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(initialPage);
  const [draft, setDraft] = useState(String(initialPage));
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState("");
  const [rendering, setRendering] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [width, setWidth] = useState(320);
  const [pageText, setPageText] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    let task: ReturnType<typeof import("pdfjs-dist")["getDocument"]> | undefined;
    const controller = new AbortController();
    setPdf(null); setError(""); setRendering(true); setPageText("");
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal, credentials: "same-origin", cache: "no-store" });
        if (!response.ok) throw new Error(response.status === 401 || response.status === 403 || response.status === 404 ? "Plik jest niedostępny lub zmieniły się Twoje uprawnienia." : "Nie udało się pobrać pliku PDF.");
        const data = new Uint8Array(await response.arrayBuffer());
        if (disposed) return;
        const pdfjs = await import("pdfjs-dist");
        if (disposed) return;
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
        // Canvas-only viewing: no PDF JavaScript, HTML annotation actions or XFA.
        task = pdfjs.getDocument({ data, isEvalSupported: false, enableXfa: false, useSystemFonts: true });
        const document = await task.promise;
        if (disposed) return;
        setPdf(document);
      } catch (e) {
        if (!disposed) { setError(e instanceof Error ? e.message : "Nie udało się otworzyć PDF."); setRendering(false); }
      }
    }
    void load();
    return () => { disposed = true; controller.abort(); void task?.destroy(); };
  }, [url, attempt]);

  useEffect(() => {
    const target = Math.max(1, Math.min(initialPage, pdf?.numPages || initialPage));
    setPage(target); setDraft(String(target)); setZoom(1);
  }, [initialPage, pdf]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => setWidth(Math.max(180, entries[0].contentRect.width - 36)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!pdf) return;
    let cancelled = false;
    let renderTask: ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]> | undefined;
    setRendering(true); setError(""); setPageText("");
    if (canvasRef.current) canvasRef.current.dataset.rendered = "false";
    async function render() {
      try {
        const current = await pdf!.getPage(page);
        if (cancelled || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const viewport = current.getViewport({ scale: width / current.getViewport({ scale: 1 }).width * zoom });
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * ratio); canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`; canvas.style.height = `${Math.floor(viewport.height)}px`;
        renderTask = current.render({ canvas, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
        await renderTask.promise;
        const text = await current.getTextContent();
        if (cancelled) return;
        setPageText(text.items.map(item => "str" in item ? item.str : "").join(" "));
        canvas.dataset.rendered = "true"; setRendering(false);
      } catch (e) {
        if (!cancelled) { setError(e instanceof Error && e.name === "PasswordException" ? "Ten PDF jest zabezpieczony hasłem. Pobierz oryginał, aby go otworzyć." : "Nie udało się wyrenderować strony. Spróbuj ponownie lub pobierz oryginał."); setRendering(false); }
      }
    }
    void render();
    return () => { cancelled = true; renderTask?.cancel(); };
  }, [pdf, page, width, zoom]);

  function go(value: number) {
    if (!pdf || !Number.isFinite(value)) { setDraft(String(page)); return; }
    const target = Math.min(pdf.numPages, Math.max(1, Math.trunc(value)));
    setPage(target); setDraft(String(target));
  }
  return <div className="pdf-viewer">
    <div className="pdf-toolbar" aria-label="Nawigacja PDF">
      <div className="pdf-pagination"><button className="icon-button" aria-label="Poprzednia strona PDF" disabled={!pdf || page <= 1} onClick={() => go(page - 1)}><ChevronLeft size={16}/></button><form onSubmit={e => { e.preventDefault(); go(Number(draft)); }}><label className="sr-only" htmlFor="pdf-page">Numer strony PDF</label><input id="pdf-page" inputMode="numeric" value={draft} disabled={!pdf} onChange={e => setDraft(e.target.value)} onBlur={() => go(Number(draft))}/><span>/ {pdf?.numPages || "—"}</span></form><button className="icon-button" aria-label="Następna strona PDF" disabled={!pdf || page >= pdf.numPages} onClick={() => go(page + 1)}><ChevronRight size={16}/></button></div>
      <div className="pdf-zoom"><button className="icon-button" aria-label="Pomniejsz PDF" disabled={!pdf || zoom <= .75} onClick={() => setZoom(z => Math.max(.75, z - .25))}><Minus size={14}/></button><span>{Math.round(zoom * 100)}%</span><button className="icon-button" aria-label="Powiększ PDF" disabled={!pdf || zoom >= 2} onClick={() => setZoom(z => Math.min(2, z + .25))}><Plus size={14}/></button><button className="icon-button" aria-label="Dopasuj PDF do szerokości" disabled={!pdf} onClick={() => setZoom(1)}><Maximize2 size={14}/></button></div>
    </div>
    <div className="pdf-stage" ref={containerRef} aria-busy={rendering}>
      {error ? <div className="viewer-state" role="alert"><AlertCircle size={25}/><strong>Nie można wyświetlić dokumentu</strong><p>{error}</p><button className="secondary" onClick={() => setAttempt(v => v + 1)}><RotateCcw size={15}/>Spróbuj ponownie</button></div> : <>
        {rendering && <div className="pdf-loading" role="status"><LoaderCircle className="spin" size={19}/>{pdf ? "Renderuję stronę…" : "Otwieram dokument…"}</div>}
        <canvas ref={canvasRef} data-testid="pdf-canvas" data-rendered="false" aria-label={`${label}, strona ${page}`} role="img" style={{ visibility: rendering ? "hidden" : "visible" }}/>
      </>}
    </div>
    {pdf && !error && <div className="pdf-footnote"><span>Strona {page} w oryginalnym pliku</span><details><summary>Tekst strony</summary><p>{pageText || "Brak warstwy tekstowej na tej stronie."}</p></details></div>}
  </div>;
}
