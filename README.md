# DocPilot AI

Osobny prototyp SaaS do przeszukiwania dokumentacji technicznej. Projekt jest niezależny od NAVIG: ma własny katalog, zależności, bazę i konfigurację.

## Uruchomienie demonstracji

Node.js 22.18+ (zalecana aktualna poprawka Node 22), npm.

```powershell
cd C:\Users\Admin\docpilot-ai
npm ci
npm run dev
```

Otwórz **http://localhost:3200/demo**. Demo nie wymaga kluczy i nie wywołuje AI. Przeszukuje słowo po słowie treść jawnie fikcyjnych dokumentów. Rozpoznaje kody błędów, parametry i numery części: `F12` znajdzie `F0012`, ale nie `F0021`. Radzi sobie z polską odmianą i pisownią bez polskich znaków. Pokazuje dosłowne fragmenty z zaznaczonymi słowami i otwiera PDF na znalezionej stronie. Niczego nie streszcza. Pole wyszukiwania w bibliotece sprawdza nazwy i treść plików. Demo pozwala też sprawdzić archiwizację i usuwanie przykładów. Stan demo znika po przeładowaniu. Nie można przesyłać do niego własnych plików.

## Uruchomienie rzeczywistego RAG

1. Utwórz **oddzielny projekt Supabase**, najlepiej w regionie odpowiednim dla firmy. Nie używaj projektu/bazy NAVIG.
2. W Supabase SQL Editor uruchom po kolei migracje z `supabase/migrations/`:
   - `202610230001_docpilot.sql` tworzy pgvector, organizacje, role, dokumenty, fragmenty, polityki RLS, prywatny bucket i funkcje kolejki;
   - `202612090001_keyword_search.sql` dodaje wyszukiwanie dosłowne: `unaccent`, indeks pełnotekstowy i indeks kodów fragmentów, funkcję `keyword_chunks` oraz limit wyszukiwania w treści.

   Indeksy drugiej migracji to kolumny generowane. Istniejące fragmenty dostaną je bez ponownego indeksowania plików.
3. Skopiuj `.env.example` do `.env.local`. Uzupełnij URL Supabase, publishable key, service role key i klucz OpenAI. Sekrety wpisuj lokalnie lub w menedżerze sekretów hostingu, nie w czacie.
4. W Supabase Auth ustaw Site URL `http://localhost:3200` i redirect URL `http://localhost:3200/auth/callback`. Włącz rejestrację e-mail/hasło oraz potwierdzanie adresu. `APP_ORIGIN` musi zgadzać się z adresem otwieranym w przeglądarce.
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
| Wyszukiwanie | Hybrydowe. Po znaczeniu: pgvector. Dosłownie: indeks pełnotekstowy i indeks kodów (F0012, P1120, numery części). Obie listy łączy RRF, a fragmenty z dokładnym kodem z pytania idą pierwsze. RLS: tylko organizacja użytkownika, domyślnie aktualne wersje |
| Wyszukiwanie w treści | Pole w bibliotece przeszukuje nazwy plików i treść wszystkich gotowych wersji. Pokazuje zaznaczone fragmenty ze stroną lub akapitem, bez AI (`POST /api/search`) |
| Odpowiedź | Polskie twierdzenia z dosłownymi cytatami, kontrola istnienia cytatu i dodatkowa ocena ugruntowania przez model |
| Brak odpowiedzi / konflikt | Osobne stany. Przy nieudanej walidacji odpowiedź nie jest prezentowana jako potwierdzona. Pytanie o kod, którego nie ma w żadnym dokumencie, kończy się odmową bez wywołania modelu |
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
- Testy bazy obejmują też wyszukiwanie dosłowne. Dla tych samych zapytań PostgreSQL zwraca co najmniej te fragmenty, które silnik w TypeScript uznaje za trafienia. RLS, archiwum i limity obowiązują także w `keyword_chunks`.
- Testy wyszukiwania słów kluczowych (`tests/keyword-search.test.ts`, `tests/demo.test.ts`) sprawdzają:
  - kody z zerami i bez zer oraz sąsiednie kody;
  - odmianę i pisownię bez polskich znaków;
  - czy fragmenty i cytaty są dosłownymi wycinkami tekstu.
  
  Test spójności porównuje tekst przykładowych PDF i DOCX z `public/demo-documents` z tekstem, który przeszukuje demo. Pliki odtworzysz poleceniem `npm run samples:preview`.
