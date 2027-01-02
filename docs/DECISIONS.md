# Decisions

Lightweight ADRs. Newest first.

---

## ADR-006 — Siden sier fra når mikrofonen eller nedlastingen stopper

- **Status:** vedtatt 2027-01-02.
- **Mikrofonen** bes om i selve trykket på «Lytt», før nedlastingen. Et nei koster ingen nedlasting.
- **Vakt:** kommer det ingen lyd på tre sekunder, åpnes mikrofonen én gang til. Hjelper ikke det, får brukeren en melding og en «Lytt»-knapp. Teksten beholdes.
- **Nedlasting:** 20 sekunder uten nye byte, eller 60 sekunder uten at motoren blir klar, gir feilmelding. «Avbryt» stopper alt.
- **Ingen gjenopptak midt i en fil:** Cloudflare svarer med hele fila på `Range`. Hele filer som alt er hentet, beholdes.
- **Lager:** `vad.bin` og wasm-filene ligger sammen med modellen. Endres de, må `CACHE` i `app.js` få nytt navn (en test passer på).
- **Ingen service worker** ennå: selve siden hentes fra nettet hver gang.

---

## ADR-005 — A-former rettes til bokmål før oversettelsen

- **Status:** vedtatt 2026-12-31.
- **Hvorfor:** motoren gjorde «har vandra» til «undancing», «Kjerka er full» til «The bitch is full» og «Trua på Gud» til «The threat of God».
- **Hvordan:** en liste over verb og noen få substantiv i `oversett.js`. Bare verb der motoren bommet på a-formen er tatt med.
  Former som også er substantiv («minna», «plaga») rettes bare etter har, er, vi og lignende.
- **Kontroll:** 104 setninger fra målematerialet ga nøyaktig samme engelsk som før. Den norske teksten på skjermen endres ikke.
- **2027-01-02:** noen former avgjøres nå av ordene rundt («er trua som» = troen, «de trua» = truet, «presten preika» = prekte), og flere kirkeord byttes
  (oppstanden, til nattverd, takkoffer, skriftemål, lyser velsignelsen, bedehus). Hvert bytte er prøvd mot modellen i testene. Materialet på 104 setninger er ikke kjørt på nytt.

---

## ADR-004 — Ordliste i kontrollesningen, og bibelsteder skrives kort

- **Status:** vedtatt 2026-12-30.
- **Ordlisten (`KIRKEORD`) brukes bare i lesning B.** Brukt på den ferdige teksten (A) ga den 0,9 prosentpoeng flere feil ord i vanlig preken
  (snitt av seks forskyvninger). Nå låner A bare listeord og bibelsteder fra B, og prekenen er uendret innenfor målestøyen.
- **Målt på syntetisk stemme:** bibelbøker riktig 21 → 24 av 26 i ren lyd og 13 → 18 av 26 med støy. Navn 30 → 34 av 39 og 20 → 22 av 39.
  Vanlige setninger og feller («Barna spilte») er uendret.
- **Prisen:** B går fra beam 1 til 2 (ca. 8 % mer arbeid i B). Færre ord blir gule (7 % mot 9 %), og de fanger 27 % av feilene mot 38 % før.
- **Høyst 32 ord,** motoren tar ikke flere. 170 ord var ikke bedre. Ord som ligner starten på vanlige ord må ut («Barnabas»).
- **Minnet:** på treg mobil samlet den foreløpige lesningen (S) stadig lengre setninger, og minnet vokste til over 300 MB. Gjaldt også før ordlisten.
  Nå begynner S på nytt etter 20 sekunder uten en avsluttet setning.
- **Bibelsteder** finnes med regler (`public/bibel.js`), ikke av modellen. Boka kan være hørt litt feil når det står kapittel og vers etterpå.
  Hører motoren feil tall, blir stedet feil.
- **2027-01-02:** lesetekstformene («hos profeten Jesaja i det 9. kapittel», «første brev til korinterne»), forkortelser og tall over 59 er med.
  Obadja, Filemon og Judas (ett kapittel) er med, men bare med «vers», og Judas bare som «Judas brev». Nummererte bøker uten «brev/bok»
  krever nå «kapittel» eller vers, så «første Korinter 13» er ikke lenger nok. Tall etter «synge», «sang» eller «nummer» er salmenummer.
