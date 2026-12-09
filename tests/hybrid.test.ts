import { describe, it, expect } from "vitest";
import { fuseSources } from "../src/lib/hybrid";
import type { KeywordRow, Source } from "../src/lib/types";

const row = (id: string, content: string, page = 1): KeywordRow => ({ id, document_id: "manual", name: "SYNTHETIC_MANUAL.pdf", page, locator: `Strona ${page}`, content, revision: "2", effective_date: "2026-01-01", is_current: true });
const semantic = (item: KeywordRow, similarity: number): Source => ({ ...item, similarity });

const f0021 = row("f0021", "F0021 Doziemienie na wyjściu napędu.", 140);
const f0011 = row("f0011", "F0011 Przeciążenie silnika według modelu cieplnego.", 139);
const f0012 = row("f0012", "F0012 Przekroczenie prądu podczas przyspieszania. Postępowanie opisuje procedura PS-04.", 138);
const ps04 = row("ps04", "Procedura PS-04 dotyczy komunikatu F0012 napędu.", 12);
const ramp = row("ramp", "Parametry rampy ACC i DEC opisano w rozdziale 7.2.", 111);
const ramp2 = row("ramp2", "Czas przyspieszania ACC ustawia parametr P1120.", 112);
const intro = row("intro", "Instrukcja napędu, wersja 2.", 1);

describe("Hybrid retrieval: vectors and keywords together", () => {
  it("puts chunks with the exact code first, even when vectors prefer a neighbouring code", () => {
    const result = fuseSources("Co oznacza błąd F0012?", [semantic(f0021, 0.83), semantic(f0011, 0.81), semantic(ps04, 0.7)], [f0012, ps04]);
    expect(result.sources.slice(0, 2).map(s => s.id).sort()).toEqual(["f0012", "ps04"]);
    expect(result.sources.map(s => s.id)).toEqual(expect.arrayContaining(["f0021", "f0011"]));
    expect(result.missingCodes).toEqual([]);
  });

  it("reports codes that no document contains, so the route can refuse without asking the model", () => {
    const result = fuseSources("Co oznacza błąd F0099?", [semantic(f0021, 0.8), semantic(f0012, 0.79)], []);
    expect(result.codes).toEqual(["F0099"]);
    expect(result.missingCodes).toEqual(["F0099"]);
  });

  it("ranks a chunk found by both retrievers above chunks found by one, without duplicates", () => {
    const result = fuseSources("parametry rampy", [semantic(intro, 0.9), semantic(ramp, 0.8), semantic(ramp2, 0.7)], [ramp, ramp2]);
    expect(result.sources[0].id).toBe("ramp");
    expect(result.sources.filter(s => s.id === "ramp")).toHaveLength(1);
    expect(result.sources.find(s => s.id === "ramp")!.similarity).toBe(0.8);
  });

  it("adds keyword-only chunks that semantic search missed, and caps the list", () => {
    const result = fuseSources("P1120", [semantic(intro, 0.9)], [ramp2], 1);
    expect(result.sources.map(s => s.id)).toEqual(["ramp2"]);
    expect(result.sources[0].similarity).toBe(0);
    expect(fuseSources("P1120", [semantic(intro, 0.9)], [ramp2]).sources.map(s => s.id)).toEqual(["ramp2", "intro"]);
  });

  it("drops database candidates that share only a weak word with the question", () => {
    // SQL returns every chunk with any word of the question; the reranker keeps those that cover most of it.
    const result = fuseSources("parametry rampy", [semantic(intro, 0.9)], [ramp, ramp2]);
    expect(result.sources.map(s => s.id).sort()).toEqual(["intro", "ramp"]);
  });

  it("keeps the semantic order when the question has no keyword in the documents", () => {
    const result = fuseSources("jak rozpędzić silnik łagodniej", [semantic(ramp2, 0.6), semantic(ramp, 0.5)], []);
    expect(result.sources.map(s => s.id)).toEqual(["ramp2", "ramp"]);
  });
});
