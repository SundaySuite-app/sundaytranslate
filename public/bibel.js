"use strict";
// Kirkeord motoren skal lytte ekstra etter, og gjenkjenning av bibelsteder («Josva kapittel 1, vers 1 til 9» -> «Josva 1,1–9»).
// Høyst 32 ord: motoren tar ikke flere. Ord som ligner starten på vanlige ord må ikke stå her («Barnabas» gjorde «barna» til navn).
const KIRKEORD = "Josva Mosebok Korinterbrev Kolosserbrevet Tessalonikerbrev Timoteus Efeserbrevet Filipperbrevet Hebreerbrevet Galaterbrevet Ordspråkene Apostlenes åpenbaring Jesaja Jeremia Esekiel Getsemane Genesaretsjøen Nasaret Betlehem Betania Gideon Elisja Silas Sakkeus Nikodemus babylonerne israelittene trosbekjennelsen".split(" ");

// navn: [kapitler, andre skrivemåter]. Navn med «person» er også vanlige navn og krever «kapittel» eller både kapittel og vers.
const BOKER = {
  "Mosebok": { nr: [50, 40, 27, 36, 34], alt: "mosebøker mosebokas moseboka moseboken" },
  "Josva": { kap: 24, alt: "josua joshua" }, "Dommerne": { kap: 21, alt: "dommerboka dommerboken", person: 1 }, "Rut": { kap: 4, alt: "ruts", person: 1 },
  "Samuelsbok": { nr: [31, 24], alt: "samuel samuels" }, "Kongebok": { nr: [22, 25], alt: "kongeboka kongeboken" }, "Krønikebok": { nr: [29, 36], alt: "krønikeboka krønikeboken" },
  "Esra": { kap: 10, person: 1 }, "Nehemja": { kap: 13 }, "Ester": { kap: 10, person: 1 }, "Job": { kap: 42, alt: "jobs", person: 1 },
  "Salme": { kap: 150, alt: "salmene" }, "Ordspråkene": { kap: 31, alt: "ordspråk salomos" }, "Forkynneren": { kap: 12 }, "Høysangen": { kap: 8 },
  "Jesaja": { kap: 66 }, "Jeremia": { kap: 52 }, "Klagesangene": { kap: 5 }, "Esekiel": { kap: 48 }, "Daniel": { kap: 12, alt: "daniels", person: 1 },
  "Hosea": { kap: 14 }, "Joel": { kap: 3, person: 1 }, "Amos": { kap: 9, person: 1 }, "Jona": { kap: 4, alt: "jonas", person: 1 }, "Mika": { kap: 7, person: 1 }, "Nahum": { kap: 3 },
  "Habakkuk": { kap: 3 }, "Sefanja": { kap: 3 }, "Haggai": { kap: 2 }, "Sakarja": { kap: 14 }, "Malaki": { kap: 3 },
  "Matteus": { kap: 28, alt: "matteusevangeliet", person: 1 }, "Markus": { kap: 16, alt: "markusevangeliet", person: 1 }, "Lukas": { kap: 24, alt: "lukasevangeliet", person: 1 },
  "Johannes": { kap: 21, alt: "johannesevangeliet", person: 1 }, "Apostlenes gjerninger": { kap: 28 }, "Romerbrevet": { kap: 16, alt: "romerne" },
  "Korinterbrev": { nr: [16, 13], alt: "korinterne korinter korinterbrevet" }, "Galaterbrevet": { kap: 6, alt: "galaterne" }, "Efeserbrevet": { kap: 6, alt: "efeserne" },
  "Filipperbrevet": { kap: 4, alt: "filipperne" }, "Kolosserbrevet": { kap: 4, alt: "kolosserne" }, "Tessalonikerbrev": { nr: [5, 3], alt: "tessalonikerne tessaloniker tessalonikerbrevet" },
  "Timoteusbrev": { nr: [6, 4], alt: "timoteus timoteusbrevet" }, "Titus": { kap: 3, alt: "titusbrevet", person: 1 }, "Hebreerbrevet": { kap: 13, alt: "hebreerne" },
  "Jakobs brev": { kap: 5, alt: "jakobsbrevet jakob jakobs", person: 1 }, "Petersbrev": { nr: [5, 3], alt: "peters peter" }, "Johannesbrev": { nr: [5, 1, 1] }, "Johannes' åpenbaring": { kap: 22, alt: "åpenbaringen åpenbaringsboka" },
};
const TALL = new Map("null en to tre fire fem seks sju åtte ni ti elleve tolv tretten fjorten femten seksten sytten atten nitten tjue".split(" ").map((w, i) => [w, i]).concat([["ett", 1], ["ein", 1], ["syv", 7], ["tyve", 20], ["tretti", 30], ["førti", 40], ["femti", 50]]));
for (const [t, v] of [["tjue", 20], ["tretti", 30], ["førti", 40], ["femti", 50]]) for (const w of ["en", "to", "tre", "fire", "fem", "seks", "sju", "åtte", "ni"]) TALL.set(t + w, v + TALL.get(w));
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
  if (ord.length < 5) return null;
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
  const tall = i => { if (i >= ord.length) return 0; if (/^\d{1,3}$/.test(t[i])) return Number(t[i]); return TALL.get(t[i]) || 0; };
  const er = (i, re) => i < ord.length && re.test(t[i]);
  const slutt = i => /[.!?…]["»”]?$/.test(ord[i]);
  for (let i = 0; i < ord.length; i++) {
    // hvilken bok, og hvor mange ord navnet tar
    let navn = NAVN.get(t[i]), n = i + 1, sikker = true;
    if (t[i] === "apostlenes" && er(i + 1, /^gjerning/)) { navn = "Apostlenes gjerninger"; n = i + 2; }
    else if (/^johannes/.test(t[i]) && er(i + 1, /^åpenbaring/)) { navn = "Johannes' åpenbaring"; n = i + 2; }
    else if (!navn && !tall(i) && (er(i + 1, /^kapit/) || (tall(i + 1) && er(i + 2, /^vers(ene|et)?$/)) || (er(i + 1, /^brev/) && (er(i + 2, /^kapit/) || er(i + 3, /^vers/))))) { navn = ligner(t[i]); sikker = false; }
    if (!navn) continue;
    let from = i, nr = 0;
    const for1 = i ? (ORDEN.get(t[i - 1]) || (/^[1-5]\.?$/.test(ord[i - 1]) ? Number(t[i - 1]) : 0)) : 0;
    if (navn === "Johannes" && for1 && er(n, /^brev/)) navn = "Johannesbrev";
    if (/^(jakob|peter|johannes|timoteus|titus|jud)|brev/i.test(navn) && er(n, /^brev(et)?$/)) n++;
    if (er(n, /^(bok|evangeliet)$/)) n++;
    let maks = BOKER[navn].kap;
    if (BOKER[navn].nr) { nr = for1; maks = BOKER[navn].nr[nr - 1]; if (!maks) continue; from = i - 1; }
    if (n <= i || slutt(n - 1)) continue;
    // kapittel
    let kapOrd = false, j = n;
    if (er(j, /^kapit/)) { kapOrd = true; j++; }
    let kap = tall(j);
    const limt = j < ord.length && /^\p{P}*(\d{1,3})[,:.](\d{1,3})(?:[-–](\d{1,3}))?\p{P}*$/u.exec(ord[j]);
    if (limt) kap = Number(limt[1]);
    else if (kapOrd && !/^\d/.test(t[j]) && !kap) continue;
    if (!kap || kap > maks) continue;
    let to = j, v1 = 0, v2 = 0, versOrd = false;
    if (limt) { v1 = Number(limt[2]); v2 = Number(limt[3] || 0); }
    else if (!slutt(j)) {
      let k = j + 1;
      if (er(k, /^(og|fra)$/) && er(k + 1, /^vers/)) k++;
      if (er(k, /^vers(ene|et)?$/)) { versOrd = true; k++; if (er(k, /^fra$/)) k++; }
      const tett = /^\p{P}*(\d{1,3})[-–](\d{1,3})\p{P}*$/u.exec(ord[k] || "");
      if (tett && (versOrd || /,$/.test(ord[j]))) { v1 = Number(tett[1]); v2 = Number(tett[2]); to = k; }
      else if (tall(k) && (versOrd || (/,$/.test(ord[j]) && /^\d/.test(t[k])))) { v1 = tall(k); to = k; }
    }
    if (v1 && !v2 && !slutt(to)) {
      let k = to + 1;
      if (er(k, /^til$/)) { k++; if (er(k, /^og$/) && er(k + 1, /^med$/)) k += 2; if (er(k, /^vers$/)) k++; if (tall(k) > v1) { v2 = tall(k); to = k; } }
      else if (er(k, /^og$/) && tall(k + 1) === v1 + 1 && (versOrd || /^\d/.test(t[k + 1]))) { v2 = tall(k + 1); to = k + 1; }
    }
    if (v1 > 176) { v1 = v2 = 0; to = j; }
    if (v2 > 176 || v2 <= v1) v2 = 0;
    if (BOKER[navn].person && !kapOrd && !v1) continue;
    if (/ne$/.test(t[i]) && !kapOrd && !v1) continue;               // «romerne 8» alene er for lite
    if (navn === "Salme" && t[i] === "salmene" && !v1) continue;
    if (!sikker && !(kapOrd || v1)) continue;
    ut.push({ from, to, text: `${nr ? nr + ". " : ""}${navn} ${kap}${v1 ? "," + v1 : ""}${v2 ? "–" + v2 : ""}` });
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