- **Versinndeling:** Joel og Malaki regnes om til engelsk inndeling i oversettelsen. Salmene regnes ikke om, og mange har ett eller to vers forskjell.
- **Oversettelse:** boka settes til engelsk navn før motoren, ellers ble alle Mosebøkene til «Genesis». Faste feil i boknavn rettes etterpå
  (`NAMES` i `oversett.js`). Navnene er ikke vurdert av morsmålsbrukere.

---

## ADR-003 — Oversettelse på mobilen med Firefox sin motor

- **Status:** vedtatt 2026-12-30.
- **Krav fra eier:** gratis, åpen kildekode og på mobilen. Skytjenester er derfor ute, selv om de oversatte noe bedre.
- **Valg:** Bergamot v0.6.0 og Firefox-modellene 3.0 (MPL 2.0), norsk → engelsk → valgt språk.
- **Målt:** korte kirkesetninger der nøkkelordet ble riktig. Tinytranslate gjorde «Hun ble døpt» til «She was put to death».

  | | Firefox | Tinytranslate |
  |---|---|---|
  | norsk → engelsk | 35/36 | 18/36 |
  | engelsk → ukrainsk | 31/33 | 26/33 |
  | engelsk → polsk | 32/33 | 22/33 |
  | engelsk → spansk | 32/33 | 32/33 |
  | engelsk → arabisk | 32/33 | 28/33 |

  Persisk er bare lest gjennom, ikke målt. Ingen av språkene er vurdert av morsmålsbrukere.
- **Bare hele setninger blir stående.** Den foreløpige teksten oversettes også, men viker alltid for den ferdige.
- **Svikter oversetteren,** fortsetter lyttingen og teksten vises på norsk.
- **Ikke mulig nå:** somali og tigrinja finnes ikke hos Firefox. Tinytranslate har somali, men svak norsk.

---

## ADR-002 — Én mobil, norsk tale til tekst, alt på mobilen

- **Status:** vedtatt 2026-12-30. Erstatter hele den gamle appen (tolk, lytting, økter; siste versjon er commit `6869d7d`).
- **Beslutning:** siden er statiske filer. tinyasr (Apache 2.0) kjører i nettleseren. Lyd sendes og lagres aldri.
- **Ferdig tekst venter på hele setningen.** Målt på 18 minutter preken, mot ord to andre motorer var enige om:
  direkte tekst fikk med 74 % av ordene med 21 % feil, ferdig tekst 90 % med 10 % feil. Prisen er 10–20 sekunder ventetid.
- **Modellen er justert:** verdien for «skriv ingenting» er trukket ned med 2,0, ellers hopper den over ord (`verktoy/lag-modell.py`).
- **Gult betyr usikkert:** lyden leses to ganger (beam 4 og 1), og ord der de er uenige merkes. 43 % av de gule er feil, og de fanger 38 % av feilene.
- **Oversettelse:** se ADR-003.
- **Databasen er urørt:** `translator`-skjemaet og migreringene står til de slettes bevisst.

---

## ADR-001 — TypeScript 7 via `@typescript/native`; the `typescript` name stays on the 6.0 API; Next uses the API type-checker

- **Status:** superseded by ADR-002 (no TypeScript left in this repo)
- **Reference:** the full reasoning lives in sundayquiz `docs/DECISIONS.md` ADR-001 (introduced in richardfossland/sundayquiz#29). This repo uses the identical setup.
- **Decision:** two npm aliases instead of one dependency:

  ```json
  "@typescript/native": "npm:typescript@~7.0.2",
  "typescript":         "npm:@typescript/typescript6@^6.0.2"
  ```

  `node_modules/.bin/tsc` is TS 7 (used by `npm run typecheck` and CI), while
  `require("typescript")` is the TS 6.0 API that typescript-eslint and Next use.
- **Consequences:**
  - `"typescript": "npm:@typescript/typescript6@..."` is not a downgrade. Do not
    "fix" it to `"typescript": "^7"`: typescript-eslint throws on TS >= 7
    (typescript-eslint#10940) and `npm run lint` breaks.
  - `experimental.useTypeScriptCli: false` in `next.config.ts` is load-bearing.
    The compat package has no `bin.tsc`, so without it `next build` fails with
    "you do not have the required package(s) installed".
  - Revisit when typescript-eslint supports TS >= 7.1: collapse both aliases to
    `"typescript": "^7"` and drop `useTypeScriptCli`.

---
