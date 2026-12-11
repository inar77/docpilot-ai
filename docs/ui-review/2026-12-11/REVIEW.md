# DocPilot AI — drugi przegląd wyglądu, 11.12.2026

## Co jeszcze wyglądało szablonowo

Po pierwszym przeglądzie (`../2026-12-09`) interfejs był uporządkowany, ale wciąż przypominał setki aplikacji SaaS:

1. **Kolor i krój jak wszędzie.** Akcent indygo (`#4f46e5`) i Inter to domyślne wybory wielu narzędzi. Nic nie wiązało wyglądu z dokumentacją maszyn ani z pracą służb utrzymania ruchu.
2. **Ozdobniki z szablonu.** Każdy nagłówek panelu miał ikonę, każdy przycisk i link strzałkę „→”, metadane łączyła kropka „·” („v2.1 · 156 stron”, „PDF lub DOCX · maksymalnie 10 MB”). Ponadto przykładowe pytania wyglądały jak cztery jednakowe karty z ikonami w kwadracikach, a etykieta „ZNALEZIONY FRAGMENT” była pisana wersalikami.
3. **Pusty trzeci panel.** Przed pierwszym pytaniem „Podgląd źródła” zajmował jedną trzecią szerokości tylko po to, by powiedzieć „Tu otworzysz źródło”.
4. **Zieleń w każdym wierszu.** „Gotowy” i „Aktualna” były zielone przy każdym dokumencie, więc wyjątki (indeksowanie, błąd, wersja archiwalna) ginęły w tłumie.
5. **Brak znaku.** Logo było ikoną pliku z biblioteki ikon na fioletowym kwadracie.

## Kierunek

Papier i tusz dla zespołów utrzymania ruchu. Białe arkusze na szarym blacie, grafitowy tekst (`#1C242D`), stalowe szarości, jeden niebieski do działań (`#0F4C8A`). Najgłośniejszy element jest jeden: żółty zakreślacz (`#FFD43B`) na znalezionych słowach, tak jak technik zaznacza fragment w wydrukowanej instrukcji. Strona i wersja zawsze występują razem, na małej tabliczce, jak w tabliczce rysunkowej.

Krój to IBM Plex Sans (licencja SIL OFL, `src/app/fonts/OFL.txt`), zaprojektowany dla środowiska technicznego. Tytuły i etykiety mają zwężoną szerokość (85%) i grubość 600, tekst główny normalną szerokość. Font jest dołączony do aplikacji: dwa niezmienione pliki zmiennego kroju, łaciński i łaciński rozszerzony (polskie znaki), razem około 110 KB, bez zapytań do zewnętrznych serwisów. Inter został usunięty.

Zmienia się wygląd, nie działanie. Wyszukiwanie, API, migracje, reguły RLS, logowanie i role są bez zmian. Demo dalej nie wysyła zapytań do `/api/` i jest oznaczone w nagłówku, przy pytaniu, w wyniku i w podglądzie pliku.

## Co się zmieniło

- **Zakreślacz.** Znalezione słowa wyglądają jak pociągnięcie markerem: lekko nierówne końce, jaśniejsze tam, gdzie pisak się unosi. Sąsiednie znalezione słowa dostają jedno pociągnięcie („Parametry rampy ACC/DEC”). Tym samym kolorem są zaznaczone słowa w podsumowaniu nad wynikami.
- **Tabliczka strony i wersji.** W wyniku: „s. 138 | v2.1”, a dla wersji archiwalnej dodatkowo „archiwalna” na bursztynowo. W podglądzie źródła: „v2.1 | aktualna” z zielonym punktem. DOCX zamiast strony pokazuje akapit, bez wymyślonych numerów stron.
- **Otwarte źródło.** Wynik, którego strona jest otwarta w podglądzie, ma niebieską ramkę z zakładką na lewej krawędzi, tak jak aktywna pozycja w menu.
- **Układ asystenta.** Do pierwszego wyniku są dwa panele. Podgląd źródła pojawia się jako trzeci panel dopiero wtedy, gdy jest co pokazać, a po zamknięciu znika. Rozmowa i pole pytania mają najwyżej 760 px szerokości, więc wiersze tekstu nie rozciągają się na cały ekran.
- **Powitanie.** Lista czterech przykładowych pytań z rodzajem pytania po lewej („Kod błędu”, „Parametr”, „Procedura”, „Schemat”) zamiast kart z ikonami.
- **Pasek boczny i znak.** Pasek leży na szarym tle; aktywna pozycja to biała kartka z niebieską zakładką na krawędzi, jak przekładka w grubej instrukcji. Nowy znak to strona z jednym wierszem zakreślonym na żółto; ten sam rysunek jest ikoną karty przeglądarki i awatarem odpowiedzi.
- **Mniej ozdobników.** Bez strzałek w przyciskach i linkach, bez ikon przy nagłówkach paneli, bez wersalików. Metadane oddzielają cienkie pionowe kreski, a teksty są pełnymi zdaniami: „Wyszukiwanie w treści, bez AI”, „2 fragmenty dosłownie z plików”, „PDF lub DOCX, do 10 MB”, „60 na godzinę na użytkownika, 1000 dziennie na firmę”. Przycisk wysyłania ma ikonę lupy i napis „Szukaj”; przycisk pobierania DOCX ma ikonę pobierania.
- **Stany.** „Gotowy” i „Aktualna” to spokojny szary tekst z zielonym znakiem. Kolorowe plakietki mają tylko stany wymagające uwagi: w kolejce, indeksowanie, błąd, usuwanie. Wersja archiwalna jest bursztynowa.
- **Logowanie.** Pełny niebieski panel jak okładka instrukcji, z przykładowym wynikiem z demo na białej kartce: ta sama tabliczka „s. 138 | v2.1” i ten sam zakreślony kod F0012.
- **Kontrast.** Drobny tekst ma co najmniej 4,5:1: szary opis `#5A6570` 5,95:1 na bieli, bursztyn `#9C5E00` 4,87:1 na jasnożółtym tle. Najjaśniejsza szarość `#8D969E` została tylko dla ikon i wyłączonych przycisków.

## Sprawdzenie

- `npm run typecheck`, `npm test` (80/80), `npm run build`, `npm run test:browser` (8/8: komputer i telefon). Test przeglądarkowy szuka etykiety „Znaleziony fragment” zamiast „ZNALEZIONY FRAGMENT”.
- Zrzuty po zmianie: `after/desktop-*.png` i `after/mobile-*.png` z `npm run ui:capture -- after 2026-12-11`. Stan przed zmianą to zrzuty po poprzednim przeglądzie: `../2026-12-09/after/`. Zestawienie wyniku ze źródłem i biblioteki: `compare-desktop.png`.
- Obejrzane szerokości 1440, 1280, 1024, 800 i 390 px oraz widoki: start, wynik ze źródłem, kod błędu, dokumenty z wyszukiwaniem w treści, aktywność, organizacja, pomoc, dodawanie i usuwanie dokumentu, logowanie. Bez błędów w konsoli i bez poziomego przewijania strony.
- Okładki portfolio odtworzone: `docs/portfolio/cover.png` i `docs/portfolio/cover-assistant.png`.
- Nie sprawdzano Safari ani Firefoksa; testy i zrzuty używają Chromium.
