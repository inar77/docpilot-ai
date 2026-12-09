"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, Check, FileSearch, Files, FolderOpen, Hash, LoaderCircle, MessageSquareText, Plus, Quote, Search, ShieldCheck, Sparkles, X, AlertTriangle, Copy } from "lucide-react";
import type { Answer, ContentHit, DocumentRecord, Source } from "@/lib/types";
import type { Snippet } from "@/lib/keyword-search";
import { SourceInspector, type SourcePreview } from "./source-inspector";
import { FileIcon, DocumentStatusBadge, plural } from "./ui";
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

const suggestions = [
  { icon: Hash, label: "Sprawdź kod błędu", question: "Co oznacza błąd F0012?", detail: "Dokładnie ten kod, także wpisany jako F12" },
  { icon: FileSearch, label: "Znajdź parametr", question: "Gdzie znajdę parametry rampy ACC/DEC?", detail: "Opis, rozdział i właściwa strona" },
  { icon: BookOpen, label: "Sprawdź procedurę", question: "Co powinien zawierać wpis przeglądu?", detail: "Odpowiedź z konkretnym fragmentem" },
  { icon: Files, label: "Odszukaj schemat", question: "Gdzie jest spis schematów instalacji?", detail: "Właściwy plik bez szukania w folderach" }
];

