"use strict";
// Kirkeord motoren skal lytte ekstra etter, og gjenkjenning av bibelsteder («Josva kapittel 1, vers 1 til 9» -> «Josva 1,1–9»).
// Høyst 32 ord: motoren tar ikke flere. Ord som ligner starten på vanlige ord må ikke stå her («Barnabas» gjorde «barna» til navn).
const KIRKEORD = "Josva Mosebok Korinterbrev Kolosserbrevet Tessalonikerbrev Timoteus Efeserbrevet Filipperbrevet Hebreerbrevet Galaterbrevet Ordspråkene Apostlenes åpenbaring Jesaja Jeremia Esekiel Getsemane Genesaretsjøen Nasaret Betlehem Betania Gideon Elisja Silas Sakkeus Nikodemus babylonerne israelittene trosbekjennelsen".split(" ");

// navn: [kapitler, andre skrivemåter]. Navn med «person» er også vanlige navn og krever «kapittel» eller både kapittel og vers.
// «bareVers»: bøker med ett kapittel som bare kjennes igjen med vers («Filemon vers 6»).
const BOKER = {
  "Mosebok": { nr: [50, 40, 27, 36, 34], alt: "mosebøker mosebokas moseboka moseboken" },
  "Josva": { kap: 24, alt: "josua joshua" }, "Dommerne": { kap: 21, alt: "dommerboka dommerboken", person: 1 }, "Rut": { kap: 4, alt: "ruts ruth", person: 1 },
  "Samuelsbok": { nr: [31, 24], alt: "samuel samuels" }, "Kongebok": { nr: [22, 25], alt: "kongeboka kongeboken" }, "Krønikebok": { nr: [29, 36], alt: "krønikeboka krønikeboken" },
  "Esra": { kap: 10, person: 1 }, "Nehemja": { kap: 13 }, "Ester": { kap: 10, person: 1 }, "Job": { kap: 42, alt: "jobs", person: 1 },
  "Salme": { kap: 150, alt: "salmene salmenes" }, "Ordspråkene": { kap: 31, alt: "ordspråk salomos" }, "Forkynneren": { kap: 12 }, "Høysangen": { kap: 8 },
  "Jesaja": { kap: 66 }, "Jeremia": { kap: 52 }, "Klagesangene": { kap: 5 }, "Esekiel": { kap: 48 }, "Daniel": { kap: 12, alt: "daniels", person: 1 },
  "Hosea": { kap: 14 }, "Joel": { kap: 4, person: 1 }, "Amos": { kap: 9, person: 1 }, "Obadja": { kap: 1, bareVers: 1 }, "Jona": { kap: 4, alt: "jonas", person: 1 }, "Mika": { kap: 7, person: 1 }, "Nahum": { kap: 3 },
  "Habakkuk": { kap: 3 }, "Sefanja": { kap: 3 }, "Haggai": { kap: 2 }, "Sakarja": { kap: 14 }, "Malaki": { kap: 3 },
  "Matteus": { kap: 28, alt: "matteusevangeliet", person: 1 }, "Markus": { kap: 16, alt: "markusevangeliet", person: 1 }, "Lukas": { kap: 24, alt: "lukasevangeliet", person: 1 },
  "Johannes": { kap: 21, alt: "johannesevangeliet", person: 1 }, "Apostlenes gjerninger": { kap: 28, alt: "apostelgjerningene apostelgjerninger" }, "Romerbrevet": { kap: 16, alt: "romerne" },
  "Korinterbrev": { nr: [16, 13], alt: "korinterne korinter korinterbrevet" }, "Galaterbrevet": { kap: 6, alt: "galaterne" }, "Efeserbrevet": { kap: 6, alt: "efeserne" },
  "Filipperbrevet": { kap: 4, alt: "filipperne" }, "Kolosserbrevet": { kap: 4, alt: "kolosserne" }, "Tessalonikerbrev": { nr: [5, 3], alt: "tessalonikerne tessaloniker tessalonikerbrevet" },
  "Timoteusbrev": { nr: [6, 4], alt: "timoteus timoteusbrevet" }, "Titus": { kap: 3, alt: "titusbrevet", person: 1 }, "Hebreerbrevet": { kap: 13, alt: "hebreerne" }, "Filemon": { kap: 1, alt: "filemonbrevet", bareVers: 1 },
  "Jakobs brev": { kap: 5, alt: "jakobsbrevet jakob jakobs", person: 1 }, "Petersbrev": { nr: [5, 3], alt: "peters peter" }, "Johannesbrev": { nr: [5, 1, 1] }, "Johannes' åpenbaring": { kap: 22, alt: "åpenbaringen åpenbaringsboka" },
  "Judas": { kap: 1, alt: "judasbrevet", bareVers: 1 },
};
// Forkortelser. Må ha stor forbokstav, ellers er «rom 8» og «sal 2» rom og saler.
const KORT = { mos: "Mosebok", sal: "Salme", jes: "Jesaja", jer: "Jeremia", matt: "Matteus", luk: "Lukas", joh: "Johannes", apg: "Apostlenes gjerninger", rom: "Romerbrevet",
  kor: "Korinterbrev", gal: "Galaterbrevet", ef: "Efeserbrevet", kol: "Kolosserbrevet", tim: "Timoteusbrev", hebr: "Hebreerbrevet", pet: "Petersbrev" };
