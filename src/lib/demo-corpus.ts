import { createIndex, type SearchChunk, type SearchIndex } from "./keyword-search";

/**
 * Text of the synthetic demo files. scripts/create-preview-documents.ts renders the PDFs and the DOCX
 * from these entries and the demo searches the same entries, so every quote matches the page shown
 * in the preview. Headers, footers and the "fictional material" banner are printed on each page but
 * are not indexed. Pages not listed here are printed without body text.
 * Fictional device, no setpoint values, no real procedures.
 */
export type DemoTable = { head: [string, string]; rows: [string, string][]; caption?: string };
export type DemoPage = { documentId: string; page: number; title: string; paragraphs: string[]; table?: DemoTable };

export const demoPages: DemoPage[] = [
  { documentId: "demo-1", page: 1, title: "Napęd DEMO-S100 · instrukcja, wersja 2.1", paragraphs: [
    "Fikcyjna instrukcja przygotowana do pokazu wyszukiwania w dokumentacji. Nie opisuje rzeczywistego urządzenia i nie podaje wartości nastaw."
  ], table: { head: ["Rozdział", "Strona w pliku"], rows: [
    ["4.3 Moduł zasilania i listwa X1", "strona 47"],
    ["7.2 Parametry rampy ACC/DEC", "strona 111"],
    ["7.3 Zapis parametrów", "strona 112"],
    ["9.1 Kody błędów F0001–F0021", "strona 138"],
    ["9.2 Ostrzeżenia A0501–A0504", "strona 139"]
  ] } },
  { documentId: "demo-1", page: 47, title: "4.3 Moduł zasilania i listwa X1", paragraphs: [
    "Moduł zasilania DS-PSU-24 zasila elektronikę sterującą napędu. Od wersji 2.1 instrukcji obowiązuje moduł o numerze katalogowym DS-4410-0024-B. Starszy moduł DS-4410-0024-A opisuje instrukcja w wersji 1.0.",
    "Listwa X1 doprowadza zasilanie 24 V DC. Zacisk X1:1 to +24 V, zacisk X1:2 to 0 V, a zacisk X1:3 to przewód ochronny PE.",
    "Bezpiecznik F1 chroni obwód sterowania. Nie myl go z kodami błędów F0001–F0021 z rozdziału 9.1.",
    "Wymianę modułu odnotuj w liście przeglądów, w rubryce wymienionych części."
  ] },
  { documentId: "demo-1", page: 111, title: "7.2 Parametry rampy", paragraphs: [
    "Parametry rampy ACC i DEC opisano w rozdziale 7.2, na stronie 111. ACC oznacza czas przyspieszania, a DEC czas zwalniania.",
    "Czas przyspieszania ACC ustawia parametr P1120, a czas zwalniania DEC parametr P1121. Podstawa obliczania czasu rampy jest opisana w tabeli 7.2.",
    "W tym materiale demonstracyjnym nie podano wartości nastaw."
  ], table: { head: ["Parametr", "Znaczenie w materiale demo"], rows: [
    ["P1120", "ACC – czas przyspieszania"],
    ["P1121", "DEC – czas zwalniania"],
    ["P1130", "Zaokrąglenie początku rampy"],
    ["Wartości nastaw", "Nie podano"]
  ], caption: "Tabela 7.2 · Fikcyjny przykład układu dokumentacji" } },
  { documentId: "demo-1", page: 112, title: "7.3 Zapis parametrów", paragraphs: [
    "Zmienione parametry, w tym P1120 i P1121, pozostają w pamięci roboczej do czasu zapisu. Parametr P0900 zapisuje je w pamięci nieulotnej.",
    "Zbyt krótki czas przyspieszania może wywołać komunikat F0012, opisany w rozdziale 9.1."
  ] },
  { documentId: "demo-1", page: 138, title: "9.1 Kody błędów", paragraphs: [
    "Kod błędu wyświetla się na panelu w formacie Fxxxx. Każdy kod zapisz w liście przeglądów, w rubryce usterek."
  ], table: { head: ["Kod", "Opis w materiale demo"], rows: [
    ["F0001", "Przetężenie na wyjściu napędu."],
    ["F0002", "Przepięcie w obwodzie pośrednim DC."],
    ["F0003", "Zbyt niskie napięcie zasilania."],
    ["F0004", "Przegrzanie radiatora. Zobacz procedurę PS-07 dotyczącą wentylatora DS-FAN-60."],
    ["F0011", "Przeciążenie silnika według modelu cieplnego."],
    ["F0012", "Przekroczenie prądu podczas przyspieszania. Najczęstsza przyczyna w materiale demo to zbyt krótki czas ACC (parametr P1120, rozdział 7.2). Postępowanie opisuje procedura PS-04."],
    ["F0021", "Doziemienie na wyjściu napędu."]
  ] } },
  { documentId: "demo-1", page: 139, title: "9.2 Ostrzeżenia", paragraphs: [
    "Ostrzeżenia mają format Axxxx i nie zatrzymują napędu."
  ], table: { head: ["Kod", "Opis w materiale demo"], rows: [
    ["A0501", "Ograniczenie prądu."],
    ["A0502", "Wysoka temperatura radiatora."],
    ["A0504", "Zbliża się termin przeglądu wentylatora DS-FAN-60."]
  ] } },

  { documentId: "demo-2", page: 1, title: "Procedury serwisowe DEMO · wersja 1.3", paragraphs: [
    "Fikcyjny zbiór procedur zakładowych do pokazu wyszukiwania. Nie zastępuje instrukcji producenta ani oceny ryzyka."
  ], table: { head: ["Procedura", "Strona w pliku"], rows: [
    ["Wpis przeglądu serwisowego", "strona 8"],
    ["PS-04 · Komunikat F0012", "strona 12"],
    ["PS-07 · Wentylator DS-FAN-60", "strona 15"]
  ] } },
  { documentId: "demo-2", page: 8, title: "Wpis przeglądu serwisowego", paragraphs: [
    "Wpis przeglądu zawiera identyfikator urządzenia, datę, numer wersji użytej instrukcji i podpis osoby upoważnionej.",
    "Harmonogram przeglądów znajduje się w załączniku A. Dokument demonstracyjny nie określa terminów przeglądów prawdziwych urządzeń."
  ] },
  { documentId: "demo-2", page: 12, title: "PS-04 · Komunikat F0012", paragraphs: [
    "Procedura dotyczy komunikatu F0012 napędu DEMO-S100.",
    "Zapisz kod błędu, datę i stan licznika godzin pracy w liście przeglądów. Porównaj nastawę parametru P1120 z kartą konfiguracji urządzenia.",
    "Decyzję o zmianie nastaw podejmuje osoba upoważniona zgodnie z procedurami zakładowymi."
  ] },
  { documentId: "demo-2", page: 15, title: "PS-07 · Wentylator DS-FAN-60", paragraphs: [
    "Wentylator radiatora DS-FAN-60 ma numer katalogowy DS-7700-0060. Ostrzeżenie A0504 przypomina o zbliżającym się przeglądzie wentylatora.",
    "Wymianę wykonuje serwis producenta. W liście przeglądów zapisz numer katalogowy i numer seryjny nowej części."
  ] },

  { documentId: "demo-3", page: 1, title: "Linia pakowania DEMO · schematy instalacji, wersja 1.0", paragraphs: [
    "Fikcyjny zestaw schematów do pokazu wyszukiwania. Nie jest dokumentacją wykonawczą."
  ] },
  { documentId: "demo-3", page: 4, title: "Spis schematów instalacji", paragraphs: [
    "Spis schematów instalacji znajduje się na stronie 4. Schematy podzielono na zasilanie, sterowanie i sygnały pomiarowe. To demonstracja organizacji dokumentacji, nie schemat wykonawczy."
  ], table: { head: ["Schemat", "Strona w pliku"], rows: [
    ["S-01 Zasilanie szafy SZ-1", "strona 6"],
    ["S-02 Sterowanie napędu DEMO-S100", "strona 9"],
    ["S-03 Sygnały pomiarowe", "strona 12"]
  ] } },
  { documentId: "demo-3", page: 6, title: "S-01 · Zasilanie szafy SZ-1", paragraphs: [
    "Szafa SZ-1 zasila napęd DEMO-S100 i moduł DS-PSU-24 o numerze katalogowym DS-4410-0024-B.",
    "Zasilanie 24 V DC doprowadza listwa X1 (zaciski X1:1–X1:3). Obwód sterowania chroni bezpiecznik F1."
  ] },
  { documentId: "demo-3", page: 9, title: "S-02 · Sterowanie napędu DEMO-S100", paragraphs: [
    "Sygnał startu doprowadza wejście cyfrowe DI1 na zacisku X2:5. Wejście analogowe AI1 na zacisku X2:8 zadaje prędkość.",
    "Przekaźnik K3 sygnalizuje błąd napędu, na przykład F0012 albo F0021."
  ] },
  { documentId: "demo-3", page: 12, title: "S-03 · Sygnały pomiarowe", paragraphs: [
    "Czujnik temperatury silnika PT100 podłączono do zacisków X3:1 i X3:2. Przetwornik ciśnienia PT-200 z sygnałem 4–20 mA podłączono do zacisku X3:5."
  ] },

  { documentId: "demo-5", page: 1, title: "Napęd DEMO-S100 · instrukcja, wersja 1.0 (archiwalna)", paragraphs: [
    "Fikcyjna, archiwalna wersja instrukcji. Zachowana, aby pokazać różnice między wersjami dokumentu."
  ], table: { head: ["Rozdział", "Strona w pliku"], rows: [
    ["4.3 Moduł zasilania", "strona 44"],
    ["7.1 Parametry rampy", "strona 98"],
    ["9 Kody błędów", "strona 126"]
  ] } },
  { documentId: "demo-5", page: 44, title: "4.3 Moduł zasilania", paragraphs: [
    "Moduł zasilania DS-PSU-24 ma numer katalogowy DS-4410-0024-A. Listwa X1 doprowadza zasilanie 24 V DC."
  ] },
  { documentId: "demo-5", page: 98, title: "7.1 Parametry rampy", paragraphs: [
    "Czas przyspieszania ACC ustawia parametr P1120, a czas zwalniania DEC parametr P1121. Parametr P1130 nie występuje w tej wersji oprogramowania.",
    "W tym materiale demonstracyjnym nie podano wartości nastaw."
  ] },
  { documentId: "demo-5", page: 126, title: "9 Kody błędów", paragraphs: [
    "Kody błędów w wersji 1.0 oprogramowania."
  ], table: { head: ["Kod", "Opis w materiale demo"], rows: [
    ["F0001", "Przetężenie na wyjściu napędu."],
    ["F0002", "Przepięcie w obwodzie pośrednim DC."],
    ["F0012", "Utrata sygnału czujnika temperatury silnika."],
    ["F0021", "Doziemienie na wyjściu napędu."]
  ] } }
];

