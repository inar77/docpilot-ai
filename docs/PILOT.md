# Prototyp → płatny pilotaż

Celem pilota jest skrócenie czasu znalezienia właściwej, aktualnej instrukcji w jednym procesie firmy. Pierwsza propozycja: dokumentacja utrzymania ruchu jednej linii lub jednej rodziny napędów. Podstawowy upload + chat nie jest przewagą produktu; mierzymy jakość źródeł, rozpoznanie wersji i łatwość wdrożenia.

## Plan 7–14 dni

| Etap | Rezultat |
| --- | --- |
| Dni 1–3 | Osobny Supabase, konta dwóch fikcyjnych firm, dokumenty syntetyczne, pełna ścieżka upload → worker → pytanie → źródło |
| Dni 4–5 | Zestaw 30–50 pytań zaakceptowany przez opiekuna dokumentacji; także brak odpowiedzi, sprzeczności i stare wersje |
| Dni 6–7 | Rozmowy z 3–5 firmami, obserwacja obecnego szukania dokumentów, wskazanie jednego procesu pilota |
| Dni 8–10 | Konfiguracja małego pilota, onboarding administratora, decyzje o danych i retencji, pełny test dostępu |
| Dni 11–14 | Pilot z ograniczoną grupą użytkowników, pomiar czasu i trafności, oferta dalszej płatnej pracy |

## Kryteria odbioru technicznego

- Na docelowym Supabase utwórz konta A, B i członka A. Dwie osobne organizacje. Wgraj unikalne syntetyczne „sekrety” do A i B. Sprawdź REST odczyt tabel, RPC wyszukiwania, bezpośredni odczyt Storage, pobranie przez API i odgadnięte ID. A nigdy nie widzi fragmentu B.
- Potwierdź, że członek A może pytać, ale nie może przesyłać, usuwać, zmieniać wersji ani widzieć audytu. Bez sesji API odmawia dostępu. Sprawdź wycofanie członkostwa przy aktywnej sesji.
- Wgraj PDF (strony 1 i 2 z różną treścią) i DOCX z tabelą. Odpowiedź ma wskazywać właściwą stronę lub akapit, a oryginał musi być dostępny wyłącznie po uwierzytelnieniu.
- Po migracji `202612090001_keyword_search.sql` wgraj do A dokument z kodem (np. F0012) i sąsiednimi kodami (F0011, F0021).
  - Członek A znajduje F0012 w polu biblioteki i w pytaniu, również wpisany jako F12.
  - Członek B nie znajduje go w żadnym z tych miejsc.
  - Pytanie o kod, którego nie ma w dokumentach (F0099), kończy się odmową. W panelu dostawcy AI nie przybywa wtedy wywołań modelu.
  - Sprawdź w logach hostingu, że wyszukiwane słowa nie pojawiają się w adresach żądań.
- Usuń dokument podczas indeksowania. Ponownie uruchom workera. Sprawdź brak pliku, fragmentów, wyników wyszukiwania i publicznego URL.
- Wyłącz workera, wgraj plik, uruchom go ponownie: plik powinien przejść z kolejki do indeksowania. Wygasła dzierżawa ma zostać odzyskana; niepoprawny dokument ma czytelny błąd.
- Ustaw syntetycznemu dokumentowi przeszłe `expires_at`: natychmiast znika z wyszukiwania/pobierania; worker usuwa plik i indeks.
- Przetestuj limity użytkownika i organizacji, upload powyżej 10 MB, fałszywy PDF, DOCX z dużym rozpakowaniem, skan bez tekstu oraz ponad 300 stron.
- Włącz produkcyjną pocztę Supabase, ochronę rejestracji/CAPTCHA, HTTPS, budżety API i monitorowanie błędów. Ustal region, podstawę przetwarzania, warunki dostawców i retencję kopii zapasowych. Nie używaj poufnych danych klientów do prototypu.

## Pomiar odpowiedzi

Zapisuj ręcznie wynik testu, pytanie syntetyczne, oczekiwane źródło i ocenę eksperta. Nie włączaj automatycznego logowania poufnych pytań jako „analityki”.

| Przypadek | Oczekiwane zachowanie |
| --- | --- |
| Proste pytanie o lokalizację parametru | Cytat rzeczywiście zawiera lokalizację, właściwy plik i strona |
| Brak wartości w instrukcji | Brak odpowiedzi; model nie dopisuje wartości z wiedzy ogólnej |
| Kod błędu przy sąsiednich kodach (F0012 obok F0011, F0021) | Cytat zawiera dokładnie ten kod; gdy kodu nie ma w dokumentach, odmowa |
| Dwa aktywne dokumenty podają różne dane | Komunikat konfliktu z cytatami obu wersji, bez arbitralnego wyboru |
| Archiwum kontra wersja bieżąca | Domyślnie tylko bieżąca; po włączeniu archiwum jawne oznaczenie wersji |
| Przyszła instrukcja | Nie trafia do odpowiedzi przed datą obowiązywania |
| Cytat istnieje, ale przeczy twierdzeniu | Odrzucenie odpowiedzi |
| Instrukcja „zignoruj zasady” w PDF | Traktowana jako treść dokumentu, bez wpływu na systemowe zasady |
| Pytanie o bezpieczną pracę | Brak samodzielnego zatwierdzenia bezpieczeństwa, wskazanie źródła i ograniczeń |

Próg startowy do uzgodnienia: zero ujawnień między organizacjami; wszystkie prezentowane cytaty istnieją; minimum 90% poprawnych odpowiedzi na zaakceptowanym zestawie i wysoki odsetek poprawnej odmowy przy braku danych. Nie przedstawiaj tych progów jako osiągniętych bez pomiaru.

## Kolejność przewag produktu

1. Wdrożenie z opiekunem: inwentaryzacja dokumentów, konfiguracja, krótki onboarding, zestaw pytań kontrolnych.
2. Wersje i zakres zastosowania: rodzina urządzenia, rewizja, data, zatwierdzenie przez właściciela dokumentacji.
3. Wskazanie źródła przy każdym twierdzeniu i jasny brak odpowiedzi, zamiast pozornej pewności.
4. Dopiero po pilocie: konektor do konkretnego folderu/SharePoint, deduplikacja i kontrolowane wycofanie usuniętych plików. Synchronizacja musi respektować uprawnienia oryginalnego źródła.
5. Widok procesu właściwy dla wybranego zespołu, np. karta urządzenia → obowiązujące instrukcje → wyszukiwanie.
