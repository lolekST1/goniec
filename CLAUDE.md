# Goniec z Ostoi

Endless runner 3D w świecie Ostoi, na telefon w pionie. Od tyłu idzie zima. Pięć tras: Wierzbnica (domowik, łatwa, dla najmłodszych), Borowa Głusza (leszy), Jezierzysko (wodnik), Złote Łany (południca), Kamieniec (wszystko naraz i toczące się głazy).
Autor (Lolek) nie jest programistą: decyzje wyjaśniaj po polsku i zwięźle. Polecenia podawaj w składni Nushell. Push tylko za jego zgodą.

## Zasady
- `src/sim.ts` i `src/tuning.ts` nie importują Three.js. Cały bieg da się uruchomić w Node.
- Liczby balansu są tylko w `src/tuning.ts`, a to, co różni trasy (cel, tempo, przeszkody, duchy, teksty), w `src/routes.ts`. Po każdej zmianie `npm test` (około minuty): bot sprawdza 60 przebiegów każdej trasy, a potem w 300 przebiegach liczy, jak często dobiega gracz, który się myli.
- Każda następna trasa jest trudniejsza od poprzedniej, a numer trasy to liczba jagód trudności w menu. Bot, który gubi 15% przeszkód, ma dobiegać w około 100, 65, 52, 40 i 28% prób (±5). Kolejność ma się zgadzać także wtedy, gdy co czwarty raz zwiedzie go leszy, bo bot zawsze wie, gdzie jest wstążka, a dziecko nie.
- Bez walki i bez śmierci, tak jak w Ostoi. Zima dogania, goniec wraca się ogrzać.
- Czerwona wstążka zawsze wisi po dobrej stronie rozstaju. Nie wolno tego złamać, bo na tej regule opiera się leszy.
- Duchów nie rysujemy: leszy to oczy i zielona poświata, wodnik światło pod wodą, południca wir światła na miedzy, domowik dwa bursztynowe oczka przy sakwie.
- Cień w strefie południcy zawsze coś rzuca: nad każdym stoją pochylone lipy (`shadeTree`).
- Domowik podbiera tylko jagody. Nie potyka i nie przybliża zimy.
- Podpowiedzi gestów pojawiają się raz, na początku. Nie wracają w trakcie gry.
- Meta stoi zawsze na prostej (`Segment.gate`), z pustą drogą przed bramą i za nią.
- Stroje (`SUITS` w `src/look.ts`) kupuje się za jagody. Zmieniają tylko wygląd i nie dają żadnej przewagi, a każdy pasuje na wszystkich czterech gońców. Oglądany, niekupiony strój nie może trafić do biegu: `start` zawsze ubiera gońca w `save.suit`.
- Zapis `goniec-save` musi wczytywać stare wersje bez utraty jagód, rekordów i otwartych tras. Nowe pola dostają wartości domyślne w `save` w `main.ts`.

## Pliki
- `bot.test.ts` bot i pomiar jednej trasy (każda w osobnym wątku), `sim.test.ts` reszta testów i progi trudności.
- `sim.ts` logika, `world.ts` widok, `props.ts` nowe bryły, `main.ts` ekrany i sterowanie.
- Reszta (`scenery`, `shade`, `sky`, `gfx`, `flora`, `items`, `fx`, `avatar`, `meshAvatar`, modele GLB) pochodzi z `fitness-gra`. Zmienione: przecinka na rozstaju (`uGap` w `shade.ts`), koniec drogi (`uEnd`), rozmiar obrazu w `gfx.ts`, ceny strojów w `look.ts`, peleryna przylegająca w ślizgu (`avatar.ts`), wiatr w `sfx.ts`, lokacja `glusza`.
- Zakręt: obrót o 45°, podmiana odcinka w połowie, dokończenie obrotu (`World.frame`).

## Polecenia
`npm install`, `npm run dev`, `npm test`, `npm run build`. Adres z `?test` odsłania `window.__game`, `?q=0|1|2` wymusza jakość obrazu, `?trasy` otwiera wszystkie trasy.

## Wystawianie
Każdy push na `main` przechodzi testy, buduje się i trafia na https://lolekst1.github.io/goniec/ (`.github/workflows/pages.yml`).
