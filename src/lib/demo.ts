import type { Answer, ContentSearch, DocumentRecord, KeywordMatch, Source, Workspace } from "./types";
import { noAnswer, SAFETY_NOTICE } from "./rag";
import { search, type SearchHit, type SearchResult } from "./keyword-search";
import { demoIndex } from "./demo-corpus";
import { contentSearch } from "./content-search";
const org = { id: "demo", name: "Zakład demonstracyjny", retention_days: 90 };
const base = { organization_id: "demo", status: "ready" as const, created_at: "2026-10-23T10:00:00Z", expires_at: "2027-01-21T10:00:00Z", error_message: null, effective_date: "2026-10-01", is_current: true };
export const demoDocuments: DocumentRecord[] = [
  { ...base, id: "demo-1", name: "Instrukcja_DEMO-S100.pdf", kind: "pdf", bytes: 2480000, page_count: 156, chunk_count: 218, family: "Napęd DEMO-S100", revision: "2.1" },
  { ...base, id: "demo-2", name: "Procedury_serwisowe_DEMO.pdf", kind: "pdf", bytes: 890000, page_count: 24, chunk_count: 47, family: "Procedury zakładowe DEMO", revision: "1.3" },
  { ...base, id: "demo-3", name: "Schematy_instalacji_DEMO.pdf", kind: "pdf", bytes: 1650000, page_count: 18, chunk_count: 32, family: "Linia pakowania DEMO", revision: "1.0" },
  { ...base, id: "demo-4", name: "Lista_przegladow_DEMO.docx", kind: "docx", bytes: 124000, page_count: null, chunk_count: 12, family: "Lista przeglądów DEMO", revision: "1.2" },
  { ...base, id: "demo-5", name: "Instrukcja_DEMO-S100_v1.pdf", kind: "pdf", bytes: 2100000, page_count: 142, chunk_count: 194, family: "Napęd DEMO-S100", revision: "1.0", effective_date: "2025-02-01", is_current: false }
];
export const demoWorkspace: Workspace = { organization: org, organizations: [org], role: "admin", documents: demoDocuments, email: "demo@docpilot.local" };

export const KEYWORD_NOTICE = "Demo przeszukuje treść przykładowych plików słowo po słowie, bez AI: pokazuje fragmenty ze słowami i kodami z pytania, nie streszcza ich.";
const MAX_SOURCES = 3;
/** When archived versions are included, a current page still leads an equally good archived one. */
const ARCHIVED_FACTOR = 0.85;
const quoted = (items: string[]) => items.map(item => `„${item}”`).join(", ");
const codeLabel = (codes: string[]) => codes.length === 1 ? `kodu ${quoted(codes)}` : `kodów ${quoted(codes)}`;

type Selection = { result: SearchResult; hits: SearchHit[] };
/**
 * The pages worth showing: they must contain one of the asked codes (if any were asked),
 * most of the question's words, and score at least half as well as the best page.
 */
function select(question: string, documents: DocumentRecord[]): Selection {
  const current = new Map(documents.map(d => [d.id, d.is_current]));
  const result = search(demoIndex(), question, { documentIds: current.keys(), limit: 12 });
  const scored = result.hits.map(hit => ({ hit, score: hit.score * (current.get(hit.chunk.documentId) ? 1 : ARCHIVED_FACTOR) })).sort((a, b) => b.score - a.score);
  const best = scored[0]?.score ?? 0;
  const hits = scored
    .filter(({ hit, score }) => (!result.codes.length || hit.exact) && hit.coverage >= (hit.exact ? 0.3 : 0.5) && score >= best * 0.5)
    .slice(0, MAX_SOURCES).map(({ hit }) => hit);
  return { result, hits };
}

/**
 * Demo answers come from keyword search over the synthetic files, never from a model: each source is a page
 * or paragraph that contains the question's words, and each quote is an exact sentence of that page.
 * Codes must match literally; a question about a code that is not in the documents gets no answer.
 */
export function demoAnswer(question: string, documents: DocumentRecord[], includeArchived = false): Answer {
  const ready = documents.filter(d => d.status === "ready");
  const { result, hits } = select(question, ready.filter(d => d.is_current || includeArchived));
  // Without archived versions, say so when they would have answered.
  const archivedHint = () => !includeArchived && ready.some(d => !d.is_current) && select(question, ready).hits.length
    ? " Pasujący fragment jest w wersji archiwalnej: zaznacz „Wersje archiwalne” i zapytaj ponownie." : "";
  const refuse = (reason: string): Answer => ({ ...noAnswer("demo"), notice: `${reason}${archivedHint()} ${KEYWORD_NOTICE}`, missing: result.missing });
  const scope = includeArchived ? "dokumentach" : "aktualnych dokumentach";
  if (!result.terms.length) return refuse("Wpisz słowa, kod błędu, numer parametru lub numer części, których szukasz.");
  if (result.codes.length && result.missingCodes.length === result.codes.length) return refuse(`W ${scope} nie ma ${codeLabel(result.missingCodes)}.`);
  if (!hits.length) return refuse(result.missing.length
    ? `Nie znalazłem w ${scope}: ${quoted(result.missing)}.`
    : `Słowa z pytania występują w ${scope} osobno, ale żaden fragment nie zawiera ich razem.`);

  const byId = new Map(ready.map(d => [d.id, d]));
  const sources: Source[] = [], claims: Answer["claims"] = [], matches: KeywordMatch[] = [];
  for (const hit of hits) {
    const doc = byId.get(hit.chunk.documentId)!;
    const page = hit.chunk.page ?? null;
    const heading = page ? hit.chunk.text.split("\n")[0] : undefined;
    const where = page ? `strona ${page}` : (hit.chunk.locator || "fragment").toLocaleLowerCase("pl");
    sources.push({ id: hit.chunk.id, document_id: doc.id, name: doc.name, page, locator: hit.chunk.locator ?? "", content: hit.chunk.text, revision: doc.revision, effective_date: doc.effective_date, is_current: doc.is_current, similarity: Number(hit.coverage.toFixed(2)) });
    claims.push({ text: `${doc.name}, ${where}${heading ? ` — ${heading}` : ""}${doc.is_current ? "" : " (wersja archiwalna)"}`, citations: [{ source_id: hit.chunk.id, quote: hit.quote }] });
    matches.push({ source_id: hit.chunk.id, snippet: hit.snippet, matched: hit.matched, heading });
  }
  const partial = result.missingCodes.length ? `Brak ${codeLabel(result.missingCodes)} w ${scope}. ` : "";
  return { status: "answered", claims, sources, matches, missing: result.missing, mode: "demo", notice: `${partial}${KEYWORD_NOTICE} ${SAFETY_NOTICE}` };
}

/** Library search over the text of the demo files that are ready (current and archived). */
export function demoContentSearch(query: string, documents: DocumentRecord[]): ContentSearch {
  return contentSearch(demoIndex(), query, documents.filter(d => d.status === "ready").map(d => d.id));
}
