import { describe, it, expect } from "vitest";
import { createIndex, databaseQuery, fold, parseQuery, search, searchDocuments, stem, type SearchChunk } from "../src/lib/keyword-search";

const chunks: SearchChunk[] = [
  { id: "m-47", documentId: "manual", page: 47, text: "4.3 Parametry rampy\nCzas rampy przyspieszania ACC ustawia się w parametrze P1120, a czas hamowania DEC w parametrze P1121. Wartość domyślna wynosi 10 s. Zmiana wymaga zatrzymania napędu." },
  { id: "m-88", documentId: "manual", page: 88, text: "Tabela błędów. F0012 – przetężenie na wyjściu falownika. Sprawdź przewód silnika i zaciski X1:3. Błąd F0021 oznacza zwarcie doziemne." },
  { id: "m-12", documentId: "manual", page: 12, text: "Parametry ogólne napędu. Parametry są podzielone na grupy. Parametry grupy P0 opisują silnik. Parametry, parametry, parametry." },
  { id: "p-5", documentId: "procedures", page: 5, text: "Wpis przeglądu musi zawierać datę, numer seryjny urządzenia oraz podpis technika." },
  { id: "s-3", documentId: "schematics", page: 3, text: "Spis schematów instalacji: zasilanie, sterowanie, bezpieczeństwo. Moduł zasilania 6SL3210-1PE21-8UL0." },
  { id: "c-1", documentId: "checklist", locator: "Akapit 4", text: "Po wymianie modułu 6SL3210 1PE21 8UL0 zapisz nowy numer w liście przeglądów." },
  { id: "old-40", documentId: "manual-v1", page: 40, text: "Czas rampy przyspieszania ustawia się w parametrze P1120. Wartość domyślna wynosi 5 s." }
];
const index = createIndex(chunks);
const current = { documentIds: ["manual", "procedures", "schematics", "checklist"] };
const ids = (query: string, options = {}) => search(index, query, options).hits.map(hit => hit.chunk.id);
const highlighted = (query: string) => search(index, query).hits.map(hit => hit.snippet.highlights.map(h => hit.snippet.text.slice(h.start, h.end)));

describe("Text normalisation", () => {
  it("lowercases and strips Polish diacritics without moving characters", () => {
    expect(fold("Zażółć GĘŚLĄ jaźń, Łódź")).toBe("zazolc gesla jazn, lodz");
    for (const text of ["Zażółć gęślą jaźń", "ŁÓDŹ – F0012", "naïve café"]) expect(fold(text)).toHaveLength(text.length);
  });
  it("joins Polish inflected forms", () => {
    const groups = [
      ["rampa", "rampy", "rampie", "rampę", "rampą", "rampach"],
      ["parametr", "parametru", "parametry", "parametrów", "parametrze", "parametrami"],
      ["przegląd", "przeglądu", "przeglądy", "przeglądów", "przeglądzie"],
      ["instalacja", "instalacji", "instalacje", "instalacjach"],
      ["schemat", "schematy", "schematów", "schemacie"],
      ["strona", "strony", "stronie", "stronach"],
      ["napęd", "napędu", "napędzie", "napędem"],
      ["indeks", "indeksu", "indeksowanie", "indeksowania"],
      ["napięcie", "napięcia"]
    ];
    for (const words of groups) expect(new Set(words.map(word => stem(fold(word)))).size, words.join(", ")).toBe(1);
    expect(stem("acc")).toBe("acc");
  });
  it("keeps codes whole and drops question words", () => {
    expect(parseQuery("Gdzie znajdę parametry rampy ACC/DEC?").map(t => [t.kind, t.label])).toEqual([["word", "parametry"], ["word", "rampy"], ["word", "ACC"], ["word", "DEC"], ["phrase", "ACC/DEC"]]);
    expect(parseQuery("Co oznacza błąd F0012?").map(t => [t.kind, t.label])).toEqual([["word", "oznacza"], ["word", "błąd"], ["code", "F0012"]]);
    expect(parseQuery("moduł 6SL3210-1PE21-8UL0").map(t => [t.kind, t.parts])).toEqual([["word", ["modul"]], ["code", ["6sl3210", "1pe21", "8ul0"]]]);
    expect(parseQuery("parametr 1120").map(t => t.kind)).toEqual(["word", "number"]);
    expect(parseQuery("Gdzie to jest?")).toEqual([]);
  });
});

