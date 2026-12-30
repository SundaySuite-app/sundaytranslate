"use strict";
// Oversetter i egen tråd med Firefox sin motor (Bergamot): norsk -> engelsk -> valgt språk. Ingenting sendes ut av mobilen.
importScripts("/o/bergamot.js");
let b, service, models = [];
const CONFIG = "beam-size: 1\nnormalize: 1.0\nword-penalty: 0\nmax-length-break: 128\nmini-batch-words: 1024\nworkspace: 8\nmax-length-factor: 2.0\nskip-cost: true\ncpu-threads: 0\nquiet: true\nquiet-translation: true\ngemm-precision: int8shiftAlphaAll\nalignment: soft\n";
// Ord den norske modellen bommer på, byttet med ord den kan. Hvert bytte er prøvd.
const SWAPS = [[/\blovsynge(r?)(?![\p{L}])/giu, "lovprise$1"], [/\blovsang (?=Gud|Herren|Jesus)/giu, "lovpriste "], [/\bklokka\b/giu, "klokken"], [/\bkonfirmantene\b/giu, "ungdommene som skal konfirmeres"],
  [/\b(er|av|Guds|hans|din|en) nådde(?!\p{L})/giu, "$1 nåde"]];
const before = t => SWAPS.reduce((s, [a, c]) => s.replace(a, c), t);
// «klokken sju» blir gjerne «seven a.m.» selv om ingen har sagt noe om morgen.
const between = (en, no) => /morgen|formiddag|natt/i.test(no) ? en : en.replace(/ ?\b[ap]\.m\.(?=,| )/g, " o'clock").replace(/ ?\b[ap]\.m\.$/, " o'clock.");

function memory(bytes, align) { const m = new b.AlignedMemory(bytes.length, align); m.getByteArrayView().set(bytes); return m; }
function load({ pair, buf }) {
  const n = new Uint32Array(buf, 0, 3), all = new Uint8Array(buf, 12);
  const model = memory(all.subarray(0, n[0]), 256), lex = memory(all.subarray(n[0], n[0] + n[1]), 64), vocabs = new b.AlignedMemoryList();
  vocabs.push_back(memory(all.subarray(n[0] + n[1], n[0] + n[1] + n[2]), 64));
  return new b.TranslationModel(pair.slice(0, 2), pair.slice(2), CONFIG, model, lex, vocabs, null);
}
function run(model, text) {
  const texts = new b.VectorString(), options = new b.VectorResponseOptions();
  let out;
  try {
    texts.push_back(text); options.push_back({ qualityScores: false, alignment: false, html: false });
    out = service.translate(model, texts, options);
    return out.get(0).getTranslatedText();
  } finally { texts.delete(); options.delete(); out?.delete(); }
}
function translate(text) {
  let t = before(text.trim());
  if (!t) return "";
  models.forEach((m, i) => { t = run(m, t); if (!i) t = between(t, text); });
  return t;
}
onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === "init") {
      b = await new Promise((res, rej) => {
        const mod = loadBergamot({ INITIAL_MEMORY: 16777216, print() {}, printErr() {}, onAbort: () => rej(new Error("oversetteren startet ikke")), wasmBinary: m.wasm, onRuntimeInitialized: () => setTimeout(() => res(mod), 0) });
      });
      service = new b.BlockingService({ cacheSize: 0 });
      models = m.models.map(load);
      m.models.length = 0;
      translate("Hei.");
      postMessage({ type: "ready" });
    } else if (m.type === "tr") {
      const t = performance.now(), text = translate(m.text);
      postMessage({ type: "tr", id: m.id, key: m.key, text, ms: performance.now() - t, bytes: b.HEAP8 ? b.HEAP8.length : 0 });
    }
  } catch (err) { postMessage({ type: "error", text: String(err && err.message || err) }); }
};
