# Weryfikacja

## 11 grudnia 2026 — drugi przegląd wyglądu

Środowisko: kontener Linux w chmurze, Node 22.23, Next.js 16.4.3, Chromium z Playwright. Zmieniły się style, znak, font (IBM Plex Sans zamiast Inter) i teksty interfejsu. Logika wyszukiwania, API, migracje i reguły RLS są bez zmian. Opis zmian i zrzuty: [`docs/ui-review/2026-12-11`](ui-review/2026-12-11/REVIEW.md).

| Sprawdzenie | Wynik |
| --- | --- |
| `npm run typecheck` | Zakończone bez błędów |
| `npm test` | 80/80 testów w 8 zestawach |
| `npm run build` | Build produkcyjny zakończony bez błędów; oba pliki fontu dołączone z `src/app/fonts` bez pobierania z sieci |
| `npm run test:browser` | 8/8 testów: desktop i mobilny Chromium; demo bez zapytań do `/api/`, bez błędów w konsoli i bez poziomego przewijania |
| Ocena wyglądu | Zrzuty 1440, 1280, 1024, 800 i 390 px: start, wynik ze źródłem, kod błędu, dokumenty z wyszukiwaniem w treści, aktywność, organizacja, pomoc, dodawanie i usuwanie dokumentu, logowanie |
| Kontrast | Drobny tekst co najmniej 4,5:1 (wyliczone ze wzoru WCAG dla kolorów z `globals.css`) |

Nie sprawdzano wyglądu w Safari ani Firefoksie. Nie było też nowych prób na prawdziwym Supabase ani z kluczem OpenAI.

## 9 grudnia 2026 — nowy wygląd

Środowisko jak niżej. Zmieniły się style, układ i teksty interfejsu; logika wyszukiwania, API, migracje i reguły RLS są bez zmian. Opis zmian i zrzuty przed/po: [`docs/ui-review/2026-12-09`](ui-review/2026-12-09/REVIEW.md).

| Sprawdzenie | Wynik |
| --- | --- |
| `npm run typecheck` | Zakończone bez błędów |
| `npm test` | 80/80 testów w 8 zestawach |
| `npm run build` | Build produkcyjny zakończony bez błędów, font dołączony z `src/app/fonts` bez pobierania z sieci |
| `npm run test:browser` | 8/8 testów: desktop i mobilny Chromium; demo bez zapytań do `/api/`, bez błędów w konsoli i bez poziomego przewijania |
| Ocena wyglądu | Zrzuty 1440, 1280, 1024, 800 i 390 px: start, odpowiedź z podglądem PDF, biblioteka z wyszukiwaniem w treści, aktywność, organizacja, logowanie, okna dialogowe, brak wyniku, pusta lista |

Nie sprawdzano wyglądu w Safari ani Firefoksie; testy przeglądarkowe używają Chromium.

## 9 grudnia 2026 — wyszukiwanie w treści i hybryda

Środowisko: kontener Linux w chmurze, Node 22.23, Next.js 16.4.3, Chrome z Playwright. Pliki NAVIG nie były zmieniane.

| Sprawdzenie | Wynik |
| --- | --- |
| `npm run typecheck` | Zakończone bez błędów |
| `npm test` | 80/80 testów w 8 zestawach, w tym PostgreSQL w PGlite |
| `npm run build` | Build produkcyjny zakończony bez błędów |
| `npm run test:browser` | 8/8 testów: desktop i mobilny Chromium |
| `npm run samples:preview` | Przykładowe PDF i DOCX w `public/demo-documents` odtworzone z tekstu, który przeszukuje demo |
| Ocena wyglądu | Sprawdzono zrzuty odpowiedzi, podglądu PDF na znalezionej stronie, panelu bocznego i biblioteki na komputerze i telefonie. Brak poziomego przepełnienia strony i błędów w konsoli |
| Wskaźnik Next.js w `npm run dev` | „No issues”. Jedyny znacznik to „1 Insight”: komunikat Next.js o znanej podatności w wersji 16.4.3. To komunikat o wersji, nie błąd aplikacji |

