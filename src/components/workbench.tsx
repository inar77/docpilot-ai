"use client";
import { useEffect, useRef, useState } from "react";
import { Check, FileSearch, FolderOpen, LoaderCircle, MessageSquareText, Plus, Quote, Search, ShieldCheck, X, AlertTriangle, Copy } from "lucide-react";
import type { Answer, ContentHit, DocumentRecord, Source } from "@/lib/types";
import type { Snippet } from "@/lib/keyword-search";
import { SourceInspector, type SourcePreview } from "./source-inspector";
import { BrandMark, FileIcon, DocumentStatusBadge, Plate, pages, plural } from "./ui";
import { Highlighted } from "./highlighted";
import { hitLocation, nameMatches, useContentSearch } from "./use-content-search";

export type Conversation = { id: string; question: string; answer: Answer };
type Props = {
  documents: DocumentRecord[]; demo: boolean; organizationId: string; canAdmin: boolean;
  question: string; setQuestion: (value: string) => void; asking: boolean;
  askedQuestion: string; history: Conversation[]; ask: (value?: string) => void;
  includeArchived: boolean; setIncludeArchived: (value: boolean) => void;
  preview: SourcePreview | null; previewOpen: boolean; onClosePreview: () => void;
  onDocument: (doc: DocumentRecord) => void; onSource: (source: Source, quote?: string, snippet?: Snippet) => void;
  onHit: (doc: DocumentRecord, hit: ContentHit) => void;
  onAdd: () => void; onLibrary: () => void; onNew: () => void;
};

// Each example shows the exact question it asks, with the kind of question beside it.
const suggestions = [
  { label: "Kod błędu", question: "Co oznacza błąd F0012?" },
  { label: "Parametr", question: "Gdzie znajdę parametry rampy ACC/DEC?" },
  { label: "Procedura", question: "Co powinien zawierać wpis przeglądu?" },
  { label: "Schemat", question: "Gdzie jest spis schematów instalacji?" }
];

