# SundayTranslate

Skriver norsk tale som tekst på din egen mobil: [translate.sundaysuite.app](https://translate.sundaysuite.app).

Alt skjer på mobilen. Lyden lagres ikke og sendes ikke noe sted. Ord appen er usikker på, blir gule.

## Lisenser

Koden er under [MIT](LICENSE). Talegjenkjenningen er [tinyasr](https://github.com/dkaraush/tinyasr) (Apache 2.0, se
`public/tinyasr-LICENSE.txt`). `public/engine.js` og `public/helper.js` bygger på demoen derfra. Språkmodellen i
`public/m/norsk2-*.bin` er endret: verdien for å skrive ingenting er trukket ned med 2,0.
