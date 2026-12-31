# CLAUDE.md — SundayTranslate

Norsk tale blir til tekst på din egen mobil, på `translate.sundaysuite.app`. Ingen økter, ingen innlogging, ingen server:
tinyasr kjører i nettleseren, og Firefox sin oversettermotor (Bergamot) oversetter der. Verken lyd eller tekst forlater mobilen.

Den gamle appen (tolk, assistert lytting, økter) er erstattet. Siste versjon av den er commit `6869d7d`. Se `docs/DECISIONS.md` ADR-002.

## Filer

- `public/index.html`, `public/app.js` — skjermene, mikrofonen, teksten og lagring på mobilen.
- `public/engine.js` — kjører i en worker. Tre lesninger av samme lyd: A (beam 4, hele setninger) er den ferdige teksten,
  B (beam 2, med ordliste) er kontroll: ord der A og B er uenige blir gule, og A låner kirkeord fra B. S er den foreløpige teksten.
- `public/bibel.js` — ordlisten (høyst 32 ord) og reglene som kjenner igjen bibelsteder. Se ADR-004 før listen endres.
- `public/helper.js` — tråder, fra tinyasr.
- `public/oversett.js` — egen worker: norsk → engelsk → valgt språk. Har noen få ordbytter (`SWAPS`) for ord modellen bommer på.
- `public/o/` — Bergamot uendret fra Firefox, og én fil per språkpar. Språkfilene er ikke i git: `npm run sprak` henter dem fra Mozilla
  og sjekker kontrollsummene i `verktoy/sprak.json`.
- `public/m/` — tinyasr sine egne wasm-filer uendret, og den justerte norske modellen delt i to (Cloudflare tillater 25 MiB per fil).
- `worker.js` — bare `/api/health` og videresending av gamle lenker.
- `verktoy/lag-modell.py` lager modellfilene. `verktoy/motor.mjs` kjører motoren på en wav-fil uten nettleser.
- `supabase/migrations/` — hører til den gamle appen. Tabellene finnes fortsatt; ikke slett dem uten beskjed fra eier.

## Regler

- Endres modellen, må filnavnene, `CACHE` og `MODEL_BYTES` i `app.js` endres også, ellers bruker mobilene den gamle.
- Nytt språk: legg det i `verktoy/sprak.json` og `LANGS` i `app.js` (med filstørrelse), og prøv det på kirkesetninger først.
  Nye versjoner av språkfiler krever nytt navn på `OCACHE`.
- Oversettelsen skal være gratis, åpen kildekode og på mobilen (eiers krav). Ingen skytjeneste.
- `_headers` må ha COOP/COEP, ellers får motoren bare én tråd.
- Brukertekst er norsk og enkel. Lyd skal aldri lagres eller sendes.
- Repoet er offentlig: legg ikke opptak eller avskrifter av virkelige taler her.

## Kjøre, teste, publisere

```
npm run sprak          # språkfilene, første gang
npm run dev            # http://localhost:3140
npm run check
npm run deploy:prove   # prøveadressen
npm run deploy         # den ekte siden
```

Uten mikrofon: `prove.start()` og `prove.feed(Float32Array 16 kHz)` i konsollen går samme vei som lyd fra mikrofonen.
Rett etter publisering kan enkelte filer svare 404 i omtrent et minutt.
Mikrofon og skjermlås må testes på en ekte iPhone.