/** `openSource`: the source shown in the preview, marked in the answer so the reader keeps their place. */
function AnswerMessage({ item, onSource, openSource }: { item: Conversation; onSource: Props["onSource"]; openSource?: string }) {
  const [copied, setCopied] = useState(false); const [copyError, setCopyError] = useState(false);
  useEffect(() => { if (copied) { const timer = setTimeout(() => setCopied(false), 2000); return () => clearTimeout(timer); } }, [copied]);
  const answer = item.answer;
  // Demo answers are keyword-search results: fragments with the question's words marked, not a written answer.
  const keyword = answer.matches?.length ? answer.matches : null;
  const found = keyword ? [...new Set(keyword.flatMap(match => match.matched))] : [];
  const fragments = (count: number) => `${count} ${plural(count, "fragment", "fragmenty", "fragmentów")}`;
  const title = answer.status === "not_found" ? "Brak wystarczającego potwierdzenia" : answer.status === "conflict" ? "Dokumenty zawierają sprzeczne informacje" : keyword ? "Znaleziono w treści dokumentów" : "Znaleziono w Twojej dokumentacji";
  async function copy() {
    const text = [item.question, ...answer.claims.map(c => c.text + "\n" + c.citations.map(ref => { const s = answer.sources.find(s => s.id === ref.source_id); return `„${ref.quote}” — ${s?.name}, ${s?.page ? `s. ${s.page}` : s?.locator}, v${s?.revision}`; }).join("\n")), answer.notice].join("\n\n");
    try { await navigator.clipboard.writeText(text); setCopied(true); setCopyError(false); } catch { setCopyError(true); }
  }
  return <article className="conversation-turn" id={`turn-${item.id}`}>
    <div className="user-message"><p><span className="sr-only">Pytanie: </span>{item.question}</p></div>
    <div className={`assistant-message ${answer.status}`}>
      <div className="message-author"><BrandMark size={22} className="assistant-avatar"/><strong>DocPilot</strong><span className="message-mode">{answer.mode === "demo" ? "Wyszukiwanie w treści, bez AI" : "Odpowiedź z dokumentów"}</span></div>
      <h3>{title}</h3>
      {answer.status === "not_found" && <div className="no-answer-body"><Search size={20}/><p>{answer.notice}</p></div>}
      {answer.status === "conflict" && <div className="conflict-banner"><AlertTriangle size={16}/>Źródła podają różne informacje. Sprawdź obie wersje przed użyciem.</div>}
      {keyword ? <>
        <p className="keyword-summary">{fragments(answer.sources.length)} z: {found.map(term => <span key={term} className="term-chip">{term}</span>)}{answer.missing?.length ? <><span className="summary-gap">brak w dokumentach:</span>{answer.missing.map(term => <span key={term} className="term-chip missing">{term}</span>)}</> : null}</p>
        <ol className="keyword-results">{answer.sources.map((source, i) => {
          const match = keyword.find(m => m.source_id === source.id);
          return <li key={source.id}><button className={`keyword-result${openSource === source.id ? " open" : ""}`} aria-current={openSource === source.id || undefined} onClick={() => onSource(source, answer.claims[i]?.citations[0]?.quote, match?.snippet)} aria-label={`Otwórz źródło ${i + 1}: ${source.name}, ${source.page ? `strona ${source.page}` : source.locator}`}>
            <span className="keyword-result-head"><span className="result-index">{i + 1}</span><span className="citation-name">{source.name}</span><Plate page={source.page} locator={source.locator} revision={source.revision} current={source.is_current}/></span>
            {match?.heading && !match.snippet.text.startsWith(match.heading) && <span className="keyword-result-heading">{match.heading}</span>}
            {match && <Highlighted snippet={match.snippet} lines className="keyword-snippet"/>}
          </button></li>;
        })}</ol>
      </> : <>
      {answer.claims.map((claim,i) => <div className="answer-claim" key={i}><p>{claim.text}</p><div className="citations">{claim.citations.map((ref,j) => { const source = answer.sources.find(s => s.id === ref.source_id); return source && <button key={j} className={`citation${openSource === source.id ? " open" : ""}`} aria-current={openSource === source.id || undefined} onClick={() => onSource(source,ref.quote)} aria-label={`Otwórz źródło ${source.name}, ${source.page ? `strona ${source.page}` : source.locator}`}><span>{answer.sources.findIndex(s => s.id === source.id) + 1}</span><span className="citation-name">{source.name}</span><strong>{source.page ? `s. ${source.page}` : source.locator}</strong></button>; })}</div></div>)}
      {answer.sources.length > 0 && <div className="answer-evidence"><div className="evidence-label"><Quote size={13}/>Fragment źródłowy</div><blockquote>„{answer.claims[0]?.citations[0]?.quote}”</blockquote><button className="text-button" onClick={() => onSource(answer.sources[0],answer.claims[0]?.citations[0]?.quote)}>Sprawdź źródło i wersję</button></div>}
      </>}
      {answer.status !== "not_found" && <details className="answer-disclaimer"><summary><ShieldCheck size={14}/>Sprawdź oryginał przed działaniem</summary><p>{answer.notice}</p></details>}
      {answer.claims.length > 0 && <div className="message-actions"><span>{keyword ? `${fragments(answer.sources.length)} dosłownie z plików` : `${answer.sources.length} ${plural(answer.sources.length, "źródło", "źródła", "źródeł")} z cytatami`}</span><button className="text-button" onClick={copy}>{copied ? <Check size={14}/> : <Copy size={14}/>} {copied ? "Skopiowano" : "Kopiuj ze źródłami"}</button>{copyError && <span role="status">Schowek niedostępny.</span>}</div>}
    </div>
  </article>;
}

