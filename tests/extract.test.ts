import { describe, it, expect } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import JSZip from "jszip";
import { extract, chunkParts, validateFile, MAX_BYTES } from "../src/lib/extract";
async function docx(xml: string) {
  const zip = new JSZip(); zip.file("[Content_Types].xml", "<Types/>"); zip.file("word/document.xml", xml);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
describe("Document extraction on synthetic fixtures", () => {
  it("extracts PDF pages without merging provenance", async () => {
    const pdf = await PDFDocument.create(); const font = await pdf.embedFont(StandardFonts.Helvetica);
    pdf.addPage().drawText("Synthetic manual. Ramp ACC appears here.", { x: 30, y: 700, font, size: 12 });
    pdf.addPage().drawText("Synthetic manual. Inspection log appears here.", { x: 30, y: 700, font, size: 12 });
    const bytes = await pdf.save();
    expect(validateFile("manual.pdf", bytes)).toBe("pdf");
    const result = await extract(bytes, "pdf");
    expect(result.pages).toBe(2); expect(result.parts[0].page).toBe(1); expect(result.parts[1].page).toBe(2);
    expect(result.parts[1].content).toContain("Inspection log");
    expect(chunkParts(result.parts).every(c => c.page === 1 || c.page === 2)).toBe(true);
  });
  it("reports image-only/empty PDFs as requiring OCR", async () => {
    const pdf = await PDFDocument.create(); pdf.addPage();
    await expect(extract(await pdf.save(), "pdf")).rejects.toThrow("OCR");
  });
  it("extracts DOCX paragraphs and tables without inventing pages", async () => {
    const bytes = await docx('<w:document xmlns:w="urn:test"><w:body><w:p><w:r><w:t>Instrukcja DEMO &amp; test.</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Tabela: parametr ACC.</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>');
    const result = await extract(bytes, "docx");
    expect(result.pages).toBeNull(); expect(result.parts).toHaveLength(2);
    expect(result.parts[0]).toMatchObject({ content: "Instrukcja DEMO & test.", page: null, locator: "Akapit 1" });
    expect(result.parts[1].content).toContain("Tabela:");
  });
  it("rejects external entity declarations and non-DOCX ZIP files", async () => {
    await expect(extract(await docx('<!DOCTYPE x [<!ENTITY y SYSTEM "file:///secret">]><w:document/>'), "docx")).rejects.toThrow("struktur");
    const zip = await new JSZip().file("secret.txt", "fixture").generateAsync({ type: "uint8array" });
    await expect(extract(zip, "docx")).rejects.toThrow("nie jest dokumentem");
  });
  it("rejects oversized decompressed entries before extracting", async () => {
    const bytes = await docx("x".repeat(20_000_001));
    await expect(extract(bytes, "docx")).rejects.toThrow("rozpakowania");
  });
  it("rejects renamed and oversized input", () => {
    expect(() => validateFile("x.pdf", new TextEncoder().encode("not a pdf"))).toThrow();
    expect(() => validateFile("x.pdf", new Uint8Array(MAX_BYTES + 1))).toThrow();
  });
  it("splits long text while preserving page and overlap", () => {
    const content = "Parametr demonstracyjny. ".repeat(200);
    const chunks = chunkParts([{ content, page: 111, locator: "Strona 111" }]);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every(c => c.page === 111 && c.content.length <= 1800)).toBe(true);
    expect(chunks[0].content).toContain(chunks[1].content.slice(0, 100));
  });
});
