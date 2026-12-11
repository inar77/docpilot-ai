import { test, expect, type Page } from "@playwright/test";
// Wide screens show the source next to the conversation; narrow screens and the library open it as a dialog.
const preview = (page: Page) => page.getByRole("complementary", { name: "Podgląd źródła" }).or(page.getByRole("dialog", { name: "Podgląd źródła" }));
const ask = async (page: Page, question: string) => {
  await page.getByLabel("Pytanie do dokumentacji").fill(question);
  await page.getByRole("button", { name: "Szukaj w dokumentach" }).click();
};

test("finds a code in the text of synthetic documents without AI, opens the found page and refuses honestly", async ({ page }, info) => {
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const api: string[] = []; page.on("request", r => { if (new URL(r.url()).pathname.startsWith("/api/")) api.push(r.url()); });
  await page.goto("/demo");
  await expect(page.getByRole("heading", { level: 1, name: "Asystent wiedzy" })).toBeAttached();
  await expect(page.getByRole("heading", { name: "Zapytaj o dokumentację" })).toBeVisible();
  await expect(page.getByText("Tryb demonstracyjny", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Demo: wyszukiwanie w treści przykładowych plików, bez AI")).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-home.png`, fullPage: true });
  // Typed without leading zeros: the manual says F0012, and its neighbours F0011 and F0021 must not win.
  await ask(page, "Co oznacza błąd F12?");
  await expect(page.getByRole("heading", { name: "Znaleziono w treści dokumentów" })).toBeVisible();
  const first = page.locator(".keyword-result").first();
  await expect(first).toContainText("Instrukcja_DEMO-S100.pdf");
  await expect(first).toContainText("s. 138");
  await expect(first.locator("mark").first()).toHaveText("F0012");
  await expect(page.locator(".keyword-result mark", { hasText: /F00(11|21)/ })).toHaveCount(0);
  await first.click();
  await expect(preview(page).getByText("Znaleziony fragment", { exact: true })).toBeVisible();
  await expect(preview(page).locator("blockquote mark").first()).toHaveText("F0012");
  await expect(preview(page).getByText("Strona 138 w oryginalnym pliku")).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-answer.png`, fullPage: true });
  await preview(page).getByRole("button", { name: "Zamknij podgląd źródła" }).click();
  await ask(page, "Co oznacza błąd F0099?");
  await expect(page.getByText("W aktualnych dokumentach nie ma kodu „F0099”.", { exact: false })).toBeVisible();
  await ask(page, "Jaki jest moment obrotowy urządzenia XYZ?");
  await expect(page.getByRole("heading", { name: "Brak wystarczającego potwierdzenia" })).toHaveCount(2);
  expect(api).toEqual([]);
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("searches file names and document text in the library and the side panel", async ({ page }, info) => {
  const api: string[] = []; page.on("request", r => { if (new URL(r.url()).pathname.startsWith("/api/")) api.push(r.url()); });
  await page.goto("/demo");
  if (info.project.name === "mobile") await page.getByRole("button", { name: /^Biblioteka/ }).click();
  await page.getByLabel("Szukaj w bibliotece bocznej").fill("P1120");
  await expect(page.locator(".rail-hit mark", { hasText: "P1120" }).first()).toBeVisible();
  await page.getByRole("button", { name: /^Dokumenty/ }).click();
  const filter = page.getByLabel("Filtruj dokumenty");
  await filter.fill("P1120");
  await expect(page.locator(".library-search-status")).toContainText("Słowa lub kody występują w treści");
  const hit = page.locator(".content-hit").first();
  await expect(hit.locator("mark").first()).toHaveText("P1120");
  await hit.click();
  await expect(preview(page).getByText("Znaleziony fragment", { exact: true })).toBeVisible();
  await expect(preview(page).locator("blockquote mark").first()).toHaveText("P1120");
  await page.screenshot({ path: `test-results/${info.project.name}-library-search.png`, fullPage: true });
  await preview(page).getByRole("button", { name: "Zamknij podgląd źródła" }).click();
  await filter.fill("F0099");
  await expect(page.locator(".library-search-status")).toContainText("Brak: F0099.");
  await expect(page.getByRole("heading", { name: "Nie znaleziono dokumentów" })).toBeVisible();
  expect(api).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("filters, archives and removes demo documents without server mutations", async ({ page }, info) => {
  let mutations = 0; page.on("request", r => { if (r.url().includes("/api/") && r.method() !== "GET") mutations++; });
  await page.goto("/demo");
  await page.getByRole("button", { name: /^Dokumenty/ }).click();
  await page.getByLabel("Filtruj dokumenty").fill("Lista_przegladow");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByLabel("Filtruj dokumenty").fill("");
  await page.getByRole("button", { name: "Archiwizuj Instrukcja_DEMO-S100.pdf", exact: true }).click();
  await page.getByRole("button", { name: "Archiwalne", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.getByRole("button", { name: "Usuń Instrukcja_DEMO-S100.pdf", exact: true }).click();
  await page.getByRole("button", { name: "Usuń dokument i indeks" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "Dodaj dokument", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("fikcyjnych przykładach");
  await page.getByRole("button", { name: "Zamknij okno" }).click();
  await page.screenshot({ path: `test-results/${info.project.name}-library.png`, fullPage: true });
  expect(mutations).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("shows configuration state and denies unauthenticated APIs and cross-origin writes", async ({ page, request }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Witaj ponownie" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Zaloguj się", exact: true })).toBeDisabled();
  expect((await request.get("/api/workspace")).status()).toBe(503);
  expect((await request.post("/api/organizations", { headers: { Origin: "https://attacker.invalid" }, data: { name: "Forbidden" } })).status()).toBe(403);
  expect((await request.post("/api/ask?organizationId=00000000-0000-4000-8000-000000000101", { headers: { Origin: "http://localhost:3200" }, data: { question: "Test" } })).status()).toBe(503);
});