const TALL = new Map("null en to tre fire fem seks sju åtte ni ti elleve tolv tretten fjorten femten seksten sytten atten nitten tjue".split(" ").map((w, i) => [w, i]).concat([["ett", 1], ["ein", 1], ["syv", 7], ["tyve", 20], ["tretti", 30], ["førti", 40], ["femti", 50], ["seksti", 60], ["sytti", 70], ["åtti", 80], ["nitti", 90]]));
const TIERE = [["tjue", 20], ["tretti", 30], ["førti", 40], ["femti", 50], ["seksti", 60], ["sytti", 70], ["åtti", 80], ["nitti", 90]], ENERE = ["en", "to", "tre", "fire", "fem", "seks", "sju", "åtte", "ni"];
for (const [t, v] of TIERE) for (const w of ENERE) TALL.set(t + w, v + TALL.get(w));
// «det niende kapittel»
const KAPITTEL = new Map("første andre tredje fjerde femte sjette sjuende åttende niende tiende ellevte tolvte trettende fjortende femtende sekstende syttende attende nittende".split(" ").map((w, i) => [w, i + 1]).concat([["syvende", 7]]));
for (const [t, v] of TIERE) { KAPITTEL.set(t + "ende", v); ENERE.forEach((_, i) => KAPITTEL.set(t + [...KAPITTEL.keys()][i], v + i + 1)); }
// Ord foran «salme 42» som viser at det er sangen i boka som menes.
const SANG = /^(syng|synge|synger|sang|sangen|sanger|sunget|nummer|nr|salmenummer|sangnummer|salmebok|salmeboka|salmeboken)$/;
const IKKE = new Set(["samme", "mikal"]);   // ligner på Salme og Mika
const ORDEN = new Map([["første", 1], ["fyrste", 1], ["andre", 2], ["annen", 2], ["annet", 2], ["tredje", 3], ["fjerde", 4], ["femte", 5]]);
const rent = t => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const NAVN = new Map();
for (const [navn, b] of Object.entries(BOKER)) for (const a of [navn, ...(b.alt || "").split(" ")]) if (a && !a.includes(" ")) NAVN.set(rent(a), navn);

function avstand(a, b) {
  let d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(d[j] + 1, n[j - 1] + 1, d[j - 1] + (a[i - 1] !== b[j - 1])); d = n; }
  return d[b.length];
}
// Nærmeste bok når ordet er hørt litt feil («josfa», «timotøysbrev»). Brukes bare når det står kapittel og vers etterpå.
function ligner(ord) {
  if (ord.length < 5 || IKKE.has(ord)) return null;
  let best = null, min = 99, lik = false;
  for (const [n, navn] of NAVN) {
    const d = avstand(ord, n);
    if (d > (Math.max(ord.length, n.length) >= 11 ? 3 : Math.min(ord.length, n.length) >= 7 ? 2 : 1)) continue;
    if (d < min) { min = d; best = navn; lik = false; } else if (d === min && navn !== best) lik = true;
  }
  return lik ? null : best;
}

