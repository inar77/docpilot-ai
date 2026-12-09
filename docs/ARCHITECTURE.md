# Architektura prototypu

```mermaid
flowchart LR
    U[Przeglądarka] --> N[Next.js API + sesja Supabase]
    N --> R[PostgreSQL + RLS + pgvector]
    N --> S[Prywatny Supabase Storage]
    W[Worker Node: kolejka + retencja] --> R
    W --> S
    W --> E[Embeddingi API]
    N --> A[AI: odpowiedź + ocena cytatów]
```

## Granice dostępu

- Sesję weryfikuje `auth.getUser()`, a każda trasa danych sprawdza członkostwo. Upload, usuwanie, zmiana aktualności i audyt wymagają administratora. `organizationId` z klienta jest filtrem, nigdy dowodem uprawnienia.
- RLS działa dla organizacji, członkostwa, dokumentów, fragmentów i audytu. Klient nie może bezpośrednio modyfikować tabel, wstawiać embeddingów ani nadawać sobie roli. Złożony FK dokument/organizacja zapobiega indeksowi przypisanemu do innej firmy.
- Wyszukiwanie jest `SECURITY INVOKER`, więc nie omija RLS. Funkcje `SECURITY DEFINER` mają pusty `search_path`, jawne uprawnienia i sprawdzenie `auth.uid()`; operacje workera są tylko dla `service_role`.
- Bucket `documents` jest prywatny. Polityka odczytu wiąże dokładną ścieżkę z rekordem dokumentu i członkostwem. Zapis przez przeglądarkę nie ma polityki. Pliki pobierane są przez uwierzytelnione API jako załączniki, bez publicznych lub długotrwałych podpisanych URL.
- `SUPABASE_SERVICE_ROLE_KEY` i `OPENAI_API_KEY` są wyłącznie po stronie serwera/workera. Klient zna tylko publishable key. Mutujące endpointy sprawdzają `Origin` zgodny z `APP_ORIGIN`.
- Organizacja jest jednostką uprawnień: wszyscy jej członkowie widzą wszystkie jej dokumenty. ACL na pojedynczy dokument nie jest częścią tego MVP.

## Cykl dokumentu

`uploading → queued → indexing → ready` albo `error`. Stan `deleting` wyklucza fragmenty z RLS i plik z pobierania. Po skutecznym usunięciu Storage znika rekord dokumentu, a FK `ON DELETE CASCADE` usuwa indeks. Worker ponawia usunięcie przy awarii; częściowo przesłane rekordy wygasają po 15 minutach. Dzierżawa tokenem chroni przed zapisem po usunięciu oraz przed spóźnionym workerem.

Przesyłanie ma limit strumienia HTTP, rozmiaru pliku, rozszerzenia i sygnatury. Ekstraktor DOCX sprawdza rozmiary rozpakowanych elementów ZIP i odrzuca deklaracje DTD/encji. Parser PDF ma limit 300 stron. Łączny tekst jest ograniczony do 1,2 mln znaków i 1000 fragmentów. Nadal używaj izolowanego workera z limitami pamięci/CPU; parser nie jest piaskownicą bezpieczeństwa ani skanerem antywirusowym.

Każdy fragment zachowuje dokument, organizację, kolejność, stronę albo akapit. PDF używa numeru strony od 1 w pliku, nie nadrukowanej etykiety. DOCX nie ma wiarygodnej stałej paginacji; jawne i renderowane podziały stron nie są traktowane jako gwarantowana numeracja. Fragmenty nie przekraczają granicy strony.

## Odpowiedzi i wersje

1. API pobiera embedding pytania, wyszukuje maksymalnie 10 autoryzowanych fragmentów (próg podobieństwa 0,25; wymaga kalibracji w pilocie).
2. Wersje archiwalne są wyłączone domyślnie. Przyszła data obowiązywania i przekroczona retencja wykluczają źródło. Oznaczenie „aktualna” jest decyzją administratora, nie gwarancją poprawności merytorycznej.
3. Model otrzymuje dokumenty jako niezaufane dane, bez narzędzi, możliwości otwierania URL lub wykonania poleceń. Zwraca strukturę twierdzeń i cytatów.
4. Serwer sprawdza, czy każde ID należy do wyniku wyszukiwania i czy dosłowny cytat istnieje w źródle. Nazwy i numery stron pochodzą z bazy.
5. Osobne wywołanie modelu ocenia, czy cytaty wspierają wszystkie twierdzenia i czy ujawniono sprzeczności. Odmowa, niepełny wynik lub negatywna ocena oznacza brak potwierdzonej odpowiedzi.
6. Przed zwróceniem odpowiedzi API ponownie sprawdza dostęp do cytowanych fragmentów, niezmienność metadanych wersji i członkostwo. Klient wyświetla zwykły tekst React, bez wykonywania HTML ze źródeł.

Kontrola przez model jest dodatkową heurystyką, nie dowodem poprawności. Dwa wywołania tego samego modelu mogą popełniać podobne błędy. Detekcja sprzeczności obejmuje tylko wyszukane fragmenty, nie cały korpus. Instrukcje anty-prompt-injection redukują ryzyko, ale nie gwarantują odporności. Szczególnie oceniaj jednostki, negacje, modele urządzeń i niejawne przejścia między wersjami. Użytkownik zawsze otrzymuje komunikat, że wynik nie stanowi zatwierdzonej instrukcji serwisowej lub bezpieczeństwa.

## Retencja, audyt i limity

- `expires_at` jest ustalane podczas przesłania (domyślnie +90 dni). Zmiana `retention_days` organizacji przez operatora (30–365) dotyczy nowych plików. Stare rekordy wymagają osobnej, świadomej zmiany terminu.
- RLS i wyszukiwanie blokują wygasłe pliki niezależnie od tego, czy worker działa. Fizyczne usuwanie i czyszczenie logów wymagają workera.
- Audyt zachowuje organizację, identyfikator aktora/zasobu, rodzaj czynności i czas. Nie zapisuje treści pytania, odpowiedzi, fragmentów ani nazw plików. Retencja audytu to 90 dni. Nie jest to system niezmiennych logów WORM.
- Rozmowy są tylko w pamięci przeglądarki; nie trafiają do localStorage ani tabeli historii. Po usunięciu lub zmianie wersji interfejs czyści historię.
- Atomowe liczniki PostgreSQL: 60 pytań na użytkownika/godzinę, 1000 na organizację/dzień, 30 rezerwacji uploadu na organizację/godzinę. Upload ma dodatkowo blokadę organizacji podczas kontroli limitu 100 plików/250 MB.
- Retencję kopii zapasowych Supabase oraz logów/retencję dostawcy AI trzeba ustalić osobno. Usunięcie w aplikacji nie usuwa natychmiast kopii zapasowych lub plików pobranych wcześniej przez użytkowników.

## Utrzymanie

Nie monitorujemy treści dokumentów. Monitoruj liczbę zadań `error`, wiek najstarszego `queued`, działanie workera, błędy Storage oraz wydatki API. Dodawanie użytkowników na MVP: po ich rejestracji operator projektu wstawia do `public.memberships` parę `organization_id`/`user_id` z rolą `member`. Nigdy nie dodawaj polityki pozwalającej klientowi samodzielnie wstawiać członkostwo.
