# Rejestr rozstrzygnięć

data | decyzja | uzasadnienie | jak cofnąć
--- | --- | --- | ---
2026-12-29 | Bot w testach losuje generatorem z gry (`rng`), a nie własnym | Stary był źle zasiany i bot przesypiał pierwszą przeszkodę w każdym biegu | `play` w `src/bot.test.ts`
2026-12-29 | Głusza celuje w górę widełek (68%), a leszy pojawia się rzadziej (0,25 zamiast 0,4) | Dziecko myli się u leszego, bot nie; z błędami co czwarty rozstaj Głusza ma 60% i nadal jest łatwiejsza od Jezierzyska | liczby Głuszy w `src/routes.ts`
2026-12-29 | Liczba jagód trudności to numer trasy, bez osobnego pola | Kolejności pilnuje `npm test`, więc osobna liczba mogłaby się tylko rozjechać | `paintMenu` w `src/main.ts`
