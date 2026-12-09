import type { Answer, DocumentRecord, Source, Workspace } from "./types";
import { noAnswer, SAFETY_NOTICE } from "./rag";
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
const rampSource: Source = { id: "source-ramp", document_id: "demo-1", name: demoDocuments[0].name, page: 111, locator: "Strona 111 (numer w pliku PDF)", content: "MATERIAŁ FIKCYJNY — NIE STOSOWAĆ DO URZĄDZEŃ. Parametry rampy ACC i DEC opisano w rozdziale 7.2, na stronie 111. ACC oznacza czas przyspieszania, a DEC czas zwalniania. Podstawa obliczania czasu rampy jest opisana w tabeli 7.2. W tym materiale demonstracyjnym nie podano wartości nastaw.", revision: "2.1", effective_date: "2026-10-01", is_current: true, similarity: 1 };
const serviceSource: Source = { id: "source-service", document_id: "demo-2", name: demoDocuments[1].name, page: 8, locator: "Strona 8 (numer w pliku PDF)", content: "MATERIAŁ FIKCYJNY. Wpis przeglądu zawiera identyfikator urządzenia, datę, numer wersji użytej instrukcji i podpis osoby upoważnionej. Harmonogram przeglądów znajduje się w załączniku A. Dokument demonstracyjny nie określa terminów przeglądów prawdziwych urządzeń.", revision: "1.3", effective_date: "2026-10-01", is_current: true, similarity: 1 };
const diagramSource: Source = { id: "source-diagram", document_id: "demo-3", name: demoDocuments[2].name, page: 4, locator: "Strona 4 (numer w pliku PDF)", content: "MATERIAŁ FIKCYJNY. Spis schematów instalacji znajduje się na stronie 4. Schematy podzielono na zasilanie, sterowanie i sygnały pomiarowe. To demonstracja organizacji dokumentacji, nie schemat wykonawczy.", revision: "1.0", effective_date: "2026-10-01", is_current: true, similarity: 1 };
export const demoSources = [rampSource, serviceSource, diagramSource];
export function demoAnswer(question: string, documents: DocumentRecord[]): Answer {
  const q = question.toLocaleLowerCase("pl");
  const source = /ramp|acc|dec/.test(q) ? rampSource : /przegl|serwis/.test(q) ? serviceSource : /schemat|instalac/.test(q) ? diagramSource : null;
  if (!source || !documents.some(d => d.id === source.document_id && d.is_current)) return { ...noAnswer("demo"), notice: "Brak odpowiedzi w scenariuszach demo. Wypróbuj pytanie o rampy ACC/DEC, schematy lub wpis przeglądu. Demo nie używa modelu AI." };
  const text = source === rampSource ? "Opis parametrów rampy ACC/DEC znajdziesz w rozdziale 7.2 na stronie 111 instrukcji DEMO-S100. Materiał demo nie zawiera wartości nastaw." : source === serviceSource ? "Według przykładowej procedury wpis przeglądu zawiera identyfikator urządzenia, datę, wersję instrukcji i podpis osoby upoważnionej." : "Spis schematów znajduje się na stronie 4. Przykładowy podział obejmuje zasilanie, sterowanie i sygnały pomiarowe.";
  const quote = source === rampSource ? "Parametry rampy ACC i DEC opisano w rozdziale 7.2, na stronie 111." : source === serviceSource ? "Wpis przeglądu zawiera identyfikator urządzenia, datę, numer wersji użytej instrukcji i podpis osoby upoważnionej." : "Spis schematów instalacji znajduje się na stronie 4. Schematy podzielono na zasilanie, sterowanie i sygnały pomiarowe.";
  return { status: "answered", claims: [{ text, citations: [{ source_id: source.id, quote }] }], sources: [source], mode: "demo", notice: `Fikcyjny przykład, bez połączenia z AI. ${SAFETY_NOTICE}` };
}