- Testy hybrydy i tras (`tests/hybrid.test.ts`, `tests/routes.test.ts`) sprawdzają łączenie wyników wektorowych i dosłownych. Sprawdzają też, jak `/api/ask` i `/api/search` korzystają z bazy i modelu, na atrapach Supabase i dostawcy AI. Nie zastępują próby na prawdziwym Supabase.
- Testy ekstrakcji tworzą syntetyczne PDF/DOCX, sprawdzają numery stron, brak OCR, uszkodzone/niepoprawne pliki i limity rozpakowania.
- Testy cytatów odrzucają wymyślone cytaty i obce identyfikatory; kontrolują zachowanie po negatywnej ocenie semantycznej. Nie są pomiarem jakości rzeczywistego modelu.
- Testy przeglądarkowe korzystają z lokalnego Chrome, a w razie jego braku z Chromium Playwright (`npx playwright install chromium`). Obejmują:
  - wyszukiwanie kodu w treści: F12 → F0012 na s. 138, z podglądem PDF na tej stronie;
  - wyszukiwanie w bibliotece i w panelu bocznym;
  - brak odpowiedzi;
  - układ mobilny;
  - archiwizację i usuwanie;
  - ochronę API bez konfiguracji.
  
  Sprawdzają też, że demo nie wysyła żądań do API.
- `npm run eval:live` uruchamia płatne wywołania modelu na **syntetycznych** przypadkach: poprawna odpowiedź, brak danych, sprzeczność, stara wersja, prompt injection. Wymaga `.env.local` i dostępu do API. Wynik modelu jest niedeterministyczny; wyniki pilotowe oceniaj także ręcznie z właścicielem dokumentacji.

## Wdrożenie

Frontend/API wymagają hostingu Next.js z Node, a worker osobnego, stale działającego procesu Node (np. kontener z ograniczeniami CPU/RAM). `npm run build` + `npm run start` uruchamia serwer na loopback:3200; dla kontenera skonfiguruj `next start --hostname 0.0.0.0 --port 3000` za HTTPS reverse proxy. Nie wystawiaj serwera developerskiego publicznie. Parser dokumentów działa w workerze, poza procesem serwera webowego.

Upload przechodzi przez API: ustaw limit body na co najmniej 11 MB i limit czasu na generowanie odpowiedzi do 180 sekund albo obniż limit pliku do ograniczeń hostingu. Nie każdy hosting serverless obsługuje takie limity; to trzeba sprawdzić przed wyborem planu. Worker ma heartbeat dzierżawy, maksymalnie 3 próby oraz odzyskiwanie zadań po 10 minutach. Błędy trwałe wymagają poprawienia i ponownego przesłania pliku.

Przed pilotem wykonaj `docs/PILOT.md`, w szczególności pełną próbę dwóch organizacji w **docelowym Supabase**, rzeczywiste wywołania AI, test usuwania z Storage, konfigurację poczty/CAPTCHA i warunków przetwarzania. Ten repozytorium dostarcza prototyp; nie dowodzi gotowości produkcyjnej bez tych sprawdzeń.

Dokumentacja: [architektura i bezpieczeństwo](docs/ARCHITECTURE.md), [plan pilotażu](docs/PILOT.md), [wyniki lokalnej weryfikacji](docs/VALIDATION.md).

Interfejs używa fontu Inter dołączonego do aplikacji (`src/app/fonts`, licencja SIL OFL 1.1), więc wygląda tak samo na Windowsie, macOS i na zrzutach. Przeglądy wyglądu ze zrzutami przed i po zmianie są w `docs/ui-review/`; ostatni: [9.12.2026](docs/ui-review/2026-12-09/REVIEW.md).

Okładka portfolio: `docs/portfolio/cover.png` (biblioteka) i `docs/portfolio/cover-assistant.png` (odpowiedź z podglądem PDF). Ramkę z tytułem zawiera `docs/portfolio/cover-header.png`. Po zmianach interfejsu uruchom aplikację i odtwórz okładki poleceniami `npm run portfolio:cover` oraz `npm run portfolio:cover -- assistant`.

Wykorzystane specyfikacje: [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs), [Supabase Storage RLS](https://supabase.com/docs/guides/storage/security/access-control), [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [PGlite pgvector](https://pglite.dev/extensions/).
