import { test, expect } from "@playwright/test";
test("answers synthetic questions with a source and displays honest no-answer state", async ({ page }, info) => {
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message));
  await page.goto("/demo");
  await expect(page.getByRole("heading", { name: /Dokumentacja ma odpowiedzi/ })).toBeVisible();
  await expect(page.getByText("Tryb demonstracyjny", { exact: false }).first()).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-home.png`, fullPage: true });
  await page.getByLabel("Pytanie do dokumentacji").fill("Gdzie znajdę parametry rampy ACC/DEC?");
  await page.getByRole("button", { name: "Szukaj w dokumentach" }).click();
  await expect(page.getByRole("heading", { name: "Znaleziono w Twojej dokumentacji" })).toBeVisible();
  await page.getByRole("button", { name: "Sprawdź źródło i wersję" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Strona 111 w pliku PDF", { exact: true })).toBeVisible();
  await expect(page.locator(".source-full-text")).toContainText("MATERIAŁ FIKCYJNY");
  await page.getByRole("button", { name: "Zamknij okno" }).click();
  await page.screenshot({ path: `test-results/${info.project.name}-answer.png`, fullPage: true });
  await page.getByLabel("Pytanie do dokumentacji").fill("Jaki jest moment obrotowy urządzenia XYZ?");
  await page.getByRole("button", { name: "Szukaj w dokumentach" }).click();
  await expect(page.getByRole("heading", { name: "Brak wystarczającego potwierdzenia" })).toBeVisible();
  expect(errors).toEqual([]);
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
  expect((await request.post("/api/ask?organizationId=00000000-0000-4000-8000-000000000101", { headers: { Origin: "http://localhost:3100" }, data: { question: "Test" } })).status()).toBe(503);
});
