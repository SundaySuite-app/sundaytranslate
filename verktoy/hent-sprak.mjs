// Henter Firefox sine språkmodeller (MPL 2.0) fra Mozilla, kontrollerer dem og pakker én fil per språkpar i public/o/.
// Filene ligger ikke i git. Finnes de fra før, gjøres ingenting. Bruk: node verktoy/hent-sprak.mjs [mappe med ferdig hentede .zst]
import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib"; import { createHash } from "node:crypto"; import { fileURLToPath } from "node:url";
const HER = fileURLToPath(new URL("./", import.meta.url)), UT = path.join(HER, "../public/o/"), CDN = "https://firefox-settings-attachments.cdn.mozilla.net/";
const alle = JSON.parse(fs.readFileSync(HER + "sprak.json", "utf8")), lokal = process.argv[2];
await Promise.all(Object.entries(alle).map(async ([par, p]) => {
  const ut = `${UT}${par}.bin`;
  if (fs.existsSync(ut)) return;
  const deler = await Promise.all(["model", "lex", "vocab"].map(async t => {
    let b;
    if (lokal) b = fs.readFileSync(path.join(lokal, `${par}.${t}.zst`));
    else { const r = await fetch(CDN + p[t].sti); if (!r.ok) throw new Error(`${par} ${t}: ${r.status}`); b = Buffer.from(await r.arrayBuffer()); }
    b = zlib.zstdDecompressSync(b);
    if (createHash("sha256").update(b).digest("hex") !== p[t].sha256) throw new Error(`${par} ${t}: feil kontrollsum`);
    return b;
  }));
  // hode: tre lengder (uint32), så model, lex og vocab etter hverandre
  const hode = Buffer.alloc(12); deler.forEach((d, i) => hode.writeUInt32LE(d.length, i * 4));
  const gz = zlib.gzipSync(Buffer.concat([hode, ...deler]), { level: 9 });
  if (gz.length > 25 * 1024 * 1024) throw new Error(`${par}: større enn 25 MiB, må deles`);
  fs.writeFileSync(ut + ".tmp", gz); fs.renameSync(ut + ".tmp", ut);
  console.log(par, p.versjon, gz.length);
}));