Co sprawdzono lokalnie:

- **Migracja w PostgreSQL.** Obie migracje wykonano na PGlite z pgvector i unaccent:
  - `docpilot_fold` i klucze kodów;
  - zgodność zbioru kandydatów z silnikiem dla 30 zapytań;
  - RLS i archiwum w `keyword_chunks`;
  - limit `consume_search_limit` i odmowę dla osoby spoza organizacji.
- **Silnik i demo.** Testy jednostkowe obejmują:
  - kody z zerami i bez zer oraz sąsiednie kody;
  - odmianę i pisownię bez polskich znaków;
  - wybór cytatów i odmowy dla brakujących kodów.
  
  Osobny test porównuje tekst przykładowych PDF/DOCX z tekstem, który przeszukuje demo.
- **Hybryda i trasy.** Testy sprawdzają łączenie list oraz to, jak `/api/ask` i `/api/search` korzystają z bazy i modelu, na atrapach Supabase i dostawcy AI:
  - argumenty RPC;
  - odmowę bez wywołania modelu dla nieistniejącego kodu;
  - kontrolę `Origin` i członkostwa.

Czego nie sprawdzono: nadal nie skonfigurowano projektu Supabase ani klucza OpenAI. Migracji nie uruchomiono na prawdziwym Supabase, gdzie `unaccent` trafia do schematu `extensions`. Nie zmierzono trafności hybrydy na rzeczywistej dokumentacji ani nie uruchomiono `npm run eval:live`. Wagi rankingu i próg podobieństwa wymagają kalibracji w pilocie (`docs/PILOT.md`).

## 23 października 2026 — pierwsza wersja

Środowisko: Windows, Node 22.18, Next.js 16.4.3, lokalny Chrome. Projekt w osobnym katalogu `C:\Users\Admin\docpilot-ai`; pliki NAVIG nie były edytowane.

| Sprawdzenie | Wynik |
| --- | --- |
| `npm run typecheck` | Zakończone bez błędów |
| `npm test` | 34/34 testy, 4 zestawy |
| `npm run build` | Build produkcyjny zakończony bez błędów |
| `npm run test:browser` | 6/6 testów: desktop + mobilny Chromium |
| `npm run samples` | Utworzono 4 syntetyczne PDF i 1 DOCX |
| Ocena wyglądu | Sprawdzono zrzuty biblioteki, strony głównej i odpowiedzi; brak poziomego przepełnienia strony na telefonie |

Testy bazy wykonały oryginalną migrację na PGlite z rzeczywistym pgvector. Sprawdzono odczyty i wyszukiwanie pomiędzy dwiema organizacjami, RLS metadanych Storage, uprawnienia administratora/członka, odmowę bezpośrednich mutacji, wycofanie członkostwa, limity, wygasanie, archiwalne/przyszłe wersje, kaskadowe usuwanie i dzierżawy workera.

Testy generowania wykorzystują kontrolowane odpowiedzi dostawcy, a nie rzeczywiste wywołania AI. Potwierdzają wiązanie cytatów, odrzucanie nieistniejących źródeł, obowiązkową ocenę semantyczną i odrzucanie odpowiedzi po jej negatywnym wyniku. Nie mierzą trafności modelu na dokumentacji firmowej.

W pierwszym przebiegu przeglądarkowym jeden test desktopowy przekroczył 45 sekund podczas równoległych lokalnych prac; pięć pozostałych przeszło. Powtórzony pełny zestaw na końcowym buildzie przeszedł 6/6, bez podnoszenia limitu ani wyłączania testu.

Nie skonfigurowano projektu Supabase ani klucza OpenAI. Nie wykonano rzeczywistych prób e-mail/Auth, HTTP Storage/PostgREST, indeksowania z API ani ewaluacji modelu. Nie opublikowano aplikacji. Pełny test integracji przed pilotem: `docs/PILOT.md`. Ewaluacja modelu na syntetycznych danych: `npm run eval:live` po konfiguracji `.env.local`.