export function Workbench(props: Props) {
  const [filter, setFilter] = useState(""); const [mobilePane,setMobilePane] = useState<"chat"|"library">("chat");
  const transcript = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const content = useContentSearch(filter, props.documents, props.demo, props.organizationId);
  const documents = props.documents.filter(d => nameMatches(d, filter) || content.byDocument.has(d.id));
  const contentStatus = content.loading ? "Szukam w treści…" : content.error || (content.result?.missingCodes.length ? `Brak w treści: ${content.result.missingCodes.join(", ")}` : content.byDocument.size ? `Treść: ${content.byDocument.size} ${plural(content.byDocument.size, "dokument", "dokumenty", "dokumentów")}` : "Brak w treści dokumentów");
  const ready = props.documents.filter(d => d.status === "ready" && (props.includeArchived || d.is_current));
  // A new question or answer is shown from its start, not scrolled to its end; the welcome stays at the top.
  useEffect(() => {
    const element = transcript.current; if (!element) return;
    const turns = element.querySelectorAll<HTMLElement>(".conversation-turn, .pending-turn");
    const latest = turns[turns.length - 1];
    if (!latest) { element.scrollTop = 0; return; }
    element.scrollTo({ top: Math.max(0, latest.offsetTop - 12), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [props.history.length, props.asking]);
  return <>
    <h1 className="sr-only">Asystent wiedzy</h1>
    <div className="mobile-workbench-tabs" aria-label="Widok przestrzeni roboczej"><button aria-pressed={mobilePane === "library"} onClick={() => setMobilePane("library")}><FolderOpen size={16}/>Biblioteka<span>{props.documents.length}</span></button><button aria-pressed={mobilePane === "chat"} onClick={() => setMobilePane("chat")}><MessageSquareText size={16}/>Rozmowa</button>{props.preview && <button onClick={() => props.onDocument(props.preview!.document)}><FileSearch size={16}/>Źródło</button>}</div>
    <div className={`workbench mobile-${mobilePane}${props.preview ? " with-source" : ""}`}>
      <aside className="document-rail" aria-label="Biblioteka w przestrzeni roboczej">
        <div className="pane-heading"><div><h2>Biblioteka</h2><span className="count-badge">{props.documents.length}</span></div>{props.canAdmin && <button className="icon-button" aria-label="Dodaj dokument do biblioteki" title="Dodaj dokument" onClick={props.onAdd}><Plus size={17}/></button>}</div>
        <label className="rail-search"><Search size={15}/><input placeholder="Szukaj w nazwach i treści…" aria-label="Szukaj w bibliotece bocznej" value={filter} onChange={e => setFilter(e.target.value)}/>{filter && <button className="icon-button" aria-label="Wyczyść wyszukiwanie" onClick={() => setFilter("")}><X size={14}/></button>}</label>
        {content.active && <div className="rail-search-status" role="status">{contentStatus}</div>}
        <div className="rail-documents">{documents.map(doc => { const match = content.byDocument.get(doc.id); const hit = match?.hits[0]; return <div key={doc.id} className="rail-item"><button className={`rail-document ${props.preview?.document.id === doc.id ? "selected" : ""}`} aria-pressed={props.preview?.document.id === doc.id} onClick={() => props.onDocument(doc)} title={doc.name}><FileIcon kind={doc.kind} compact/><span className="rail-document-info"><strong>{doc.name.replace(/_/g," ")}</strong><span className="rail-meta"><span>v{doc.revision}</span><span>{doc.page_count ? pages(doc.page_count) : "akapity"}</span>{doc.status !== "ready" ? <DocumentStatusBadge status={doc.status}/> : !doc.is_current && <span className="rail-version archived"><span/>Archiwalna</span>}</span></span></button>{match && hit && <button className="rail-hit" onClick={() => props.onHit(doc, hit)}><span className="hit-text"><span className="hit-location">{hitLocation(hit)}</span><Highlighted snippet={hit.snippet}/></span>{match.count > 1 && <span className="hit-more">+{match.count - 1} w tym pliku</span>}</button>}</div>; })}{!documents.length && <div className="rail-empty"><FileSearch size={22}/><p>{filter ? "Brak w nazwach i w treści dokumentów." : "Twoja biblioteka jest pusta."}</p><button className="text-button" onClick={filter ? () => setFilter("") : props.onAdd}>{filter ? "Wyczyść filtr" : "Dodaj dokument"}</button></div>}</div>
        <div className="rail-footer"><button className="text-button" onClick={props.onLibrary}>Zarządzaj dokumentami</button></div>
      </aside>
      <section className="conversation-pane" aria-label="Rozmowa z asystentem">
        <div className="pane-heading"><div><h2>Rozmowa</h2></div>{(props.history.length > 0 || props.asking) && <button className="text-button" onClick={() => { props.onNew(); textarea.current?.focus(); }} disabled={props.asking}><Plus size={15}/>Nowa rozmowa</button>}</div>
        <div className="transcript" ref={transcript} tabIndex={0} aria-label="Historia pytań i odpowiedzi">
          {!props.history.length && !props.asking && <div className="conversation-welcome"><h2>Zapytaj o dokumentację</h2><p>Wpisz kod błędu, parametr, procedurę lub numer części. Każdy wynik prowadzi do strony w oryginalnym pliku.</p><div className="welcome-prompts">{suggestions.map(item => <button key={item.label} onClick={() => props.ask(item.question)} disabled={!ready.length || props.asking}><span className="prompt-kind">{item.label}</span><span className="prompt-question">{item.question}</span></button>)}</div><div className="welcome-assurance"><ShieldCheck size={14}/>{props.demo ? "Demo: wyszukiwanie w treści przykładowych plików, bez AI" : "Odpowiedzi wyłącznie z dostępnych dokumentów"}</div></div>}
          {[...props.history].reverse().map(item => <AnswerMessage key={item.id} item={item} onSource={props.onSource} openSource={props.preview?.source?.id}/>)}
          {props.asking && <div className="pending-turn"><div className="user-message"><p><span className="sr-only">Pytanie: </span>{props.askedQuestion}</p></div><div className="answer-loading" role="status"><LoaderCircle size={18} className="spin"/><div><strong>{props.demo ? "Przeszukuję treść…" : "Szukam i sprawdzam źródła…"}</strong><span>Odpowiedź pojawi się tutaj.</span></div></div><div className="skeleton-lines" aria-hidden="true"><span/><span/><span/></div></div>}
        </div>
        <div className="composer-area"><form className="composer" onSubmit={e => { e.preventDefault(); props.ask(); }}><label htmlFor="question" className="sr-only">Pytanie do dokumentacji</label><textarea ref={textarea} id="question" value={props.question} onChange={e => props.setQuestion(e.target.value)} placeholder={ready.length ? "Zapytaj o swoją dokumentację…" : "Dodaj dokument, aby zadać pytanie…"} maxLength={2000} rows={2} disabled={!ready.length} onKeyDown={e => { if(e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); props.ask(); } }}/><div className="composer-actions"><label className="archive-checkbox"><input type="checkbox" checked={props.includeArchived} onChange={e => props.setIncludeArchived(e.target.checked)} disabled={props.asking}/>Wersje archiwalne</label><button className="primary send-button" type="submit" disabled={props.asking || props.question.trim().length < 3 || !ready.length} aria-label="Szukaj w dokumentach">{props.asking ? <LoaderCircle size={15} className="spin"/> : <Search size={15}/>}<span>Szukaj</span></button></div></form><div className="composer-note"><span>{props.demo && "Demo: "}{ready.length} {plural(ready.length, "dokument", "dokumenty", "dokumentów")} do przeszukania{props.demo && ", bez AI"}</span><span className="composer-keys"><span><kbd>Enter</kbd> wyślij</span><span><kbd>Shift</kbd> + <kbd>Enter</kbd> nowa linia</span></span></div></div>
      </section>
      <SourceInspector preview={props.preview} demo={props.demo} organizationId={props.organizationId} open={props.previewOpen} onClose={props.onClosePreview}/>
    </div>
    <div className="workbench-footnote"><ShieldCheck size={14}/><span>Pomoc w odnalezieniu dokumentacji. Przed pracą serwisową sprawdź oryginał i procedury zakładowe.</span><span className="session-note">Historia tylko w tej sesji</span></div>
  </>;
}