describe("Keyword search over document text", () => {
  it("ranks an exact error code first and highlights it as written", () => {
    expect(ids("F0012")[0]).toBe("m-88");
    expect(highlighted("F0012")[0]).toEqual(["F0012"]);
    expect(ids("błąd F0012")[0]).toBe("m-88");
  });
  it("matches codes regardless of leading zeros and case", () => {
    expect(ids("f12")[0]).toBe("m-88");
    expect(ids("p01120", current)[0]).toBe("m-47");
    expect(ids("p01120").sort()).toEqual(["m-47", "old-40"]);
  });
  it("does not treat a single-digit designation as a zero-padded code", () => {
    const sample = createIndex([
      { id: "fuse", documentId: "d", text: "Bezpiecznik F1 chroni obwód sterowania." },
      { id: "fault", documentId: "d", text: "Kod F0001 oznacza przetężenie." }
    ]);
    expect(search(sample, "F0001").hits.map(hit => hit.chunk.id)).toEqual(["fault"]);
    expect(search(sample, "F1").hits.map(hit => hit.chunk.id)).toEqual(["fuse"]);
    expect(search(sample, "0001").hits.map(hit => hit.chunk.id)).toEqual(["fault"]);
  });
  it("finds the parameter that carries a bare number", () => {
    expect(ids("parametr 1120", current)[0]).toBe("m-47");
    expect(search(index, "parametr 1120", current).hits[0].matched).toEqual(["parametr", "1120"]);
  });
  it("prefers a chunk with all query words over one repeating a single word", () => {
    const order = ids("Gdzie znajdę parametry rampy ACC/DEC?");
    expect(order[0]).toBe("m-47");
    expect(order.indexOf("m-47")).toBeLessThan(order.indexOf("m-12"));
  });
  it("finds inflected Polish words typed without diacritics", () => {
    expect(ids("wpis przegladu")[0]).toBe("p-5");
    expect(ids("przeglad")).toContain("c-1");
    expect(highlighted("przeglad")[0]).toEqual(["przeglądu"]);
    expect(ids("bledy")[0]).toBe("m-88");
  });
  it("matches part numbers across separators", () => {
    expect(ids("6SL3210-1PE21-8UL0").sort()).toEqual(["c-1", "s-3"]);
    expect(highlighted("6SL3210-1PE21-8UL0").flat().sort()).toEqual(["6SL3210 1PE21 8UL0", "6SL3210-1PE21-8UL0"]);
  });
  it("does not glue short compound codes or decimals together", () => {
    const sample = createIndex([
      { id: "x13", documentId: "d", text: "Złącze X13 i wartość 25." },
      { id: "x1-3", documentId: "d", text: "Zacisk X1:3 i czas 2,5 s." },
      { id: "glued", documentId: "d", text: "Numer zamówieniowy 6SL32101PE218UL0." }
    ]);
    expect(search(sample, "X1:3").hits.map(hit => hit.chunk.id)).toEqual(["x1-3"]);
    expect(search(sample, "2.5").hits.map(hit => hit.chunk.id)).toEqual(["x1-3"]);
    expect(search(sample, "6SL3210-1PE21-8UL0").hits.map(hit => hit.chunk.id)).toEqual(["glued"]);
  });
  it("reports codes missing from every document while other words still match", () => {
    const result = search(index, "F0099 przetężenie");
    expect(result.missingCodes).toEqual(["F0099"]);
    expect(result.hits[0].chunk.id).toBe("m-88");
  });
  it("ranks a chunk without the asked code below one that has it", () => {
    const order = ids("czas rampy P1121");
    expect(order[0]).toBe("m-47");
    expect(order.indexOf("old-40")).toBeGreaterThan(0);
  });
  it("limits the search to the given documents", () => {
    expect(ids("P1120")).toContain("old-40");
    expect(ids("P1120", { documentIds: ["manual", "procedures"] })).not.toContain("old-40");
  });
});

describe("Snippets and quotes", () => {
  it("quotes exact sentences of the source text", () => {
    const hit = search(index, "Co oznacza błąd F0021?").hits[0];
    expect(hit.chunk.id).toBe("m-88");
    expect(hit.quote).toBe("Błąd F0021 oznacza zwarcie doziemne.");
    for (const query of ["P1120", "przeglad", "zaciski X1:3", "10 s"]) {
      for (const item of search(index, query).hits) {
        expect(item.chunk.text).toContain(item.quote);
        expect(item.chunk.text).toContain(item.snippet.text);
      }
    }
  });
  it("does not split sentences at abbreviations or inside decimal codes", () => {
    const sample = createIndex([{ id: "x", documentId: "d", text: "Ustaw np. P1120.1 na wartość 2.5 s. Następnie zapisz zmiany w pamięci napędu." }]);
    expect(search(sample, "P1120.1").hits[0].quote).toBe("Ustaw np. P1120.1 na wartość 2.5 s.");
    expect(search(sample, "pamięć").hits[0].quote).toBe("Następnie zapisz zmiany w pamięci napędu.");
    const page = createIndex([{ id: "y", documentId: "d", text: "Opis zacisków, zob. s. 12 instrukcji. Zacisk X1:3 to wyjście 24 V." }]);
    expect(search(page, "instrukcji").hits[0].quote).toBe("Opis zacisków, zob. s. 12 instrukcji.");
  });
  it("groups pages per document and counts them", () => {
    const result = searchDocuments(index, "parametry");
    const manual = result.documents.find(d => d.documentId === "manual");
    expect(result.documents[0].documentId).toBe("manual");
    expect(manual?.count).toBe(2);
    expect(manual?.hits.length).toBeLessThanOrEqual(3);
  });
});

describe("Database candidate query", () => {
  it("uses word prefixes and exact code keys", () => {
    expect(databaseQuery("Co oznacza błąd F0012?")).toEqual({ tsquery: "oznac:* | oznec:* | blad:* | bled:* | f0012", keys: ["f12"] });
    expect(databaseQuery("parametr 1120")).toEqual({ tsquery: "paramet:* | peramet:* | paremet:* | paramat:* | 1120", keys: ["1120", "#1120"] });
    expect(databaseQuery("ACC/DEC X1:3")).toEqual({ tsquery: "acc:* | dec:* | (x1 <-> 3)", keys: [] });
    expect(databaseQuery("6SL3210-1PE21-8UL0")).toEqual({ tsquery: "(6sl3210 <-> 1pe21 <-> 8ul0)", keys: ["6sl32101pe218ul0"] });
    expect(databaseQuery("Gdzie to jest?")).toEqual({ tsquery: "", keys: [] });
  });
});
