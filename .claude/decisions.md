# Rejestr rozstrzygnięć

data | decyzja | uzasadnienie | jak cofnąć
--- | --- | --- | ---
2026-12-29 | Bot w testach losuje generatorem z gry (`rng`), a nie własnym | Stary był źle zasiany i bot przesypiał pierwszą przeszkodę w każdym biegu | `play` w `src/bot.test.ts`
2026-12-29 | Głusza celuje w górę widełek (68%), a leszy pojawia się rzadziej (0,25 zamiast 0,4) | Dziecko myli się u leszego, bot nie; z błędami co czwarty rozstaj Głusza ma 60% i nadal jest łatwiejsza od Jezierzyska | liczby Głuszy w `src/routes.ts`
2026-12-29 | Liczba jagód trudności to numer trasy, bez osobnego pola | Kolejności pilnuje `npm test`, więc osobna liczba mogłaby się tylko rozjechać | `paintMenu` w `src/main.ts`
2026-12-29 | Ceny strojów zostają: 150, 300, 500, 800, 1200 | Bot gubiący 25% przeszkód ma na pierwszy strój po 2 biegach, a na wszystkie po około 33 | `price` w `src/look.ts`
2026-12-29 | „Kup” od razu zakłada strój | Goniec stoi już w nim na ekranie, więc drugie kliknięcie tylko by myliło | `useSuit` w `src/main.ts`
2026-12-29 | Przy strojach goniec kołysze się na boki | Z przodu nie widać peleryny | parametr `sway` w `World.menu`
