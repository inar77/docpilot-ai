import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
import { mkdir, copyFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { demoDocuments, demoSources } from "../src/lib/demo";
const directory = new URL("../public/demo-documents/", import.meta.url);
await mkdir(directory, { recursive: true });
const executablePath = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome"].find(existsSync);
const browser = await chromium.launch({ executablePath, headless: true });
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
try {
  for (const doc of demoDocuments) {
    const output = new URL(`${doc.id}.${doc.kind}`, directory);
    if (doc.kind === "docx") { await copyFile(new URL("../examples/DEMO_Lista_przegladow.docx", import.meta.url), output); continue; }
    const source = demoSources.find(s => s.document_id === doc.id);
    const pages = Array.from({ length: doc.page_count || 1 }, (_,i) => {
      const relevant = i + 1 === source?.page;
      return `<section class="page"><header><strong>DOCPILOT</strong><span>DOKUMENTACJA DEMONSTRACYJNA</span></header><div class="revision"><span>${escape(doc.family)}</span><b>REWIZJA ${escape(doc.revision)}</b></div><h1>${relevant ? doc.id === "demo-1" ? "7.2 Parametry rampy" : doc.id === "demo-2" ? "Wpis przeglądu serwisowego" : "Spis schematów instalacji" : "Dokument demonstracyjny"}</h1><p class="subtitle">${escape(doc.name)}</p><div class="warning">MATERIAŁ FIKCYJNY — NIE STOSOWAĆ DO URZĄDZEŃ</div>${relevant ? `<h2>${doc.id === "demo-1" ? "Czas przyspieszania i zwalniania" : "Informacje w dokumencie"}</h2><p class="evidence">${escape(source.content)}</p>${doc.id === "demo-1" ? '<table><tr><th>Oznaczenie</th><th>Znaczenie w materiale demo</th></tr><tr><td>ACC</td><td>Czas przyspieszania</td></tr><tr><td>DEC</td><td>Czas zwalniania</td></tr><tr><td>Wartości nastaw</td><td>Nie podano</td></tr></table><p class="caption">Tabela 7.2 · Fikcyjny przykład układu dokumentacji</p>' : ""}<h2>Zakres zastosowania</h2><p>Ten plik służy do prezentacji podglądu dokumentu i weryfikacji cytatów. Nie stanowi instrukcji obsługi, schematu wykonawczego ani zatwierdzonej procedury.</p>` : `<h2>O tym pliku</h2><p>To syntetyczna strona przygotowana do demonstracji DocPilot AI. Nie zawiera danych klienta ani instrukcji dotyczących rzeczywistego urządzenia.</p><p>${source ? `Przykładowy fragment cytowany w aplikacji znajduje się na stronie <strong>${source.page}</strong>.` : 'To wersja archiwalna, dostępna wyłącznie w celu pokazania oznaczeń wersji.'}</p><div class="empty-block">Miejsce na pozostałe rozdziały dokumentacji demonstracyjnej</div>`}<footer><span>DocPilot AI · dane syntetyczne · v${escape(doc.revision)}</span><strong>${i + 1} / ${doc.page_count}</strong></footer></section>`;
    }).join("");
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html lang="pl"><meta charset="utf-8"><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;color:#343b4b}.page{width:210mm;height:297mm;padding:20mm 18mm;position:relative;break-after:page;overflow:hidden}.page:last-child{break-after:auto}header{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #5656c9;padding-bottom:15px;color:#5656c9}header strong{font-size:19px;letter-spacing:1px}header span{font-size:9px;letter-spacing:1.2px}.revision{display:flex;justify-content:space-between;font-size:11px;color:#777c8d;margin-top:28px}.revision b{font-size:9px;font-weight:500}h1{font-size:30px;line-height:1.2;margin:18px 0 10px;letter-spacing:-.7px}.subtitle{font-size:12px;color:#818494;margin-bottom:24px}.warning{font-size:9px;color:#8d6c30;background:#fbf6e9;border:1px solid #eee2c1;padding:10px;margin:20px 0 29px;letter-spacing:.4px}h2{font-size:15px;margin:24px 0 13px}p{font-size:13px;line-height:1.9}p.evidence{padding:17px;background:#fff9e7;border-left:3px solid #ccb273;line-height:1.95;margin:0}table{width:100%;border-collapse:collapse;margin-top:24px;font-size:12px}th,td{padding:13px 12px;text-align:left;border-bottom:1px solid #e3e5ed}th{background:#f4f4f9;color:#666c7e;font-weight:500}.caption{font-size:10px;color:#83899a}.empty-block{padding:50px 20px;margin-top:35px;border:1px dashed #dfe1ec;color:#9197a6;font-size:12px;text-align:center}footer{position:absolute;bottom:16mm;left:18mm;right:18mm;display:flex;justify-content:space-between;border-top:1px solid #e0e3ed;padding-top:13px;font-size:10px;color:#8b90a2}footer strong{font-weight:500}</style><body>${pages}</body></html>`);
    await page.pdf({ path: fileURLToPath(output), preferCSSPageSize: true, printBackground: true });
    await page.close();
    console.log(`${doc.id}: ${doc.page_count} pages, ${(await stat(output)).size} bytes, source page ${source?.page || "none"}`);
  }
} finally { await browser.close(); }
