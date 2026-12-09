import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";

export type TextPart = { content: string; page: number | null; locator: string };
export type Chunk = TextPart & { ordinal: number };
export const MAX_BYTES = 10 * 1024 * 1024;
const MAX_TEXT = 1_200_000;
export class ExtractionError extends Error {}

export function validateFile(name: string, buffer: Uint8Array): "pdf" | "docx" {
  if (!buffer.length || buffer.length > MAX_BYTES) throw new ExtractionError("Plik musi mieć od 1 B do 10 MB.");
  if (name.toLowerCase().endsWith(".pdf") && Buffer.from(buffer.slice(0, 5)).toString() === "%PDF-") return "pdf";
  if (name.toLowerCase().endsWith(".docx") && buffer[0] === 0x50 && buffer[1] === 0x4b) return "docx";
  throw new ExtractionError("Wybierz poprawny plik PDF lub DOCX. Sama zmiana rozszerzenia nie wystarczy.");
}

export async function extract(buffer: Uint8Array, kind: "pdf" | "docx"): Promise<{ parts: TextPart[]; pages: number | null }> {
  if (kind === "pdf") {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: buffer });
    try {
      const info = await parser.getInfo();
      if (info.total > 300) throw new ExtractionError("Limit prototypu to 300 stron na PDF.");
      const result = await parser.getText();
      const parts = result.pages.map(p => ({ content: p.text.trim(), page: p.num, locator: `Strona ${p.num} (numer w pliku PDF)` })).filter(p => p.content);
      if (!parts.length) throw new ExtractionError("Brak warstwy tekstowej. Ten plik wymaga OCR, którego prototyp jeszcze nie obsługuje.");
      if (parts.reduce((n, p) => n + p.content.length, 0) > MAX_TEXT) throw new ExtractionError("Za dużo tekstu w jednym pliku.");
      return { parts, pages: info.total };
    } finally { await parser.destroy(); }
  }
  // Check central-directory declared sizes BEFORE decompressing XML (ZIP bombs).
  const zip = await JSZip.loadAsync(buffer);
  let expanded = 0;
  const entries = Object.values(zip.files);
  if (entries.length > 2000) throw new ExtractionError("Zbyt złożony plik DOCX.");
  for (const entry of entries) {
    const size = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
    if (!entry.dir && (typeof size !== "number" || size > 20_000_000)) throw new ExtractionError("Przekroczono limit rozpakowania DOCX.");
    expanded += size || 0;
  }
  if (expanded > 40_000_000) throw new ExtractionError("Przekroczono limit rozpakowania DOCX.");
  const document = zip.file("word/document.xml");
  if (!document || !zip.file("[Content_Types].xml")) throw new ExtractionError("Plik nie jest dokumentem DOCX.");
  const xml = await document.async("string");
  if (xml.length > 8_000_000 || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw new ExtractionError("Nieobsługiwana struktura DOCX.");
  const parser = new XMLParser({ ignoreAttributes: false, preserveOrder: true, processEntities: true, trimValues: false });
  const tree = parser.parse(xml);
  const paragraphs: string[] = [];
  function collect(nodes: unknown[], inParagraph = false): string {
    let text = "";
    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;
      for (const [tag, value] of Object.entries(node)) {
        if (tag === "w:p" && Array.isArray(value)) {
          const p = collect(value, true).trim(); if (p) paragraphs.push(p);
        } else if (tag === "#text" && inParagraph) text += String(value);
        else if (tag === "w:tab" || tag === "w:br") text += " ";
        else if (Array.isArray(value)) text += collect(value, inParagraph);
      }
    }
    return text;
  }
  collect(tree);
  if (!paragraphs.length) throw new ExtractionError("Nie znaleziono tekstu w DOCX.");
  if (paragraphs.join("").length > MAX_TEXT) throw new ExtractionError("Za dużo tekstu w jednym pliku.");
  // DOCX page boundaries depend on the rendering engine; no invented page numbers.
  return { pages: null, parts: paragraphs.map((content, i) => ({ content, page: null, locator: `Akapit ${i + 1}` })) };
}

export function chunkParts(parts: TextPart[], size = 1800, overlap = 180): Chunk[] {
  if (size < 100 || overlap < 0 || overlap >= size) throw new Error("Invalid chunk settings");
  const chunks: Chunk[] = [];
  for (const part of parts) {
    const text = part.content.replace(/\r/g, "").trim();
    for (let start = 0; start < text.length;) {
      let end = Math.min(start + size, text.length);
      if (end < text.length) { const space = text.lastIndexOf(" ", end); if (space > start + size / 2) end = space; }
      chunks.push({ ...part, content: text.slice(start, end).trim(), ordinal: chunks.length });
      if (chunks.length > 1000) throw new ExtractionError("Limit to 1000 fragmentów. Podziel dokument na mniejsze pliki.");
      if (end >= text.length) break;
      start = end - overlap;
    }
  }
  return chunks;
}
