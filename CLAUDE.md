# Goniec z Ostoi

Endless runner 3D w świecie Ostoi, na telefon w pionie. Pierwsza wersja: Borowa Głusza z leszym, od tyłu idzie zima.
Autor (Lolek) nie jest programistą: decyzje wyjaśniaj po polsku i zwięźle. Polecenia podawaj w składni Nushell. Push tylko za jego zgodą.

## Zasady
- `src/sim.ts` i `src/tuning.ts` nie importują Three.js. Cały bieg da się uruchomić w Node.
- Liczby balansu są tylko w `src/tuning.ts`. Po każdej zmianie `npm test`: bot sprawdza 60 tras i wypisuje, jak daleko dobiega gracz, który się myli.
- Bez walki i bez śmierci, tak jak w Ostoi. Zima dogania, goniec wraca się ogrzać.
- Czerwona wstążka zawsze wisi po dobrej stronie rozstaju. Nie wolno tego złamać, bo na tej regule opiera się leszy.
- Leszego nie rysujemy: widać tylko oczy i zieloną poświatę.

## Pliki
- `sim.ts` logika, `world.ts` widok, `props.ts` nowe bryły, `main.ts` ekrany i sterowanie.
- Reszta (`scenery`, `shade`, `sky`, `gfx`, `flora`, `items`, `fx`, `avatar`, `meshAvatar`, modele GLB) pochodzi z `fitness-gra`. Zmienione: przecinka na rozstaju (`uGap` w `shade.ts`), koniec drogi (`uEnd`), rozmiar obrazu w `gfx.ts`, wiatr w `sfx.ts`, lokacja `glusza`.
- Zakręt: obrót o 45°, podmiana odcinka w połowie, dokończenie obrotu (`World.frame`).

## Polecenia
`npm install`, `npm run dev`, `npm test`, `npm run build`. Adres z `?test` odsłania `window.__game`, `?q=0|1|2` wymusza jakość obrazu.

## Wystawianie
Każdy push na `main` przechodzi testy, buduje się i trafia na https://lolekst1.github.io/goniec/ (`.github/workflows/pages.yml`).
