# Architektura prototypu

```mermaid
flowchart LR
    U[Przeglądarka] --> N[Next.js API + sesja Supabase]
    N --> R[PostgreSQL + RLS + pgvector + indeks słów i kodów]
    N --> S[Prywatny Supabase Storage]
    W[Worker Node: kolejka + retencja] --> R
    W --> S
    W --> E[Embeddingi API]
    N --> A[AI: odpowiedź + ocena cytatów]
```

## Granice dostępu

- Sesję weryfikuje `auth.getUser()`, a każda trasa danych sprawdza członkostwo. Upload, usuwanie, zmiana aktualności i audyt wymagają administratora. `organizationId` z klienta jest filtrem, nigdy dowodem uprawnienia.
- RLS działa dla organizacji, członkostwa, dokumentów, fragmentów i audytu. Klient nie może bezpośrednio modyfikować tabel, wstawiać embeddingów ani nadawać sobie roli. Złożony FK dokument/organizacja zapobiega indeksowi przypisanemu do innej firmy.
- Wyszukiwanie po znaczeniu (`match_chunks`) i dosłowne (`keyword_chunks`) działa jako `SECURITY INVOKER`, więc nie omija RLS. Funkcje `SECURITY DEFINER` mają pusty `search_path`, jawne uprawnienia i sprawdzenie `auth.uid()`; operacje workera są tylko dla `service_role`.
- Bucket `documents` jest prywatny. Polityka odczytu wiąże dokładną ścieżkę z rekordem dokumentu i członkostwem. Zapis przez przeglądarkę nie ma polityki. Pliki pobierane są przez uwierzytelnione API jako załączniki, bez publicznych lub długotrwałych podpisanych URL.
- `SUPABASE_SERVICE_ROLE_KEY` i `OPENAI_API_KEY` są wyłącznie po stronie serwera/workera. Klient zna tylko publishable key. Mutujące endpointy sprawdzają `Origin` zgodny z `APP_ORIGIN`.
- Organizacja jest jednostką uprawnień: wszyscy jej członkowie widzą wszystkie jej dokumenty. ACL na pojedynczy dokument nie jest częścią tego MVP.

## Cykl dokumentu

`uploading → queued → indexing → ready` albo `error`. Stan `deleting` wyklucza fragmenty z RLS i plik z pobierania. Po skutecznym usunięciu Storage znika rekord dokumentu, a FK `ON DELETE CASCADE` usuwa indeks. Worker ponawia usunięcie przy awarii; częściowo przesłane rekordy wygasają po 15 minutach. Dzierżawa tokenem chroni przed zapisem po usunięciu oraz przed spóźnionym workerem.

Przesyłanie ma limit strumienia HTTP, rozmiaru pliku, rozszerzenia i sygnatury. Ekstraktor DOCX sprawdza rozmiary rozpakowanych elementów ZIP i odrzuca deklaracje DTD/encji. Parser PDF ma limit 300 stron. Łączny tekst jest ograniczony do 1,2 mln znaków i 1000 fragmentów. Nadal używaj izolowanego workera z limitami pamięci/CPU; parser nie jest piaskownicą bezpieczeństwa ani skanerem antywirusowym.

Każdy fragment zachowuje dokument, organizację, kolejność, stronę albo akapit. PDF używa numeru strony od 1 w pliku, nie nadrukowanej etykiety. DOCX nie ma wiarygodnej stałej paginacji; jawne i renderowane podziały stron nie są traktowane jako gwarantowana numeracja. Fragmenty nie przekraczają granicy strony.

## Odpowiedzi i wersje

1. API szuka równolegle na dwa sposoby, oba przez RLS:
   - po znaczeniu: embedding pytania i pgvector, próg podobieństwa 0,25 do kalibracji w pilocie;
   - dosłownie: `keyword_chunks`, opisane niżej.

   Wyniki łączy reciprocal rank fusion. Fragmenty z dokładnym kodem z pytania idą pierwsze, a model dostaje najwyżej 10 fragmentów. Gdy żadnego kodu z pytania nie ma w dokumentach, API odmawia bez wywołania modelu.
2. Wersje archiwalne są wyłączone domyślnie. Przyszła data obowiązywania i przekroczona retencja wykluczają źródło. Oznaczenie „aktualna” jest decyzją administratora, nie gwarancją poprawności merytorycznej.
3. Model otrzymuje dokumenty jako niezaufane dane, bez narzędzi, możliwości otwierania URL lub wykonania poleceń. Zwraca strukturę twierdzeń i cytatów.
4. Serwer sprawdza, czy każde ID należy do wyniku wyszukiwania i czy dosłowny cytat istnieje w źródle. Nazwy i numery stron pochodzą z bazy.
5. Osobne wywołanie modelu ocenia, czy cytaty wspierają wszystkie twierdzenia i czy ujawniono sprzeczności. Odmowa, niepełny wynik lub negatywna ocena oznacza brak potwierdzonej odpowiedzi.
6. Przed zwróceniem odpowiedzi API ponownie sprawdza dostęp do cytowanych fragmentów, niezmienność metadanych wersji i członkostwo. Klient wyświetla zwykły tekst React, bez wykonywania HTML ze źródeł.

Kontrola przez model jest dodatkową heurystyką, nie dowodem poprawności. Dwa wywołania tego samego modelu mogą popełniać podobne błędy. Detekcja sprzeczności obejmuje tylko wyszukane fragmenty, nie cały korpus. Instrukcje anty-prompt-injection redukują ryzyko, ale nie gwarantują odporności. Szczególnie oceniaj jednostki, negacje, modele urządzeń i niejawne przejścia między wersjami. Użytkownik zawsze otrzymuje komunikat, że wynik nie stanowi zatwierdzonej instrukcji serwisowej lub bezpieczeństwa.

