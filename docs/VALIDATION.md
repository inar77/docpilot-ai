# Weryfikacja — 23 października 2026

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
