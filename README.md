# DocPilot AI

Osobny prototyp SaaS do przeszukiwania dokumentacji technicznej. Projekt jest niezależny od NAVIG: ma własny katalog, zależności, bazę i konfigurację.

## Uruchomienie demonstracji

Node.js 22.18+ (zalecana aktualna poprawka Node 22), npm.

```powershell
cd C:\Users\Admin\docpilot-ai
npm ci
npm run dev
```

Otwórz **http://localhost:3100/demo**. Demo nie wymaga kluczy, nie wywołuje AI i działa na jawnie fikcyjnych dokumentach. Pozwala sprawdzić pytania, cytaty, bibliotekę, archiwizację i usuwanie przykładów. Stan demo znika po przeładowaniu. Nie można przesyłać do niego własnych plików.

## Uruchomienie rzeczywistego RAG

1. Utwórz **oddzielny projekt Supabase**, najlepiej w regionie odpowiednim dla firmy. Nie używaj projektu/bazy NAVIG.
2. W Supabase SQL Editor uruchom `supabase/migrations/202610230001_docpilot.sql`. Migracja tworzy pgvector, organizacje, role, dokumenty, fragmenty, polityki RLS, prywatny bucket i funkcje kolejki.
3. Skopiuj `.env.example` do `.env.local`. Uzupełnij URL Supabase, publishable key, service role key i klucz OpenAI. Sekrety wpisuj lokalnie lub w menedżerze sekretów hostingu, nie w czacie.
4. W Supabase Auth ustaw Site URL `http://localhost:3100` i redirect URL `http://localhost:3100/auth/callback`. Włącz rejestrację e-mail/hasło oraz potwierdzanie adresu. `APP_ORIGIN` musi zgadzać się z adresem otwieranym w przeglądarce.
5. Uruchom `npm run dev`. W drugim terminalu uruchom `npm run worker`. Worker jest wymagany do indeksowania, retencji i ponawiania usuwania.
6. Na `/login` utwórz konto, potwierdź e-mail, utwórz organizację. Administrator może przesyłać i usuwać dokumenty. Użytkownik z rolą `member` może wyszukiwać i pobierać źródła.
7. Prześlij syntetyczny PDF z warstwą tekstową albo DOCX z katalogu `examples/` (odtworzysz je poleceniem `npm run samples`). Poczekaj na status „Gotowy”. Zadaj pytanie i porównaj cytat z oryginałem.

Pole `OPENAI_CHAT_MODEL` jest konfigurowalne; domyślnie `gpt-4.1-mini`. Integracja używa Responses API ze Structured Outputs i `store: false`. Embeddingi: `text-embedding-3-small`, 1536 wymiarów. Zmiana modelu embeddingów wymaga ponownego indeksowania wszystkich dokumentów; nie mieszaj przestrzeni wektorowych. `store: false` nie oznacza automatycznie zerowej retencji u dostawcy; przed pilotem sprawdź warunki konta i przetwarzania.

## Zakres tej wersji

| Funkcja | Implementacja |
| --- | --- |
| Konta i organizacje | Supabase Auth, SSR, administrator i członek, atomowe utworzenie organizacji |
| Dokumenty | PDF/DOCX do 10 MB, prywatny bucket, kontrola typu pliku, kolejka indeksowania |
| Ekstrakcja | PDF z numerem strony w pliku; DOCX z akapitem, bez wymyślonej paginacji |
| Wyszukiwanie | pgvector i RLS, tylko organizacja użytkownika, aktualne wersje domyślnie |
| Odpowiedź | Polskie twierdzenia z dosłownymi cytatami, kontrola istnienia cytatu i dodatkowa ocena ugruntowania przez model |
| Brak odpowiedzi / konflikt | Osobne stany; przy nieudanej walidacji odpowiedź nie jest prezentowana jako potwierdzona |
| Wersje | Rodzina dokumentu, wersja, data obowiązywania, ręczna archiwizacja; przyszłe daty wyłączone z wyszukiwania |
| Administracja | Dokumenty, status indeksowania, archiwizacja, usuwanie, audyt |
| Retencja | Dokumenty domyślnie 90 dni od przesłania, audyt 90 dni; worker sprząta pliki i indeks |