/** Paragraphs of Lista_przegladow_DEMO.docx. DOCX has no fixed pagination, so sources name the paragraph. */
export const demoChecklist: { documentId: string; paragraphs: string[] } = { documentId: "demo-4", paragraphs: [
  "FIKCYJNA LISTA PRZEGLĄDÓW NAPĘDU DEMO-S100 · WERSJA 1.2",
  "Wpis przeglądu zawiera identyfikator urządzenia, datę, numer wersji instrukcji oraz podpis osoby upoważnionej.",
  "Harmonogram przeglądów znajduje się w załączniku A. Ten przykład nie określa terminów przeglądów rzeczywistych urządzeń.",
  "Usterki: wpisz kod błędu z panelu, na przykład F0012 lub F0004, oraz numer procedury, według której postępowano (PS-04, PS-07).",
  "Wymienione części: numer katalogowy i numer seryjny, na przykład moduł zasilania DS-4410-0024-B albo wentylator DS-7700-0060.",
  "Zmienione parametry: numer parametru, na przykład P1120 lub P1121, i potwierdzenie zapisu parametrem P0900. Wartości wpisuje osoba upoważniona."
] };

/**
 * The searchable text of a page: what the page shows, in reading order, the way text extraction reads it
 * (one table row per line, cells side by side). Column headings are left out.
 */
export function demoPageText(page: DemoPage): string {
  const rows = page.table?.rows.map(([a, b]) => `${a} ${b}`) ?? [];
  return [page.title, ...page.paragraphs, ...rows, ...(page.table?.caption ? [page.table.caption] : [])].join("\n\n");
}

export const demoChunks: SearchChunk[] = [
  ...demoPages.map(page => ({ id: `${page.documentId}-p${page.page}`, documentId: page.documentId, page: page.page, locator: `Strona ${page.page} (numer w pliku PDF)`, text: demoPageText(page) })),
  ...demoChecklist.paragraphs.map((text, i) => ({ id: `${demoChecklist.documentId}-a${i + 1}`, documentId: demoChecklist.documentId, page: null, locator: `Akapit ${i + 1}`, text }))
];

let index: SearchIndex | undefined;
/** Built on first use, so the demo pays for indexing only when someone searches. */
export function demoIndex(): SearchIndex {
  return index ??= createIndex(demoChunks);
}
