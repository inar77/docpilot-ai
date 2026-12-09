"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, Clock3, FileText, Files, FolderOpen, History, LayoutGrid, LoaderCircle, LockKeyhole, LogOut, MessageSquareText, Plus, Search, Settings2, ShieldCheck, Sparkles, Trash2, UploadCloud, X, Archive, AlertTriangle, RotateCcw } from "lucide-react";
import { demoWorkspace, demoAnswer } from "@/lib/demo";
import type { Answer, AuditEvent, ContentHit, DocumentRecord, Source, Workspace } from "@/lib/types";
import type { Snippet } from "@/lib/keyword-search";
import { Workbench, type Conversation } from "./workbench";
import { SourceInspector, type SourcePreview } from "./source-inspector";
import { DocumentStatusBadge, plural } from "./ui";
import { Highlighted } from "./highlighted";
import { hitLocation, nameMatches, useContentSearch } from "./use-content-search";

type Tab = "assistant" | "documents" | "audit" | "settings";
type Dialog = "upload" | "organization" | "help" | "delete" | null;
const statusLabels = { uploading: "Przesyłanie", queued: "W kolejce", indexing: "Indeksowanie", ready: "Gotowy", error: "Błąd", deleting: "Usuwanie" };
const tabNames: Record<Tab, string> = { assistant: "Asystent wiedzy", documents: "Dokumenty", audit: "Dziennik aktywności", settings: "Organizacja" };
const size = (bytes: number) => bytes >= 1000000 ? `${(bytes / 1000000).toFixed(1)} MB` : `${Math.ceil(bytes / 1000)} KB`;
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, cache: "no-store" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Nie udało się wykonać operacji.");
  return result;
}
const json = (body: unknown, method = "POST") => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function WorkspaceUI({ demo }: { demo: boolean }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(demo ? structuredClone(demoWorkspace) : null);
  const [tab, setTab] = useState<Tab>("assistant"); const [error, setError] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null); const dialogRef = useRef<HTMLDialogElement>(null);
  const [question, setQuestion] = useState(""); const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null); const [askedQuestion, setAskedQuestion] = useState("");
  const [history, setHistory] = useState<Conversation[]>([]); const [includeArchived, setIncludeArchived] = useState(false);
  const [filter, setFilter] = useState(""); const [documentFilter, setDocumentFilter] = useState("all");
  const [selectedDoc, setSelectedDoc] = useState<DocumentRecord | null>(null);
  const [busy, setBusy] = useState(false); const [events, setEvents] = useState<AuditEvent[]>([]);
  const [file, setFile] = useState<File | null>(null); const [family, setFamily] = useState("");
  const [dialogError, setDialogError] = useState(""); const [toast, setToast] = useState("");
  const [preview, setPreview] = useState<SourcePreview | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const orgId = workspace?.organization?.id; const isAdmin = workspace?.role === "admin";
  const query = `?organizationId=${encodeURIComponent(orgId || "")}`;
  const docs = workspace?.documents || [];
  const current = docs.filter(d => d.is_current && d.status === "ready" && (demo || (new Date(d.expires_at).getTime() > Date.now() && (!d.effective_date || d.effective_date <= new Date().toISOString().slice(0, 10)))));
  const indexed = docs.filter(d => d.status === "ready");
  const pending = docs.filter(d => ["uploading", "queued", "indexing", "deleting"].includes(d.status));
  const selectedOrg = useRef<string | undefined>(undefined);
  const refreshing = useRef(false);

  const refresh = useCallback(async (id?: string) => {
    if (demo) return;
    const target = id ?? selectedOrg.current;
    const result = await api<Workspace>(`/api/workspace${target ? `?organizationId=${target}` : ""}`);
    if (selectedOrg.current && target !== selectedOrg.current) return;
    selectedOrg.current = result.organization?.id;
    setWorkspace(result);
  }, [demo]);
  useEffect(() => { refresh().catch(e => setError(e.message)); }, [refresh]);
  useEffect(() => {
    if (demo || !orgId) return;
    const timer = setInterval(async () => {
      if (refreshing.current) return;
      refreshing.current = true;
      try { await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "Błąd odświeżania."); }
      finally { refreshing.current = false; }
    }, 6000);
    return () => clearInterval(timer);
  }, [demo, orgId, refresh]);
  useEffect(() => {
    if (dialog && dialogRef.current && !dialogRef.current.open) dialogRef.current.showModal();
    if (!dialog && dialogRef.current?.open) dialogRef.current.close();
  }, [dialog]);
  useEffect(() => { if (toast) { const timer = setTimeout(() => setToast(""), 5000); return () => clearTimeout(timer); } }, [toast]);
  useEffect(() => {
    if (tab !== "audit" || !isAdmin || !orgId) return;
    if (demo) { setEvents([{ id: "example", action: "document.indexed", resource_id: "demo-1", created_at: "2026-10-23T10:00:00Z" }]); return; }
    api<AuditEvent[]>(`/api/audit?organizationId=${orgId}`).then(setEvents).catch(e => setError(e.message));
  }, [tab, orgId, demo, isAdmin]);

  function openDialog(value: Dialog) { setDialogError(""); setDialog(value); }
  /** Other tabs show the source preview as a dialog: leaving a tab must not pop one up. */
  function showTab(next: Tab) { setTab(next); setPreviewOpen(false); }
  async function ask(value = question) {
    if (asking || value.trim().length < 3) return;
    setAsking(true); setError(""); setAnswer(null); setAskedQuestion(value.trim()); setQuestion(value.trim());
    try {
      const result = demo ? demoAnswer(value, docs, includeArchived) : await api<Answer>(`/api/ask${query}`, json({ question: value.trim(), includeArchived }));
      setAnswer(result); setHistory(h => [{ id: crypto.randomUUID(), question: value, answer: result }, ...h].slice(0, 12));
      setQuestion("");
      const source = result.sources[0];
      const document = source && docs.find(d => d.id === source.document_id);
      setPreview(document ? { document, source, quote: result.claims[0]?.citations[0]?.quote, snippet: result.matches?.find(m => m.source_id === source.id)?.snippet } : null);
      setPreviewOpen(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Nie udało się wyszukać odpowiedzi."); }
    finally { setAsking(false); }
  }
  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!file || demo) return;
    setBusy(true); setDialogError("");
    const form = new FormData(e.currentTarget); form.set("file", file);
    try { await api(`/api/documents${query}`, { method: "POST", body: form }); await refresh(); setDialog(null); setFile(null); setFamily(""); showTab("documents"); setToast("Dokument dodany do kolejki indeksowania."); }
    catch (e) { setDialogError(e instanceof Error ? e.message : "Błąd przesyłania."); } finally { setBusy(false); }
  }
  async function createOrganization(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setDialogError("");
    try {
      const form = new FormData(e.currentTarget); const result = await api<{ id: string }>("/api/organizations", json({ name: form.get("name") }));
      selectedOrg.current = result.id; await refresh(result.id); setDialog(null); setToast("Organizacja utworzona. Dodaj pierwszy dokument.");
    } catch (e) { setDialogError(e instanceof Error ? e.message : "Błąd tworzenia."); } finally { setBusy(false); }
  }
  async function removeDocument() {
    if (!selectedDoc) return; setBusy(true); setDialogError("");
    try {
      if (demo) setWorkspace(w => w ? { ...w, documents: w.documents.filter(d => d.id !== selectedDoc.id) } : w);
      else { await api(`/api/documents/${selectedDoc.id}${query}`, { method: "DELETE" }); await refresh(); }
      setAnswer(null); setHistory([]); setPreview(null); setPreviewOpen(false); setDialog(null); setToast(demo ? "Usunięto przykład z tej sesji demo." : "Dokument wyłączony z wyszukiwania. Usuwanie pliku i indeksu zostało zlecone.");
    } catch (e) { setDialogError(e instanceof Error ? e.message : "Błąd usuwania."); } finally { setBusy(false); }
  }
  async function archiveDocument(doc: DocumentRecord) {
    if (busy) return; setBusy(true); setError("");
    try {
      if (demo) setWorkspace(w => w ? { ...w, documents: w.documents.map(d => d.id === doc.id ? { ...d, is_current: !d.is_current } : d) } : w);
      else { await api(`/api/documents/${doc.id}${query}`, json({ is_current: !doc.is_current }, "PATCH")); await refresh(); }
      setAnswer(null); setHistory([]); setPreview(null); setPreviewOpen(false); setToast(doc.is_current ? "Wersja oznaczona jako archiwalna." : "Wersja oznaczona jako aktualna.");
    } catch (e) { setError(e instanceof Error ? e.message : "Błąd zmiany wersji."); } finally { setBusy(false); }
  }
  function viewSource(source: Source, quote?: string, snippet?: Snippet) { const document = docs.find(d => d.id === source.document_id); if (document) { setPreview({ document, source, quote, snippet }); setPreviewOpen(true); } }
  function viewDocument(document: DocumentRecord) { setPreview({ document }); setPreviewOpen(true); }
  /** A fragment found by the library's content search: open the file at that page, with the fragment above it. */
  function viewHit(document: DocumentRecord, hit: ContentHit) {
    const source: Source = { id: hit.chunk_id, document_id: document.id, name: document.name, page: hit.page, locator: hit.locator, content: hit.snippet.text, revision: document.revision, effective_date: document.effective_date, is_current: document.is_current, similarity: 0 };
    setPreview({ document, source, quote: hit.quote, snippet: hit.snippet }); setPreviewOpen(true);
  }
  function closePreview() { setPreviewOpen(false); setPreview(null); }
  async function switchOrganization(id: string) {
    selectedOrg.current = id; setAnswer(null); setHistory([]); setPreview(null); setPreviewOpen(false); setEvents([]); setError(""); setWorkspace(null);
    try { await refresh(id); } catch (e) { setError(e instanceof Error ? e.message : "Błąd zmiany organizacji."); }
  }
  const content = useContentSearch(filter, docs, demo, orgId);
  const filteredDocs = docs.filter(d => (nameMatches(d, filter) || content.byDocument.has(d.id)) && (documentFilter === "all" || (documentFilter === "current" ? d.is_current : !d.is_current)));

  return <div className={`workspace-shell ${tab === "assistant" ? "assistant-workspace" : ""}`}>
    <a href="#main-content" className="skip-link">Przejdź do treści</a>
    <aside className="sidebar">
      <Link href="/demo" className="brand"><span className="brand-mark"><Files size={23}/></span>DocPilot<span className="ai-label">AI</span></Link>
      <button className="org-card" onClick={() => showTab("settings")} aria-label="Otwórz ustawienia organizacji"><div className="org-avatar"><LayoutGrid size={18}/></div><div><strong>{workspace?.organization?.name || "Twoja organizacja"}</strong><span>{demo ? "Przestrzeń demonstracyjna" : "Prywatna baza wiedzy"}</span></div><ChevronDown size={15}/></button>
      <span className="nav-heading">PRZESTRZEŃ ROBOCZA</span>
      <nav aria-label="Nawigacja główna">
        <button aria-current={tab === "assistant" ? "page" : undefined} className={tab === "assistant" ? "nav-item active" : "nav-item"} onClick={() => showTab("assistant")}><MessageSquareText size={19}/>Asystent wiedzy<Sparkles className="nav-spark" size={15}/></button>
        <button aria-current={tab === "documents" ? "page" : undefined} className={tab === "documents" ? "nav-item active" : "nav-item"} onClick={() => showTab("documents")}><FolderOpen size={19}/>Dokumenty<span className="nav-count">{docs.length}</span></button>
        {isAdmin && <button aria-current={tab === "audit" ? "page" : undefined} className={tab === "audit" ? "nav-item active" : "nav-item"} onClick={() => showTab("audit")}><History size={19}/>Aktywność</button>}
        <button aria-current={tab === "settings" ? "page" : undefined} className={tab === "settings" ? "nav-item active" : "nav-item"} onClick={() => showTab("settings")}><Settings2 size={19}/>Organizacja</button>
      </nav>
      {history.length > 0 && <div className="recent-questions"><span className="nav-heading">W TEJ SESJI</span>{history.slice(0, 3).map((item, i) => <button key={i} onClick={() => { showTab("assistant"); setTimeout(() => document.getElementById(`turn-${item.id}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 50); }}><MessageSquareText size={14}/><span>{item.question}</span></button>)}</div>}
      <div className="sidebar-bottom"><div className="trust-card"><span className="trust-icon"><ShieldCheck size={18}/></span><strong>Wiedza pod kontrolą</strong><p>{demo ? "Przykłady są fikcyjne. Poznaj sposób pracy z dokumentacją." : "Dostęp do plików ograniczony do członków organizacji."}</p><button onClick={() => openDialog("help")}>Jak działa DocPilot <ArrowUpRight size={14}/></button></div><button className="nav-item" onClick={() => openDialog("help")}><CircleHelp size={18}/>Pomoc i pierwsze kroki</button><div className="profile"><span className="profile-avatar">{demo ? "D" : workspace?.email?.[0]?.toUpperCase() || "U"}</span><div><strong>{demo ? "Konto demonstracyjne" : workspace?.email || "Twoje konto"}</strong><small>{isAdmin ? "Administrator" : "Użytkownik"}</small></div>{!demo && <button aria-label="Wyloguj" onClick={async () => { try { await api("/api/auth", json({ action: "logout" })); window.location.assign("/login"); } catch { setError("Nie udało się wylogować."); } }}><LogOut size={17}/></button>}</div></div>
    </aside>

    <div className="main-column"><header className="topbar"><div className="breadcrumb"><span>Przestrzeń robocza</span><ChevronRight size={14}/><strong>{tabNames[tab]}</strong></div><div className="topbar-right"><button className="icon-button topbar-help" aria-label="Pomoc i pierwsze kroki" onClick={() => openDialog("help")}><CircleHelp size={18}/></button><span className="private-label"><LockKeyhole size={13}/>{demo ? "Tryb demo" : "Prywatna przestrzeń"}</span>{demo ? <Link href="/login" className="login-link">Zaloguj się <ArrowUpRight size={14}/></Link> : <span className="avatar-small">{workspace?.email?.[0]?.toUpperCase()}</span>}</div></header>
    {demo && <div className="demo-banner"><span><span className="live-dot"/>Tryb demonstracyjny <span className="banner-secondary">· Fikcyjne dokumenty. Odpowiedzi to wyszukiwanie w ich treści, bez AI.</span></span><Link href="/login">Przejdź do konta firmowego <ArrowRight size={14}/></Link></div>}
    <main className="main-content" id="main-content">
      {error && <div className="error-banner" role="alert"><AlertTriangle size={17}/><span>{error}</span><button aria-label="Zamknij komunikat" onClick={() => setError("")}><X size={16}/></button></div>}
      {!workspace && !error && <div className="loading-state"><LoaderCircle className="spin"/>Wczytuję przestrzeń roboczą…</div>}
      {workspace && !workspace.organization && <section className="onboarding"><div className="large-icon"><FolderOpen/></div><h1>Zacznij od swojej organizacji</h1><p>Utwórz prywatną przestrzeń na dokumentację Twojego zespołu.</p><button className="primary" onClick={() => openDialog("organization")}><Plus size={18}/>Utwórz organizację</button></section>}
      {workspace?.organization && tab === "assistant" && <Workbench
        documents={docs} demo={demo} organizationId={orgId!} canAdmin={isAdmin}
        question={question} setQuestion={setQuestion} asking={asking} askedQuestion={askedQuestion}
        history={history} ask={ask} includeArchived={includeArchived} setIncludeArchived={setIncludeArchived}
        preview={preview} previewOpen={previewOpen} onClosePreview={closePreview}
        onDocument={viewDocument} onSource={viewSource} onHit={viewHit} onAdd={() => openDialog("upload")}
        onLibrary={() => showTab("documents")}
        onNew={() => { setAnswer(null); setHistory([]); setQuestion(""); closePreview(); }}
      />}

      {workspace?.organization && tab === "documents" && <>
        <div className="page-title-row"><div><span className="eyebrow">BAZA WIEDZY</span><h1>Dokumenty</h1><p>Kontroluj źródła, wersje i postęp indeksowania.</p></div>{isAdmin && <button className="primary" onClick={() => openDialog("upload")}><Plus size={18}/>Dodaj dokument</button>}</div>
        <div className="stats-grid"><div><span>Wszystkie dokumenty</span><strong>{docs.length}<Files size={21}/></strong></div><div><span>Gotowe do wyszukiwania</span><strong>{indexed.length}<Check size={21}/></strong></div><div><span>W trakcie przetwarzania</span><strong>{pending.length}<Clock3 size={21}/></strong></div><div><span>Zajęte miejsce / 250 MB</span><strong>{size(docs.reduce((sum,d) => sum+d.bytes,0))}<FolderOpen size={21}/></strong></div></div>
        <section className="library"><div className="library-toolbar"><div className="filter-tabs">{[["all","Wszystkie"],["current","Aktualne"],["archived","Archiwalne"]].map(([value,label]) => <button key={value} className={documentFilter === value ? "selected" : ""} onClick={() => setDocumentFilter(value)}>{label}</button>)}</div><label className="search-field"><Search size={16}/><input aria-label="Filtruj dokumenty" placeholder="Szukaj w nazwach i treści…" value={filter} onChange={e => setFilter(e.target.value)}/></label></div>{content.active && <div className="library-search-status" role="status">{content.loading ? "Szukam w treści dokumentów…" : content.error || (content.byDocument.size ? `Słowa lub kody występują w treści: ${content.byDocument.size} ${plural(content.byDocument.size, "dokument", "dokumenty", "dokumentów")}.` : "W treści dokumentów nie ma tych słów ani kodów.")}{content.result?.missingCodes.length ? ` Brak: ${content.result.missingCodes.join(", ")}.` : ""}</div>}<div className="table-scroll"><table><thead><tr><th>Dokument</th><th>Wersja</th><th>Status</th><th>Rozmiar</th><th><span className="sr-only">Czynności</span></th></tr></thead><tbody>{filteredDocs.map(doc => <tr key={doc.id}><td><button className="table-doc" onClick={() => viewDocument(doc)}><span className={`file-icon compact ${doc.kind}`}><FileText size={20}/></span><span><strong>{doc.name}</strong><small>{doc.family} · {doc.page_count ? `${doc.page_count} stron` : "Bez paginacji"}</small>{doc.error_message && <small className="field-error">{doc.error_message}</small>}</span></button>{(() => { const match = content.byDocument.get(doc.id); return match && <div className="content-hits">{match.hits.map(hit => <button key={hit.chunk_id} className="content-hit" onClick={() => viewHit(doc, hit)}><span className="hit-text"><span className="hit-location">{hitLocation(hit)}</span><Highlighted snippet={hit.snippet}/></span></button>)}{match.count > match.hits.length && <small className="hit-more">+{match.count - match.hits.length} {plural(match.count - match.hits.length, "fragment", "fragmenty", "fragmentów")} w tym pliku</small>}</div>; })()}</td><td><span className="revision">v{doc.revision}</span><small className={doc.is_current ? "current-text" : "muted"}>{doc.is_current ? "Aktualna" : "Archiwalna"}</small></td><td><DocumentStatusBadge status={doc.status}/></td><td className="muted">{size(doc.bytes)}</td><td><div className="row-actions">{isAdmin && <><button title={doc.is_current ? "Oznacz jako archiwalną" : "Oznacz jako aktualną"} aria-label={`${doc.is_current ? "Archiwizuj" : "Aktywuj"} ${doc.name}`} disabled={busy || doc.status !== "ready"} onClick={() => archiveDocument(doc)}>{doc.is_current ? <Archive size={16}/> : <RotateCcw size={16}/>}</button><button className="delete-button" aria-label={`Usuń ${doc.name}`} disabled={busy} onClick={() => { setSelectedDoc(doc); openDialog("delete"); }}><Trash2 size={16}/></button></>}</div></td></tr>)}</tbody></table></div>{!filteredDocs.length && <div className="empty-state"><Search/><h3>{filter ? "Nie znaleziono dokumentów" : "Tu pojawią się Twoje dokumenty"}</h3><p>{filter ? "Brak w nazwach i w treści. Zmień słowa, kod lub filtr wersji." : "Dodaj PDF lub DOCX. Każdy plik otrzyma status indeksowania."}</p></div>}<div className="library-footer"><span>{filteredDocs.length} z {docs.length} dokumentów</span><span><LockKeyhole size={12}/> Dostęp tylko w ramach organizacji</span></div></section><div className="subtle-note"><BookOpen size={17}/><p>Pole wyszukiwania sprawdza nazwy i treść wszystkich gotowych wersji. Asystent domyślnie przeszukuje aktualne wersje; archiwalne włączysz przy pytaniu. PDF wskazuje numer strony w pliku, DOCX akapit.</p></div>
      </>}

      {workspace?.organization && tab === "audit" && <><div className="page-title-row"><div><span className="eyebrow">PRZEJRZYSTOŚĆ</span><h1>Dziennik aktywności</h1><p>Ostatnie 100 zdarzeń. Logi są przechowywane przez 90 dni.</p></div><span className="private-label"><ShieldCheck size={15}/>Tylko administrator</span></div>{demo && <div className="notice">Przykładowe zdarzenie. Zmiany w demo są tymczasowe i nie trafiają do audytu.</div>}<section className="audit-list">{events.map(event => <div key={event.id}><span className="audit-icon"><History size={18}/></span><div><strong>{{ "document.indexed": "Zakończono indeksowanie dokumentu", "document.deleted": "Usunięto dokument i indeks", "document.delete_requested": "Zlecono usunięcie dokumentu", "document.upload_started": "Rozpoczęto przesyłanie dokumentu", "question.answered": "Udzielono odpowiedzi ze źródłami", "question.not_found": "Nie znaleziono potwierdzonej odpowiedzi", "question.conflict": "Wykryto sprzeczność w źródłach", "document.archived": "Oznaczono wersję jako archiwalną", "document.activated": "Oznaczono wersję jako aktualną", "document.downloaded": "Pobrano dokument", "organization.created": "Utworzono organizację", "document.retention_expired": "Upłynął okres przechowywania dokumentu" }[event.action] || event.action}</strong><small>{event.resource_id ? `Identyfikator: ${event.resource_id}` : "Bez zapisywania treści pytania i odpowiedzi"}</small></div><time>{new Date(event.created_at).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" })}</time></div>)}{!events.length && <div className="empty-state">Brak zdarzeń do wyświetlenia.</div>}</section></>}

      {workspace?.organization && tab === "settings" && <><div className="page-title-row"><div><span className="eyebrow">TWOJA PRZESTRZEŃ</span><h1>Organizacja</h1><p>Dokumentacja i dostęp w jednym, odizolowanym środowisku.</p></div></div><section className="settings-card"><h2>{workspace.organization.name}</h2><label>Aktywna organizacja<select value={orgId} disabled={asking} onChange={e => switchOrganization(e.target.value)}>{workspace.organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label><div className="setting-row"><span>Twoja rola</span><strong>{isAdmin ? "Administrator" : "Użytkownik"}</strong></div><div className="setting-row"><span>Retencja nowych dokumentów</span><strong>{workspace.organization.retention_days} dni od przesłania</strong></div><div className="setting-row"><span>Retencja logów audytowych</span><strong>90 dni</strong></div><div className="setting-row"><span>Limit pytań</span><strong>60 / godz. / użytkownik · 1000 / dzień / firma</strong></div><div className="setting-row"><span>Limit dokumentów</span><strong>100 plików · 10 MB / plik · 250 MB łącznie</strong></div><div className="setting-row"><span>Historia rozmów</span><strong>Tylko w pamięci bieżącej sesji</strong></div><p className="muted">Po upływie retencji dokument znika z wyszukiwania i pobierania. Proces indeksujący usuwa plik oraz jego fragmenty. Administrator wdrożenia zarządza członkami organizacji i okresem retencji.</p><button className="secondary" onClick={() => openDialog("organization")}><Plus size={16}/>Nowa organizacja</button></section><section className="settings-card"><h2>Gotowość do pilotażu</h2><p>Ta wersja obsługuje ręczne przesyłanie plików. Integracje z folderami, automatyczne rozpoznawanie wersji i OCR są kolejnymi etapami po sprawdzeniu potrzeb firm.</p><p>Podczas prototypowania korzystaj z dokumentów syntetycznych lub publicznych, bez poufnych danych klientów.</p>{demo && <button className="text-button" onClick={() => { setWorkspace(structuredClone(demoWorkspace)); setHistory([]); setAnswer(null); closePreview(); setToast("Przywrócono dokumenty demonstracyjne."); }}><RotateCcw size={15}/>Przywróć demo</button>}</section></>}
      <footer className="page-footer"><span>DocPilot AI <span className="footer-dot">·</span> Wiedza, która pracuje.</span><span><LockKeyhole size={12}/>{demo ? "Prototyp · dane demonstracyjne" : "Dokumenty w prywatnej przestrzeni"}</span></footer>
    </main></div>
    {tab !== "assistant" && <SourceInspector preview={preview} demo={demo} organizationId={orgId || ""} open={previewOpen} onClose={closePreview} dialogOnly/>}
    {toast && <div className="toast" role="status"><Check size={18}/>{toast}</div>}
    <dialog ref={dialogRef} className="modal" onCancel={e => { if (busy) e.preventDefault(); else setDialog(null); }} onClose={() => { if (!busy) setDialog(null); }} aria-labelledby="dialog-title"><button className="modal-close" aria-label="Zamknij okno" disabled={busy} onClick={() => setDialog(null)}><X size={20}/></button>
      {dialog === "upload" && <><span className="modal-icon"><UploadCloud size={24}/></span><h2 id="dialog-title">Dodaj dokument</h2><p className="modal-subtitle">Instrukcja, procedura lub dokumentacja Twojego urządzenia.</p>{demo ? <><div className="notice">Demo działa wyłącznie na fikcyjnych przykładach. Przesyłanie własnych plików jest dostępne w skonfigurowanym koncie firmowym.</div><Link href="/login" className="primary modal-cta">Przejdź do konta firmowego<ArrowRight size={16}/></Link></> : <form onSubmit={upload}><label className="drop-zone"><UploadCloud size={28}/><strong>{file ? file.name : "Wybierz dokument"}</strong><span>PDF lub DOCX · maksymalnie 10 MB</span><input name="file" type="file" accept=".pdf,.docx" required onChange={e => { const selected = e.target.files?.[0] || null; setFile(selected); if (selected) setFamily(selected.name.replace(/\.[^.]+$/, "").slice(0,150)); }}/></label><label>Rodzina dokumentu / urządzenie<input name="family" required value={family} maxLength={150} onChange={e => setFamily(e.target.value)} placeholder="Np. Napęd linii pakowania"/></label><div className="form-grid"><label>Wersja dokumentu<input name="revision" required defaultValue="1.0" maxLength={50}/></label><label>Data obowiązywania<input name="date" type="date"/></label></div><div className="notice">Nowy plik jest oznaczany jako aktualny. Starszą wersję oznacz jako archiwalną w bibliotece. Skan PDF bez tekstu wymaga OCR; prototyp go nie wykonuje.</div><button className="primary modal-cta" disabled={busy || !file}>{busy ? <LoaderCircle className="spin" size={17}/> : <UploadCloud size={17}/>}Prześlij i indeksuj</button></form>}</>}
      {dialog === "organization" && <><span className="modal-icon"><LayoutGrid size={24}/></span><h2 id="dialog-title">Nowa organizacja</h2>{demo ? <><p>Utwórz konto, aby założyć prywatną przestrzeń firmy. Organizacja demonstracyjna nie zapisuje danych.</p><Link href="/login" className="primary modal-cta">Utwórz konto<ArrowRight size={16}/></Link></> : <form onSubmit={createOrganization}><label>Nazwa firmy<input name="name" minLength={2} maxLength={100} required placeholder="Np. Zakład Automatyki"/></label><p>Otrzymasz rolę administratora. Twoje konto może administrować maksymalnie 3 organizacjami.</p><button className="primary modal-cta" disabled={busy}>Utwórz organizację<ArrowRight size={16}/></button></form>}</>}
      {dialog === "delete" && <><span className="modal-icon danger"><Trash2 size={24}/></span><h2 id="dialog-title">Usunąć dokument?</h2><p><strong>{selectedDoc?.name}</strong></p><p>{demo ? "Przykład zniknie z tej sesji demo. Możesz przywrócić go w ustawieniach organizacji." : "Dokument zostanie wyłączony z wyszukiwania. Usuniemy też plik i wszystkie zindeksowane fragmenty. Zdarzenie pozostanie w logu audytowym przez 90 dni."}</p><div className="modal-actions"><button className="secondary" disabled={busy} onClick={() => setDialog(null)}>Anuluj</button><button className="danger-button" disabled={busy} onClick={removeDocument}>{busy ? "Usuwanie…" : "Usuń dokument i indeks"}</button></div></>}
      {dialog === "help" && <><span className="modal-icon"><BookOpen size={24}/></span><h2 id="dialog-title">Od dokumentu do odpowiedzi</h2><ol className="help-steps"><li><strong>Dodaj źródła</strong><p>Administrator przesyła PDF lub DOCX, podaje urządzenie i wersję. Status „Gotowy” oznacza, że indeksowanie się zakończyło.</p></li><li><strong>Zadaj konkretne pytanie</strong><p>Podaj urządzenie i temat albo dokładny kod: błąd F0012, parametr P1120, numer części. Asystent przeszukuje wyłącznie dokumenty Twojej organizacji.</p></li><li><strong>Sprawdź cytat i wersję</strong><p>Otwórz źródło pod odpowiedzią. Przy braku potwierdzenia lub sprzeczności otrzymasz wyraźny komunikat.</p></li></ol><div className="notice">DocPilot pomaga znaleźć dokumentację. Nie zastępuje uprawnień, oceny ryzyka ani zatwierdzonych instrukcji serwisowych. Prototyp testuj na fikcyjnych lub publicznych danych.</div></>}
      {dialogError && <p className="field-error" role="alert">{dialogError}</p>}
    </dialog>
  </div>;
}