## Wyszukiwanie słów kluczowych i kodów

W automatyce słowo kluczowe to często kod: błąd F0012, parametr P1120, numer części 6SL3210-1PE21-8UL0. Wyszukiwanie po znaczeniu je gubi. Wektor pytania o F0099 leży blisko opisów F0012 i F0021, więc samo podobieństwo może podsunąć opis innego kodu. Dlatego obok wektorów działa wyszukiwanie dosłowne.

- **Silnik** (`src/lib/keyword-search.ts`) to czysty TypeScript bez zależności. Ten sam kod działa w demo w przeglądarce i na serwerze, gdzie porządkuje kandydatów z bazy.
  - Zapytanie dzieli się na kody, liczby i słowa. Oznaczenia z cyframi zostają w całości (6SL3210-1PE21-8UL0, X1:3). Połączenia słów (ACC/DEC) dają dwa słowa i premię za frazę.
  - Tekst jest porównywany bez wielkich liter i polskich znaków, a słowa po lekkim ujednoliceniu polskich końcówek.
  - W kodzie zera wiodące nie mają znaczenia: `F12` = `F0012`. Inne cyfry tak: `F0012` ≠ `F0021`.
- **Ranking** to BM25 (k1 = 1,2, b = 0,75).
  - Kody i liczby ważą więcej niż słowa. Kody i dłuższe liczby słabiej zależą od długości fragmentu.
  - Kod na początku wiersza liczy się potrójnie, bo tak wyglądają definicje w tabelach kodów.
  - Wynik maleje, gdy fragment zawiera tylko część pytania.
  - Fragment do pokazania i cytat są dosłownymi wycinkami tekstu, wybieranymi w obrębie akapitu.
- **Baza** ma dwie kolumny generowane w `chunks`, obie z indeksami GIN:
  - `search_tsv`: `to_tsvector('simple', …)` na tekście po `docpilot_fold`, czyli bez wielkich liter, polskich znaków i interpunkcji;
  - `search_keys`: znormalizowane klucze kodów.
  
  `keyword_chunks` zwraca fragmenty z którymkolwiek słowem lub kodem pytania, najpierw te z kodem. Filtry są te same co w `match_chunks`. Test bazy sprawdza, że ten zbiór zawiera wszystkie trafienia silnika. Ranking i fragmenty liczy już TypeScript.
- **Biblioteka**: `POST /api/search` przeszukuje wszystkie gotowe wersje, łącznie z archiwalnymi, i oznacza je w wynikach. Wymaga członkostwa, zgodnego `Origin` i zapytania o długości 2–200 znaków. Zwraca dokumenty, których fragment pokrywa co najmniej 60% wagi zapytania. Jeśli zapytanie zawiera kody obecne w bibliotece, fragment musi też zawierać co najmniej jeden z nich. Dla każdego dokumentu zwraca dwa najlepsze fragmenty i liczbę pozostałych. Kody, których nie ma w żadnym dokumencie, wracają osobno, np. „Brak: F0099”. Zapytanie jest w treści żądania, nie w adresie, więc nie trafia do logów dostępu. Nie zapisuje go też audyt.
- **Przybliżenie:** IDF liczy się w zbiorze kandydatów pytania (do 200 dla odpowiedzi, do 300 dla biblioteki), a nie w całym korpusie. Do porządkowania wyników jednego pytania to wystarcza, ale wyniki różnych pytań nie są porównywalne. Przy bardzo częstym słowie bez kodu dokument spoza limitu kandydatów może nie pojawić się w bibliotece. Wyszukiwanie po znaczeniu w odpowiedziach tego limitu nie ma.

## Retencja, audyt i limity

- `expires_at` jest ustalane podczas przesłania (domyślnie +90 dni). Zmiana `retention_days` organizacji przez operatora (30–365) dotyczy nowych plików. Stare rekordy wymagają osobnej, świadomej zmiany terminu.
- RLS i wyszukiwanie blokują wygasłe pliki niezależnie od tego, czy worker działa. Fizyczne usuwanie i czyszczenie logów wymagają workera.
- Audyt zachowuje organizację, identyfikator aktora/zasobu, rodzaj czynności i czas. Nie zapisuje treści pytania, odpowiedzi, fragmentów ani nazw plików. Retencja audytu to 90 dni. Nie jest to system niezmiennych logów WORM.
- Rozmowy są tylko w pamięci przeglądarki; nie trafiają do localStorage ani tabeli historii. Po usunięciu lub zmianie wersji interfejs czyści historię.
- Atomowe liczniki PostgreSQL:
  - 60 pytań na użytkownika na godzinę i 1000 na organizację na dzień;
  - 600 wyszukiwań w treści na użytkownika na godzinę i 20 000 na organizację na dzień, bo biblioteka szuka podczas pisania;
  - 30 rezerwacji uploadu na organizację na godzinę. Upload ma dodatkowo blokadę organizacji podczas kontroli limitu 100 plików/250 MB.
- Retencję kopii zapasowych Supabase oraz logów/retencję dostawcy AI trzeba ustalić osobno. Usunięcie w aplikacji nie usuwa natychmiast kopii zapasowych lub plików pobranych wcześniej przez użytkowników.

## Utrzymanie

Nie monitorujemy treści dokumentów. Monitoruj liczbę zadań `error`, wiek najstarszego `queued`, działanie workera, błędy Storage oraz wydatki API. Dodawanie użytkowników na MVP: po ich rejestracji operator projektu wstawia do `public.memberships` parę `organization_id`/`user_id` z rolą `member`. Nigdy nie dodawaj polityki pozwalającej klientowi samodzielnie wstawiać członkostwo.