function AnswerMessage({ item, onSource }: { item: Conversation; onSource: Props["onSource"] }) {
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
    <div className="user-message"><span className="user-label">Ty</span><p>{item.question}</p></div>
    <div className={`assistant-message ${answer.status}`}>
      <div className="message-author"><span className="assistant-avatar"><Sparkles size={15}/></span><strong>DocPilot</strong><span className="message-mode">{answer.mode === "demo" ? "Wyszukiwanie w treści · bez AI" : "Odpowiedź z dokumentów"}</span></div>
      <h3>{title}</h3>
      {answer.status === "not_found" && <div className="no-answer-body"><Search size={20}/><p>{answer.notice}</p></div>}
      {answer.status === "conflict" && <div className="conflict-banner"><AlertTriangle size={16}/>Źródła podają różne informacje. Sprawdź obie wersje przed użyciem.</div>}
      {keyword ? <>
        <p className="keyword-summary">{fragments(answer.sources.length)} z: {found.map(term => <span key={term} className="term-chip">{term}</span>)}{answer.missing?.length ? <><span className="summary-gap">brak w dokumentach:</span>{answer.missing.map(term => <span key={term} className="term-chip missing">{term}</span>)}</> : null}</p>
        <ol className="keyword-results">{answer.sources.map((source, i) => {
          const match = keyword.find(m => m.source_id === source.id);
          return <li key={source.id}><button className="keyword-result" onClick={() => onSource(source, answer.claims[i]?.citations[0]?.quote, match?.snippet)} aria-label={`Otwórz źródło ${i + 1}: ${source.name}, ${source.page ? `strona ${source.page}` : source.locator}`}>
            <span className="keyword-result-head"><span className="result-index">{i + 1}</span><span className="citation-name">{source.name}</span><strong>{source.page ? `s. ${source.page}` : source.locator}</strong><span className={`result-version${source.is_current ? "" : " archived"}`}>v{source.revision}{source.is_current ? "" : " · archiwalna"}</span><ArrowUpRight size={13}/></span>
            {match?.heading && !match.snippet.text.startsWith(match.heading) && <span className="keyword-result-heading">{match.heading}</span>}
            {match && <Highlighted snippet={match.snippet} lines className="keyword-snippet"/>}
          </button></li>;
        })}</ol>
      </> : <>
      {answer.claims.map((claim,i) => <div className="answer-claim" key={i}><p>{claim.text}</p><div className="citations">{claim.citations.map((ref,j) => { const source = answer.sources.find(s => s.id === ref.source_id); return source && <button key={j} className="citation" onClick={() => onSource(source,ref.quote)} aria-label={`Otwórz źródło ${source.name}, ${source.page ? `strona ${source.page}` : source.locator}`}><span>{answer.sources.findIndex(s => s.id === source.id) + 1}</span><span className="citation-name">{source.name}</span><strong>{source.page ? `s. ${source.page}` : source.locator}</strong><ArrowUpRight size={13}/></button>; })}</div></div>)}
      {answer.sources.length > 0 && <div className="answer-evidence"><div className="evidence-label"><Quote size={13}/>FRAGMENT ŹRÓDŁOWY</div><blockquote>„{answer.claims[0]?.citations[0]?.quote}”</blockquote><button className="text-button" onClick={() => onSource(answer.sources[0],answer.claims[0]?.citations[0]?.quote)}>Sprawdź źródło i wersję<ArrowRight size={14}/></button></div>}
      </>}
      {answer.status !== "not_found" && <details className="answer-disclaimer"><summary><ShieldCheck size={13}/>Sprawdź oryginał przed działaniem</summary><p>{answer.notice}</p></details>}
      {answer.claims.length > 0 && <div className="message-actions"><span>{keyword ? `${fragments(answer.sources.length)} · dosłownie z plików` : `${answer.sources.length} ${plural(answer.sources.length, "źródło", "źródła", "źródeł")} · z cytatami`}</span><button className="text-button" onClick={copy}>{copied ? <Check size={14}/> : <Copy size={14}/>} {copied ? "Skopiowano" : "Kopiuj ze źródłami"}</button>{copyError && <span role="status">Schowek niedostępny.</span>}</div>}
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
  useEffect(() => { const element = transcript.current; if (element) element.scrollTo({top:element.scrollHeight,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"}); }, [props.history.length,props.asking]);
  return <>
    <div className="workbench-intro"><div><div className="eyebrow">ASYSTENT WIEDZY FIRMOWEJ</div><h1>Od pytania do właściwego źródła.</h1><p>Przeszukuj dokumentację techniczną. Sprawdzaj odpowiedzi w oryginale.</p></div><div className="workspace-summary"><span className="live-dot"/>{ready.length} dokumenty do przeszukania</div></div>
    <div className="mobile-workbench-tabs" aria-label="Widok przestrzeni roboczej"><button aria-pressed={mobilePane === "library"} onClick={() => setMobilePane("library")}><FolderOpen size={16}/>Biblioteka<span>{props.documents.length}</span></button><button aria-pressed={mobilePane === "chat"} onClick={() => setMobilePane("chat")}><MessageSquareText size={16}/>Rozmowa</button>{props.preview && <button onClick={() => props.onDocument(props.preview!.document)}><FileSearch size={16}/>Źródło</button>}</div>
    <div className={`workbench mobile-${mobilePane}`}>
      <aside className="document-rail" aria-label="Biblioteka w przestrzeni roboczej">
        <div className="pane-heading"><div><FolderOpen size={17}/><h2>Biblioteka</h2><span className="count-badge">{props.documents.length}</span></div>{props.canAdmin && <button className="icon-button" aria-label="Dodaj dokument do biblioteki" onClick={props.onAdd}><Plus size={17}/></button>}</div>
        <label className="rail-search"><Search size={15}/><input placeholder="Szukaj w nazwach i treści…" aria-label="Szukaj w bibliotece bocznej" value={filter} onChange={e => setFilter(e.target.value)}/>{filter && <button className="icon-button" aria-label="Wyczyść wyszukiwanie" onClick={() => setFilter("")}><X size={13}/></button>}</label>
        {content.active && <div className="rail-search-status" role="status">{contentStatus}</div>}
        <div className="rail-section-label">DOKUMENTY ORGANIZACJI</div>
        <div className="rail-documents">{documents.map(doc => { const match = content.byDocument.get(doc.id); const hit = match?.hits[0]; return <div key={doc.id} className="rail-item"><button className={`rail-document ${props.preview?.document.id === doc.id ? "selected" : ""}`} aria-pressed={props.preview?.document.id === doc.id} onClick={() => props.onDocument(doc)} title={doc.name}><FileIcon kind={doc.kind} compact/><span className="rail-document-info"><strong>{doc.name.replace(/_/g," ")}</strong><span>v{doc.revision}<i/> {doc.page_count ? `${doc.page_count} stron` : "DOCX · akapity"}</span>{doc.status !== "ready" ? <DocumentStatusBadge status={doc.status}/> : <span className={`rail-version ${doc.is_current ? "current" : "archived"}`}><span/>{doc.is_current ? "Aktualna" : "Archiwalna"}</span>}</span></button>{match && hit && <button className="rail-hit" onClick={() => props.onHit(doc, hit)}><span className="hit-text"><span className="hit-location">{hitLocation(hit)}</span><Highlighted snippet={hit.snippet}/></span>{match.count > 1 && <span className="hit-more">+{match.count - 1} w tym pliku</span>}</button>}</div>; })}{!documents.length && <div className="rail-empty"><FileSearch size={24}/><p>{filter ? "Brak w nazwach i w treści dokumentów." : "Twoja biblioteka jest pusta."}</p><button className="text-button" onClick={filter ? () => setFilter("") : props.onAdd}>{filter ? "Wyczyść filtr" : "Dodaj dokument"}</button></div>}</div>
        <div className="rail-footer"><button className="text-button" onClick={props.onLibrary}>Zarządzaj dokumentami<ArrowUpRight size={14}/></button><p>Pytania obejmują wszystkie dostępne, aktualne dokumenty. Archiwum włączysz przy pytaniu.</p></div>
      </aside>
      <section className="conversation-pane" aria-label="Rozmowa z asystentem">
        <div className="pane-heading"><div><MessageSquareText size={17}/><h2>Rozmowa</h2></div><button className="text-button" onClick={() => { props.onNew(); textarea.current?.focus(); }} disabled={props.asking}><Plus size={14}/>Nowa rozmowa</button></div>
        <div className="transcript" ref={transcript} tabIndex={0} aria-label="Historia pytań i odpowiedzi">
          {!props.history.length && !props.asking && <div className="conversation-welcome"><div className="welcome-mark"><Sparkles size={27}/></div><span className="eyebrow">WIEDZA Z TWOICH DOKUMENTÓW</span><h2>Mniej szukania.<br/>Więcej pewności.</h2><p>Zapytaj o kod błędu, parametr, procedurę lub część.<br/>Odpowiedź będzie prowadzić do źródła.</p><div className="welcome-prompts">{suggestions.map(({icon:Icon,...item}) => <button key={item.label} onClick={() => props.ask(item.question)} disabled={!ready.length || props.asking}><span className="prompt-icon"><Icon size={18}/></span><span><strong>{item.label}</strong><small>{item.detail}</small></span><ArrowUpRight size={15}/></button>)}</div><div className="welcome-assurance"><ShieldCheck size={14}/>{props.demo ? "Demo: wyszukiwanie w treści przykładowych plików, bez AI" : "Odpowiedzi wyłącznie z dostępnych dokumentów"}</div></div>}
          {[...props.history].reverse().map(item => <AnswerMessage key={item.id} item={item} onSource={props.onSource}/>)}
          {props.asking && <div className="pending-turn"><div className="user-message"><span className="user-label">Ty</span><p>{props.askedQuestion}</p></div><div className="answer-loading" role="status"><LoaderCircle size={18} className="spin"/><div><strong>{props.demo ? "Przeszukuję treść…" : "Szukam i sprawdzam źródła…"}</strong><span>Odpowiedź pojawi się tutaj.</span></div></div><div className="skeleton-lines" aria-hidden="true"><span/><span/><span/></div></div>}
        </div>
        <div className="composer-area"><form className="composer" onSubmit={e => { e.preventDefault(); props.ask(); }}><label htmlFor="question" className="sr-only">Pytanie do dokumentacji</label><textarea ref={textarea} id="question" value={props.question} onChange={e => props.setQuestion(e.target.value)} placeholder={ready.length ? "Zapytaj o swoją dokumentację…" : "Dodaj dokument, aby zadać pytanie…"} maxLength={2000} rows={2} disabled={!ready.length} onKeyDown={e => { if(e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); props.ask(); } }}/><div className="composer-actions"><label className="archive-checkbox"><input type="checkbox" checked={props.includeArchived} onChange={e => props.setIncludeArchived(e.target.checked)} disabled={props.asking}/>Wersje archiwalne</label><button className="primary send-button" type="submit" disabled={props.asking || props.question.trim().length < 3 || !ready.length} aria-label="Szukaj w dokumentach">{props.asking ? <LoaderCircle size={16} className="spin"/> : <ArrowRight size={16}/>}<span>Szukaj w dokumentach</span></button></div></form><div className="composer-note"><span>{props.demo ? "Wyszukiwanie w treści · bez AI · pliki syntetyczne" : "Każde pytanie jest wyszukiwane niezależnie"}</span><span><kbd>Enter</kbd> wyślij · <kbd>Shift ↵</kbd> nowa linia</span></div></div>
      </section>
      <SourceInspector preview={props.preview} demo={props.demo} organizationId={props.organizationId} open={props.previewOpen} onClose={props.onClosePreview}/>
    </div>
    <div className="workbench-footnote"><ShieldCheck size={13}/><span>Pomoc w odnalezieniu dokumentacji. Przed pracą serwisową sprawdź oryginał i procedury zakładowe.</span><span className="session-note">Historia tylko w tej sesji</span></div>
  </>;
}
