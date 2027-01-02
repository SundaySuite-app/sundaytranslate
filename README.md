# SundayTranslate

Skriver norsk tale som tekst på din egen mobil, på norsk eller oversatt til engelsk, ukrainsk, polsk, spansk, arabisk eller persisk: [translate.sundaysuite.app](https://translate.sundaysuite.app).

Trykk «Lytt», gi lov til mikrofonen, og vent mens språket hentes første gang. Stopper mikrofonen underveis, sier siden fra.

Alt skjer på mobilen. Lyden lagres ikke, og verken lyd eller tekst sendes noe sted. Ord appen er usikker på, blir gule. Bibelsteder som blir nevnt, skrives kort («Josva 1,1–9») og samles i en liste til slutt.

## Kjøre lokalt

Node 22 eller nyere. `npm ci`, `npm run sprak` (språkfilene, første gang), `npm run dev` og åpne http://localhost:3140.
`npm run check` kjører testene.

## Lisenser

Koden er under [MIT](LICENSE). Talegjenkjenningen er [tinyasr](https://github.com/dkaraush/tinyasr) (Apache 2.0, se
`public/tinyasr-LICENSE.txt`). `public/engine.js` og `public/helper.js` bygger på demoen derfra. Språkmodellen i
`public/m/norsk2-*.bin` er endret: verdien for å skrive ingenting er trukket ned med 2,0.

Oversettelsen er [Firefox Translations](https://github.com/mozilla/translations) (MPL 2.0, se `public/o/MPL-2.0.txt`).
Motoren i `public/o/` er uendret. Språkfilene hentes fra Mozilla med `npm run sprak`.
