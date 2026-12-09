import { chromium } from "@playwright/test";
import JSZip from "jszip";
import { existsSync } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { demoDocuments } from "../src/lib/demo";
import { demoChecklist, demoPages, type DemoPage } from "../src/lib/demo-corpus";
import type { DocumentRecord } from "../src/lib/types";

// Renders the demo files from src/lib/demo-corpus.ts, the same text the demo searches, so every quote
// and page number in a demo answer matches the file shown in the preview. Synthetic content only.
const directory = new URL("../public/demo-documents/", import.meta.url);
await mkdir(directory, { recursive: true });
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function body(page: DemoPage): string {
  const table = page.table ? `<table><tr><th>${escape(page.table.head[0])}</th><th>${escape(page.table.head[1])}</th></tr>${page.table.rows.map(([a, b]) => `<tr><td>${escape(a)}</td><td>${escape(b)}</td></tr>`).join("")}</table>${page.table.caption ? `<p class="caption">${escape(page.table.caption)}</p>` : ""}` : "";
  return `<h1>${escape(page.title)}</h1>${page.paragraphs.map(p => `<p>${escape(p)}</p>`).join("")}${table}`;
}

function pdfHtml(doc: DocumentRecord): string {
  const pages = Array.from({ length: doc.page_count || 1 }, (_, i) => {
    const page = demoPages.find(p => p.documentId === doc.id && p.page === i + 1);
    return `<section class="page"><header><strong>DOCPILOT</strong><span>DOKUMENTACJA DEMONSTRACYJNA</span></header><div class="revision"><span>${escape(doc.family)} · ${escape(doc.name)}</span><b>REWIZJA ${escape(doc.revision)}</b></div><div class="warning">MATERIAŁ FIKCYJNY — NIE STOSOWAĆ DO URZĄDZEŃ</div>${page ? body(page) : '<div class="empty-block">Strona bez treści w materiale demonstracyjnym</div>'}<footer><span>DocPilot AI · dane syntetyczne · v${escape(doc.revision)}</span><strong>${i + 1} / ${doc.page_count}</strong></footer></section>`;
  }).join("");
  return `<!doctype html><html lang="pl"><meta charset="utf-8"><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;color:#343b4b}.page{width:210mm;height:297mm;padding:20mm 18mm;position:relative;break-after:page;overflow:hidden}.page:last-child{break-after:auto}header{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #5656c9;padding-bottom:15px;color:#5656c9}header strong{font-size:19px;letter-spacing:1px}header span{font-size:9px;letter-spacing:1.2px}.revision{display:flex;justify-content:space-between;font-size:11px;color:#777c8d;margin-top:24px}.revision b{font-size:9px;font-weight:500}.warning{font-size:9px;color:#8d6c30;background:#fbf6e9;border:1px solid #eee2c1;padding:10px;margin:18px 0 26px;letter-spacing:.4px}h1{font-size:26px;line-height:1.25;margin:0 0 18px;letter-spacing:-.5px}p{font-size:13px;line-height:1.85;margin:0 0 12px}table{width:100%;border-collapse:collapse;margin-top:18px;font-size:12px}th,td{padding:11px 12px;text-align:left;border-bottom:1px solid #e3e5ed;vertical-align:top}th{background:#f4f4f9;color:#666c7e;font-weight:500}td:first-child{white-space:nowrap;font-weight:600;color:#4a4f9c}.caption{font-size:10px;color:#83899a;margin-top:10px}.empty-block{padding:50px 20px;margin-top:35px;border:1px dashed #dfe1ec;color:#9197a6;font-size:12px;text-align:center}footer{position:absolute;bottom:16mm;left:18mm;right:18mm;display:flex;justify-content:space-between;border-top:1px solid #e0e3ed;padding-top:13px;font-size:10px;color:#8b90a2}footer strong{font-weight:500}</style><body>${pages}</body></html>`;
}

async function docx(paragraphs: string[]): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map((p, i) => `<w:p>${i === 0 ? '<w:pPr><w:pStyle w:val="Title"/></w:pPr>' : ""}<w:r><w:t xml:space="preserve">${escape(p)}</w:t></w:r></w:p>`).join("")}<w:sectPr/></w:body></w:document>`);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

const executablePath = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true });
try {
  for (const doc of demoDocuments) {
    const output = new URL(`${doc.id}.${doc.kind}`, directory);
    if (doc.kind === "docx") {
      if (doc.id !== demoChecklist.documentId) throw new Error(`No text for ${doc.id}`);
      await writeFile(output, await docx(demoChecklist.paragraphs));
    } else {
      const page = await browser.newPage();
      await page.setContent(pdfHtml(doc));
      await page.pdf({ path: fileURLToPath(output), preferCSSPageSize: true, printBackground: true });
      await page.close();
    }
    const withText = doc.kind === "docx" ? `${demoChecklist.paragraphs.length} paragraphs` : `text on pages ${demoPages.filter(p => p.documentId === doc.id).map(p => p.page).join(", ")}`;
    console.log(`${doc.id}.${doc.kind}: ${(await stat(output)).size} bytes, ${withText}`);
  }
} finally { await browser.close(); }
