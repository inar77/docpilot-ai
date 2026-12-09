# DocPilot AI — przegląd wyglądu, 9.12.2026

## Dlaczego interfejs wyglądał tanio

1. **Rozmyta paleta.** Biel na bieli, cienkie linie wokół wszystkiego, kilka odcieni naraz (lawendowy, kremowy, brzoskwiniowy, zielony). Wyłączony przycisk wysyłania był jasnofioletowy, więc wyglądał na zepsuty, a nie na nieaktywny.
2. **Za mały tekst.** Wiele etykiet miało 8–11 px, do tego dużo napisów wersalikami z rozstrzeleniem („PRZESTRZEŃ ROBOCZA”, „DOKUMENTY ORGANIZACJI”). Font Inter nie był dołączony, więc na Windowsie strona używała Segoe UI i wyglądała inaczej niż na zrzutach.
3. **Hasła reklamowe w narzędziu.** „Od pytania do właściwego źródła.”, „Mniej szukania. Więcej pewności.”, „Odpowiedź to początek. Źródło daje kontekst.”, „Wiedza, która pracuje.”, karta „Wiedza pod kontrolą”. W programie do pracy zajmowały miejsce i odciągały uwagę od dokumentów.
4. **Nadmiar warstw u góry.** Pasek nagłówka, baner demo i duży wstęp z tytułem spychały pracę w dół. Przy wysokości 900 px powitanie w rozmowie było ucięte u góry, bo okno przewijało się do końca także wtedy, gdy rozmowa była pusta.
5. **Niedopracowane szczegóły.** Karta organizacji na trzy linie z uciętą nazwą „Zakład demons…”, niejasne „03” w nagłówku panelu, ozdobne iskierki, cztery jednakowe kafle statystyk z wyblakłymi ikonami, płaski lawendowy panel logowania. Na telefonie zakładki „Biblioteka / Rozmowa” zaczynały się dopiero około 355 px od góry ekranu.

Zrzuty przed zmianą: `before/desktop-*.png` i `before/mobile-*.png` (strona startowa, odpowiedź z podglądem źródła, biblioteka, logowanie). Zestawienie odpowiedzi i biblioteki przed i po zmianie: `compare-desktop.png`.

## Kierunek

Jedna neutralna skala szarości, jeden akcent indygo (`#4f46e5`) i jeden kolor zaznaczenia znalezionych słów. Tekst co najmniej 12 px, treść 13–14 px, cyfry tabelaryczne w liczbach i numerach stron. Wersaliki zostały tylko w etykiecie „ZNALEZIONY FRAGMENT”. Inter jest dołączony do aplikacji (`src/app/fonts`, licencja SIL OFL w `OFL.txt`): wycinek łaciński z polskimi znakami, około 110 KB, bez zapytań do zewnętrznych serwisów.

Zmienia się wygląd, nie działanie. Logowanie, organizacje, role, przesyłanie, archiwizacja, usuwanie, audyt, retencja i reguły RLS zostały bez zmian. Demo dalej nie wysyła zapytań do `/api/`, a jego tryb jest oznaczony w nagłówku każdego widoku, przy pytaniu, w wyniku i w podglądzie pliku.

## Co się zmieniło

- **Pasek boczny.** Znak marki w kolorze akcentu, karta organizacji z inicjałami i nazwą w jednej linii, aktywna pozycja jako biała karta. Zniknęła karta „Wiedza pod kontrolą”. Na tablecie (700–899 px) zostają same ikony z podpowiedziami.
- **Nagłówek.** Ścieżka „organizacja › widok”, bursztynowa plakietka „Tryb demonstracyjny” z opisem „Fikcyjne dokumenty · wyszukiwanie w treści, bez AI” i przycisk logowania. Osobny baner demo zastąpiła ta plakietka, więc ubyła jedna warstwa.
- **Asystent.** Bez wstępu z hasłem; tytuł widoku jest w nagłówku, a czytnik ekranu dostaje nagłówek „Asystent wiedzy”. Trzy panele wypełniają wysokość okna. Powitanie jest wyśrodkowane, ale przy braku miejsca zaczyna się od góry. Nowe pytanie i odpowiedź pokazują się od początku, a nie od końca. Karty z przykładami pokazują dokładne pytanie, które wyślą.
- **Wyniki.** Białe karty z numerem, plikiem, stroną i wersją; znalezione słowa zaznaczone jednym kolorem, ten sam kolor mają etykiety słów nad wynikami. Wyłączony przycisk „Szukaj” jest szary.
- **Biblioteka boczna.** Ikony plików z kolorową etykietą PDF/DOCX. Oznaczona jest tylko wersja archiwalna; aktualność jest domyślna. Liczba stron ma poprawną odmianę: „24 strony”, „142 strony”.
- **Podgląd źródła.** Bez „03” i bez hasła. Pusty panel mówi, co się w nim pojawi. Fragment z zaznaczeniami nad stroną PDF, strona na szarym tle z cieniem.
- **Dokumenty.** Jeden pasek liczb zamiast czterech kafli, z paskiem zajętego miejsca. Przełącznik „Wszystkie / Aktualne / Archiwalne” jako segmenty, pole wyszukiwania z ikoną. Wersja i jej stan w jednej linii, rozmiary z przecinkiem dziesiętnym („2,5 MB”). Na telefonie każdy dokument to zwarta karta z czynnościami w jednym rzędzie.
- **Logowanie.** Ciemny panel z przykładowym wynikiem z demo: to samo pytanie, ten sam fikcyjny plik, ta sama strona 138 i treść. Formularz bez wersalików nad tytułem.
- **Okna i komunikaty.** Jednolite okna dialogowe, numerowane kroki w pomocy (wcześniej numery były ukryte), ciemny komunikat po akcji.
- **Telefon.** Nad zakładkami „Biblioteka / Rozmowa” jest 175 px zamiast około 355 px: znak, cztery zakładki nawigacji i plakietka demo z logowaniem.

## Sprawdzenie

- `npm run typecheck`, `npm test` (80/80), `npm run build`, `npm run test:browser` (8/8: komputer i telefon). Test przeglądarkowy sprawdza teraz nagłówek „Asystent wiedzy” i powitanie „Zapytaj o dokumentację” zamiast usuniętego hasła.
- Zrzuty po zmianie: `after/desktop-*.png` i `after/mobile-*.png` z `npm run ui:capture -- after 2026-12-09`. Skrypt otwiera teraz źródło w obu fazach i dodaje stronę logowania, więc zestawy przed i po pokazują te same stany.
- Obejrzane dodatkowo szerokości 1440, 1280, 1024, 800 i 390 px oraz stany: brak wyniku, pomoc, dodawanie i usuwanie dokumentu, komunikat po archiwizacji, pusta lista. Bez poziomego przewijania strony.
- Okładki portfolio odtworzone: `docs/portfolio/cover.png` i `docs/portfolio/cover-assistant.png`.