Nie ma jeszcze: OCR, konektorów folderów/SharePoint/Drive, automatycznego rozpoznawania kolejności wersji, panelu zaproszeń, płatności ani certyfikacji instrukcji bezpieczeństwa. Tabele, rysunki i wielokolumnowe PDF mogą wymagać lepszego parsera. DOCX: tekst akapitów i tabel; przypisy, nagłówki, rysunki i skomplikowane formatowanie wymagają osobnego sprawdzenia. Archiwizacja jest jawna: przesłanie nowszej wersji nie usuwa automatycznie starej.

## Testy

```powershell
npm run typecheck
npm test
npm run build
npm run test:browser
```

- Testy bazy uruchamiają **rzeczywisty PostgreSQL w PGlite + pgvector**, tę samą migrację oraz emulację schematów Supabase Auth/Storage. Sprawdzają izolację organizacji, wektorowe wyszukiwanie, dostęp do metadanych Storage, odmowę eskalacji ról, limity, wersje, retencję i wyścig usuwania z indeksowaniem. Nie zastępują testu usług GoTrue, PostgREST i Storage na docelowym Supabase.
- Testy ekstrakcji tworzą syntetyczne PDF/DOCX, sprawdzają numery stron, brak OCR, uszkodzone/niepoprawne pliki i limity rozpakowania.
- Testy cytatów odrzucają wymyślone cytaty i obce identyfikatory; kontrolują zachowanie po negatywnej ocenie semantycznej. Nie są pomiarem jakości rzeczywistego modelu.
- Testy przeglądarkowe korzystają z lokalnego Chrome, a w razie jego braku z Chromium Playwright (`npx playwright install chromium`). Obejmują demo, mobilny układ, brak odpowiedzi, źródła, archiwizację, usuwanie i ochronę API bez konfiguracji.
- `npm run eval:live` uruchamia płatne wywołania modelu na **syntetycznych** przypadkach: poprawna odpowiedź, brak danych, sprzeczność, stara wersja, prompt injection. Wymaga `.env.local` i dostępu do API. Wynik modelu jest niedeterministyczny; wyniki pilotowe oceniaj także ręcznie z właścicielem dokumentacji.

## Wdrożenie

Frontend/API wymagają hostingu Next.js z Node, a worker osobnego, stale działającego procesu Node (np. kontener z ograniczeniami CPU/RAM). `npm run build` + `npm run start` uruchamia serwer na loopback:3100; dla kontenera skonfiguruj `next start --hostname 0.0.0.0 --port 3000` za HTTPS reverse proxy. Nie wystawiaj serwera developerskiego publicznie. Parser dokumentów działa w workerze, poza procesem serwera webowego.

Upload przechodzi przez API: ustaw limit body na co najmniej 11 MB i limit czasu na generowanie odpowiedzi do 180 sekund albo obniż limit pliku do ograniczeń hostingu. Nie każdy hosting serverless obsługuje takie limity; to trzeba sprawdzić przed wyborem planu. Worker ma heartbeat dzierżawy, maksymalnie 3 próby oraz odzyskiwanie zadań po 10 minutach. Błędy trwałe wymagają poprawienia i ponownego przesłania pliku.

Przed pilotem wykonaj `docs/PILOT.md`, w szczególności pełną próbę dwóch organizacji w **docelowym Supabase**, rzeczywiste wywołania AI, test usuwania z Storage, konfigurację poczty/CAPTCHA i warunków przetwarzania. Ten repozytorium dostarcza prototyp; nie dowodzi gotowości produkcyjnej bez tych sprawdzeń.

Dokumentacja: [architektura i bezpieczeństwo](docs/ARCHITECTURE.md), [plan pilotażu](docs/PILOT.md), [wyniki lokalnej weryfikacji](docs/VALIDATION.md).

Wykorzystane specyfikacje: [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs), [Supabase Storage RLS](https://supabase.com/docs/guides/storage/security/access-control), [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [PGlite pgvector](https://pglite.dev/extensions/).
