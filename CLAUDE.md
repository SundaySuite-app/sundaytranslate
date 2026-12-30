# CLAUDE.md — SundayTranslate

Norsk tale blir til tekst på din egen mobil, på `translate.sundaysuite.app`. Ingen økter, ingen innlogging, ingen server:
tinyasr kjører i nettleseren, og lyden forlater aldri mobilen. Oversettelse til andre språk kommer først når lyttingen holder mål.

Den gamle appen (tolk, assistert lytting, økter) er erstattet. Siste versjon av den er commit `6869d7d`. Se `docs/DECISIONS.md` ADR-002.

## Filer

- `public/index.html`, `public/app.js` — skjermene, mikrofonen, teksten og lagring på mobilen.
- `public/engine.js` — kjører i en worker. Tre lesninger av samme lyd: A (beam 4, hele setninger) er den ferdige teksten,
  B (beam 1) er kontroll, og ord der A og B er uenige blir gule. S er den foreløpige teksten.
- `public/helper.js` — tråder, fra tinyasr.
- `public/m/` — tinyasr sine egne wasm-filer uendret, og den justerte norske modellen delt i to (Cloudflare tillater 25 MiB per fil).
- `worker.js` — bare `/api/health` og videresending av gamle lenker.
- `verktoy/lag-modell.py` lager modellfilene. `verktoy/motor.mjs` kjører motoren på en wav-fil uten nettleser.
- `supabase/migrations/` — hører til den gamle appen. Tabellene finnes fortsatt; ikke slett dem uten beskjed fra eier.

## Regler

- Endres modellen, må filnavnene, `CACHE` og `MODEL_BYTES` i `app.js` endres også, ellers bruker mobilene den gamle.
- `_headers` må ha COOP/COEP, ellers får motoren bare én tråd.
- Brukertekst er norsk og enkel. Lyd skal aldri lagres eller sendes.
- Repoet er offentlig: legg ikke opptak eller avskrifter av virkelige taler her.

## Kjøre, teste, publisere

```
npm run dev            # http://localhost:3140
npm run check
npm run deploy:prove   # prøveadressen
npm run deploy         # den ekte siden
```

Uten mikrofon: `prove.start()` og `prove.feed(Float32Array 16 kHz)` i konsollen går samme vei som lyd fra mikrofonen.
Rett etter publisering kan enkelte filer svare 404 i omtrent et minutt.
Mikrofon og skjermlås må testes på en ekte iPhone.
