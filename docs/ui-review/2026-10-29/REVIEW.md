# DocPilot AI — przegląd interfejsu, 29.10.2026

## Pięć problemów przed zmianą

1. **Czytelność:** wiele etykiet ma 9–11 px i niski kontrast. Wersje, statusy i informacja o demo są wizualnie zbyt słabe.
2. **Hierarchia:** duży nagłówek i dekoracja zajmują pierwszą część ekranu; odpowiedź i dokumenty przesuwają się daleko w dół.
3. **Rozdzielony kontekst:** biblioteka, pytanie i źródło nie są widoczne razem. Sprawdzenie odpowiedzi wymaga przewijania i modala.
4. **Niepełna prezentacja pracy:** podgląd źródła jest samym tekstem. Brak renderowania PDF, przechodzenia między stronami i ciągłego widoku historii pytań.
5. **Wąskie ekrany:** szeroka tabela ukrywa czynności poza ekranem; pozioma nawigacja mobilna ucina część pozycji.

Zrzuty przed zmianą wykonano z bieżącego builda: `before/desktop-home.png`, `before/desktop-answer.png`, `before/desktop-library.png` oraz odpowiedniki `mobile-*`.

## Kierunek

Neutralne tła, atramentowy tekst, jeden akcent indygo i bursztynowe zaznaczenie cytatu. Typografia robocza 13–15 px, kontrolki minimum 36–40 px, wyraźny fokus klawiatury. Widok pracy: biblioteka → pytania i odpowiedzi → podgląd źródła. Na małych ekranach źródło otwiera się jako dostępny panel dialogowy, a biblioteka jest listą kart.

Modyfikowana jest istniejąca aplikacja. Zachowane pozostają logowanie, organizacje, role, upload, archiwizacja, usuwanie, audyt, retencja i reguły RLS. Nie skonfigurowano `.env.local`; odpowiedzi demonstracyjne nadal nie są rzeczywistymi wywołaniami AI. Podgląd PDF ma renderować rzeczywiste bajty pliku, nie makietę strony. Publiczne pliki prezentacyjne zawierają wyłącznie dane syntetyczne.
