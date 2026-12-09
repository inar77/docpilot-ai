import { describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { demoAnswer, demoContentSearch, demoDocuments } from "../src/lib/demo";
import { demoChecklist, demoPages } from "../src/lib/demo-corpus";
import { extract } from "../src/lib/extract";
import type { Answer, DocumentRecord } from "../src/lib/types";

const pages = (answer: Answer) => answer.sources.map(s => `${s.document_id}:${s.page ?? s.locator}`);
const without = (id: string) => demoDocuments.filter(d => d.id !== id);
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

describe("Demo answers come from keyword search in the demo files", () => {
  it("answers an error-code question with the code table first and exact quotes", () => {
    const answer = demoAnswer("Co oznacza błąd F0012?", demoDocuments);
    expect(answer).toMatchObject({ status: "answered", mode: "demo" });
    expect(pages(answer)[0]).toBe("demo-1:138");
    expect(answer.claims[0].citations[0].quote).toBe("F0012 Przekroczenie prądu podczas przyspieszania.");
    for (const claim of answer.claims) for (const citation of claim.citations) {
      expect(answer.sources.find(s => s.id === citation.source_id)!.content).toContain(citation.quote);
    }
    expect(answer.matches?.map(m => m.source_id)).toEqual(answer.sources.map(s => s.id));
    expect(answer.notice).toContain("bez AI");
  });

  it("finds a code typed without leading zeros, but never a different code", () => {
    expect(pages(demoAnswer("F12", demoDocuments))[0]).toBe("demo-1:138");
    const missing = demoAnswer("Co oznacza błąd F0099?", demoDocuments);
    expect(missing.status).toBe("not_found");
    expect(missing.notice).toContain("F0099");
    expect(missing.missing).toEqual(["F0099"]);
  });

  it("shows what was found when only one of two codes exists", () => {
    const answer = demoAnswer("F0012 i F0099", demoDocuments);
    expect(answer.status).toBe("answered");
    expect(answer.notice).toContain("Brak kodu „F0099”");
    expect(answer.sources.every(s => s.content.includes("F0012"))).toBe(true);
  });

  it("answers the three earlier demo questions from the right pages", () => {
    expect(pages(demoAnswer("Gdzie znajdę parametry rampy ACC/DEC?", demoDocuments))[0]).toBe("demo-1:111");
    expect(pages(demoAnswer("Co powinien zawierać wpis przeglądu?", demoDocuments))).toEqual(expect.arrayContaining(["demo-2:8", "demo-4:Akapit 2"]));
    expect(pages(demoAnswer("Gdzie jest spis schematów instalacji?", demoDocuments))).toEqual(["demo-3:4"]);
  });

  it("finds part numbers and terminals written with separators", () => {
    expect(pages(demoAnswer("DS-4410-0024-B", demoDocuments))).toEqual(expect.arrayContaining(["demo-1:47", "demo-3:6"]));
    expect(pages(demoAnswer("X1:3", demoDocuments))).toEqual(expect.arrayContaining(["demo-1:47", "demo-3:6"]));
  });

  it("keeps archived versions out unless the question includes them", () => {
    const current = demoAnswer("Co oznacza błąd F0012?", demoDocuments);
    expect(current.sources.some(s => !s.is_current)).toBe(false);
    const archived = demoAnswer("Co oznacza błąd F0012?", demoDocuments, true);
    expect(pages(archived)).toContain("demo-5:126");
    expect(pages(archived)[0]).toBe("demo-1:138");
    const hint = demoAnswer("utrata sygnału czujnika", demoDocuments);
    expect(hint.status).toBe("not_found");
    expect(hint.notice).toContain("wersji archiwalnej");
    expect(pages(demoAnswer("utrata sygnału czujnika", demoDocuments, true))).toEqual(["demo-5:126"]);
  });

  it("ignores documents removed from the session or not ready", () => {
    expect(demoAnswer("Co oznacza błąd F0012?", without("demo-1")).sources.some(s => s.document_id === "demo-1")).toBe(false);
    const indexing: DocumentRecord[] = demoDocuments.map(d => d.id === "demo-3" ? { ...d, status: "indexing" } : d);
    expect(demoAnswer("X1:3", indexing).sources.every(s => s.document_id !== "demo-3")).toBe(true);
  });

  it("refuses questions the files do not cover", () => {
    const answer = demoAnswer("Jaki jest moment obrotowy urządzenia XYZ?", demoDocuments);
    expect(answer).toMatchObject({ status: "not_found", claims: [], sources: [], mode: "demo" });
    expect(answer.notice).toContain("„moment”");
    expect(demoAnswer("co to jest", demoDocuments).status).toBe("not_found");
  });
});

describe("Library search in document text", () => {
  it("lists every ready file that contains a code, with marked fragments", () => {
    const result = demoContentSearch("F0012", demoDocuments);
    expect(result.documents.map(d => d.document_id).sort()).toEqual(["demo-1", "demo-2", "demo-3", "demo-4", "demo-5"]);
    const hit = result.documents.find(d => d.document_id === "demo-1")!.hits[0];
    expect(hit.page).toBe(138);
    expect(hit.snippet.highlights.map(h => hit.snippet.text.slice(h.start, h.end))).toContain("F0012");
  });

  it("does not stretch a word into a different one", () => {
    expect(demoContentSearch("lista", demoDocuments).documents.map(d => d.document_id)).toEqual(["demo-4"]);
    expect(demoContentSearch("moment obrotowy", demoDocuments).documents).toEqual([]);
  });
});

describe("Demo files match the searched text", () => {
  it("prints each searched page of the PDFs on that page of the file", async () => {
    for (const doc of demoDocuments.filter(d => d.kind === "pdf")) {
      const { parts, pages: count } = await extract(new Uint8Array(await readFile(`public/demo-documents/${doc.id}.pdf`)), "pdf");
      expect(count).toBe(doc.page_count);
      for (const page of demoPages.filter(p => p.documentId === doc.id)) {
        const text = normalize(parts.find(part => part.page === page.page)?.content ?? "");
        const expected = [page.title, ...page.paragraphs, ...(page.table?.rows.map(([a, b]) => `${a} ${b}`) ?? []), ...(page.table?.caption ? [page.table.caption] : [])];
        for (const line of expected) expect(text, `${doc.id} page ${page.page}`).toContain(normalize(line));
      }
    }
  });

  it("writes the checklist paragraphs to the DOCX in order", async () => {
    const { parts } = await extract(new Uint8Array(await readFile("public/demo-documents/demo-4.docx")), "docx");
    expect(parts.map(p => p.content)).toEqual(demoChecklist.paragraphs);
    expect(parts.map(p => p.locator)).toEqual(demoChecklist.paragraphs.map((_, i) => `Akapit ${i + 1}`));
  });
});