// Finner bibelsteder i en liste med ord. Gir [{ from, to, text }], der from og to er første og siste ord.
function bibelsteder(ord) {
  const t = ord.map(rent), ut = [];
  const er = (i, re) => i < ord.length && re.test(t[i]);
  const slutt = i => /[.!?…]["»”]?$/.test(ord[i]);
  // Tallet som begynner på ord nummer i: [verdi, siste ord]. «hundre og tre» er tre ord.
  const les = i => {
    if (i >= ord.length) return [0, i];
    if (/^\d{1,3}$/.test(t[i])) return [Number(t[i]), i];
    if (/^(en|et|ett|ein)$/.test(t[i]) && er(i + 1, /^hundre/) && !slutt(i)) return les(i + 1);
    const h = /^(?:ett?|en|ein)?hundre(?:og)?(.*)$/.exec(t[i]);
    if (!h) return [TALL.get(t[i]) || 0, i];
    if (h[1]) return [TALL.has(h[1]) ? 100 + TALL.get(h[1]) : 0, i];
    const k = !slutt(i) && er(i + 1, /^og$/) ? i + 2 : i + 1, v = !slutt(i) && k < ord.length ? /^\d{1,2}$/.test(t[k]) ? Number(t[k]) : TALL.get(t[k]) : 0;
    return v && v < 100 ? [100 + v, k] : [100, i];
  };
  const tall = i => les(i)[0];
  for (let i = 0; i < ord.length; i++) {
    // hvilken bok, og hvor mange ord navnet tar
    let navn = NAVN.get(t[i]), n = i + 1, sikker = true;
    const kort = !navn && Object.hasOwn(KORT, t[i]) && /^\p{Lu}/u.test(ord[i]) && er(i + 1, /^\d/) ? KORT[t[i]] : null;
    if (kort) navn = kort;
    else if (t[i] === "apostlenes" && er(i + 1, /^gjerning/)) { navn = "Apostlenes gjerninger"; n = i + 2; }
    else if (/^johannes/.test(t[i]) && er(i + 1, /^åpenbaring/)) { navn = "Johannes' åpenbaring"; n = i + 2; }
    else if (!navn && !tall(i) && (er(i + 1, /^kapit/) || (tall(i + 1) && er(i + 2, /^vers(ene|et)?$/)) || (er(i + 1, /^brev/) && (er(i + 2, /^kapit/) || er(i + 3, /^vers/))))) { navn = ligner(t[i]); sikker = false; }
    if (!navn) continue;
    // nummeret foran boka: «1.», «første», men ikke «det andre» og «for det første, …»
    const harBok = /bok|brev|mosebø/.test(t[i]) || er(i + 1, /^(bok|brev)/);
    const nrVed = k => k < 0 ? 0 : /^[1-5]\.?$/.test(ord[k]) ? Number(t[k]) : /\p{P}$/u.test(ord[k]) || (!harBok && k && /^(det|den)$/.test(t[k - 1])) ? 0 : ORDEN.get(t[k]) || 0;
    let from = i, nr = 0, foran = nrVed(i - 1), nrFra = i - 1;
    // «første brev til korinterne» og «brevet til romerne»
    const brevTil = i > 1 && t[i - 1] === "til" && /^brev(et)?$/.test(t[i - 2]) && (BOKER[navn].nr || /brevet$|^Titus$/.test(navn));
    if (brevTil) { from = i - 2; foran = nrVed(i - 3); nrFra = i - 3; }
    // «Peters første brev»
    if (ORDEN.get(t[n]) && er(n + 1, /^brev(et)?$/) && !slutt(i)) { foran = ORDEN.get(t[n]); nrFra = i; n++; }
    if (navn === "Johannes" && foran && !er(n, /^evangel/)) {
      // «første Johannes 4» er brevet. Går ikke kapitlet opp, er det evangeliet som menes.
      const k = n < ord.length ? parseInt(ord[n], 10) || tall(n) : 0;
      if (er(n, /^(brev|vers)/) || foran === 1 && k <= 5 || foran > 1 && k === 1) navn = "Johannesbrev";
    }
    if (/^(jakob|peter|johannes|timoteus|titus|jud)|brev/i.test(navn) && er(n, /^brev(et)?$/)) n++;
    if (er(n, /^(bok|evangeliet)$/)) n++;
    let maks = BOKER[navn].kap;
    if (BOKER[navn].nr) { nr = foran; maks = BOKER[navn].nr[nr - 1]; if (!maks) continue; from = nrFra; }
    else if (brevTil) from = i - 2;
    if (n <= i || (!kort && slutt(n - 1))) continue;
    // Judas er også en mann
    if (navn === "Judas" && !/brev/.test(t[i]) && !er(i + 1, /^brev/)) continue;
    // kapittel
    let kapOrd = false, j = n, kap = 0;
    // «i det 9. kapittel»
    const det = er(n, /^i$/) ? (er(n + 1, /^det$/) ? n + 2 : n + 1) : 0, nte = det && det < ord.length ? KAPITTEL.get(t[det]) || (/^\d{1,3}\.$/.test(ord[det]) ? Number(t[det]) : 0) : 0;
    const ett = maks === 1 && er(n, /^vers(ene|et)?$/);
    if (nte && er(det + 1, /^kapit/)) { kap = nte; kapOrd = true; j = det + 1; }
    else {
      if (er(j, /^kapit/) || ett) { kapOrd = true; j++; }
      [kap, j] = les(j);
    }
    const limt = j < ord.length && /^\p{P}*(\d{1,3})[,:.](\d{1,3})(?:[-–](\d{1,3}))?\p{P}*$/u.exec(ord[j]);
    if (limt) kap = Number(limt[1]);
    if (!kap || kap > (ett ? 25 : maks)) continue;
    let to = j, v1 = 0, v2 = 0, versOrd = false;
    if (limt) { v1 = Number(limt[2]); v2 = Number(limt[3] || 0); }
    else if (!slutt(j)) {
      let k = j + 1;
      if (er(k, /^(og|fra)$/) && er(k + 1, /^vers/)) k++;
      if (er(k, /^vers(ene|et)?$/)) { versOrd = true; k++; if (er(k, /^fra$/)) k++; }
      const tett = /^\p{P}*(\d{1,3})[-–](\d{1,3})\p{P}*$/u.exec(ord[k] || ""), [v, siste] = les(k);
      if (tett && (versOrd || /,$/.test(ord[j]))) { v1 = Number(tett[1]); v2 = Number(tett[2]); to = k; }
      else if (v && (versOrd || (/,$/.test(ord[j]) && /^\d/.test(t[k])))) { v1 = v; to = siste; }
    }
    if (v1 && !v2 && !slutt(to)) {
      let k = to + 1;
      if (er(k, /^til$/)) { k++; if (er(k, /^og$/) && er(k + 1, /^med$/)) k += 2; if (er(k, /^vers$/)) k++; const [v, siste] = les(k); if (v > v1) { v2 = v; to = siste; } }
      else if (er(k, /^og$/) && tall(k + 1) === v1 + 1 && (versOrd || /^\d/.test(t[k + 1]))) { v2 = v1 + 1; to = les(k + 1)[1]; }
    }
    if (v1 > 176) { v1 = v2 = 0; to = j; }
    if (v2 > 176 || v2 <= v1) v2 = 0;
    // «Jesaja 6 år»
    if (!/\p{P}$/u.test(ord[to]) && er(to + 1, /^(år|uke|uker|gang|ganger|sønner|døtre|dag|dager|måned|måneder)$/)) continue;
    // «Vi synger salme 42»
    if (navn === "Salme") { let sang = false; for (let k = i - 1; k >= Math.max(0, i - 3) && !slutt(k); k--) sang ||= SANG.test(t[k]); if (sang) continue; }
    if (BOKER[navn].bareVers && !ett && !v1) continue;
    if (BOKER[navn].person && !kapOrd && !v1) continue;
    if (t[i] === "salomos" && !kapOrd && !v1) continue;
    if (nr && !harBok && !brevTil && !kort && !kapOrd && !v1) continue;   // «andre Peter 3» sier for lite
    if (kort && !nr && !v1 && !(navn === "Salme" && !(i && /^(i|på|til|fra)$/.test(t[i - 1])) && !er(j + 1, /^(er|var)$/))) continue;
    if (/ne$/.test(t[i]) && !kapOrd && !v1 && !brevTil) continue;   // «romerne 8» alene er for lite
    if (navn === "Salme" && t[i] === "salmene" && !v1) continue;
    if (!sikker && !(kapOrd || v1)) continue;
    const bok = `${nr ? nr + ". " : ""}${navn}`;
    ut.push({ from, to, text: ett ? `${bok} ${kap}` : `${bok} ${kap}${v1 ? "," + v1 : ""}${v2 ? "–" + v2 : ""}` });
    i = to;
  }
  return ut;
}
// Skriver bibelsteder kort («Josva 1,1–9») fra ord nummer from. Gir numrene på ordene som ble endret.
function references(words, from) {
  // aldri begynn midt i et sted som alt er skrevet kort
  while (from > 0 && !words[from].text) from--;
  const toks = [], changed = [];
  for (let id = from; id < words.length; id++) for (const w of words[id].raw.split(" ")) if (w) toks.push({ w, id });
  const refs = new Map(), hidden = new Set();
  for (const b of bibelsteder(toks.map(t => t.w))) {
    const end = /[.,:;!?…]+$/.exec(toks[b.to].w)?.[0] || "", sure = !toks.slice(b.from, b.to + 1).some(t => words[t.id].unsure);
    for (let i = b.from; i <= b.to; i++) hidden.add(i);
    refs.set(b.from, { text: b.text, end, sure });
  }
  const now = new Map();
  toks.forEach((t, i) => {
    const n = now.get(t.id) || { text: [], ref: "", sure: true }, b = refs.get(i);
    if (b) { n.text.push(b.text + b.end); n.ref = b.text; n.sure = b.sure; } else if (!hidden.has(i)) n.text.push(t.w);
    now.set(t.id, n);
  });
  for (let id = from; id < words.length; id++) {
    const w = words[id], n = now.get(id), text = n ? n.text.join(" ") : "";
    if (text !== w.text) { w.text = text; changed.push(id); }
    if (n?.ref) { w.ref = n.ref; if (!n.sure) w.unsure = true; } else delete w.ref;
  }
  return changed;
}
if (typeof module === "object") module.exports = { KIRKEORD, bibelsteder, references };
