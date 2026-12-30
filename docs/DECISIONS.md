# Decisions

Lightweight ADRs. Newest first.

---

## ADR-002 — Én mobil, norsk tale til tekst, alt på mobilen

- **Status:** vedtatt 2026-12-30. Erstatter hele den gamle appen (tolk, lytting, økter; siste versjon er commit `6869d7d`).
- **Beslutning:** siden er statiske filer. tinyasr (Apache 2.0) kjører i nettleseren. Lyd sendes og lagres aldri.
- **Ferdig tekst venter på hele setningen.** Målt på 18 minutter preken, mot ord to andre motorer var enige om:
  direkte tekst fikk med 74 % av ordene med 21 % feil, ferdig tekst 90 % med 10 % feil. Prisen er 10–20 sekunder ventetid.
- **Modellen er justert:** verdien for «skriv ingenting» er trukket ned med 2,0, ellers hopper den over ord (`verktoy/lag-modell.py`).
- **Gult betyr usikkert:** lyden leses to ganger (beam 4 og 1), og ord der de er uenige merkes. 43 % av de gule er feil, og de fanger 38 % av feilene.
- **Oversettelse venter** til lyttingen holder mål på ekte mobiler.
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
