# BLUFF Multiplayer

## Starta lokalt
1. Installera Node.js (LTS) från https://nodejs.org/
2. Packa upp projektet.
3. Öppna terminalen i projektmappen.
4. Kör `npm install`
5. Kör `npm start`
6. Öppna `http://localhost:3000`

## Spela med vänner via internet
För att länken ska fungera för kompisar på andra nätverk måste projektet publiceras på en Node.js-host som stöder WebSockets (t.ex. Render eller Railway). Publicera hela projektmappen och använd startkommandot `npm start`. Därefter kan du dela webbplatsens adress med `?room=RUMSKOD` sist.

## Regler i denna första version
- 2–6 spelare.
- En vanlig kortlek, 52 kort.
- Rankordning: 2, 3, 4 ... 10, knekt, dam, kung, ess.
- Spelaren på tur lägger ett eller flera kort med baksidan upp och påstår att de är aktuell rank.
- Nästa spelare kan syna eller låta spelet gå vidare.
- Vid korrekt påstående tar den som synade högen; vid bluff tar den som lade korten högen.
- Den som först blir av med alla kort efter att spelet fortsätter vinner.

Detta är en första spelbar prototyp. För en publik lansering bör servern kompletteras med återanslutning, bättre hantering av spelare som lämnar och ytterligare validering av spelregler.
