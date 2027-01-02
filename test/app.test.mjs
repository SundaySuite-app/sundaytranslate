import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import { createHash } from "node:crypto"; import vm from "node:vm"; import zlib from "node:zlib"; import { fileURLToPath } from "node:url";
const D = fileURLToPath(new URL("../public/", import.meta.url)), rd = f => fs.readFileSync(D + f);
const ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);

function engine() {
  const got = [], c = { performance, console, TextDecoder, TextEncoder, WebAssembly, postMessage: m => got.push(m) };
  c.self = c; vm.createContext(c); vm.runInContext(rd("engine.js").toString(), c);
  return { c, got };
}

test("alle filer koden henter, finnes og er små nok for Cloudflare", () => {
  const src = rd("app.js") + rd("index.html").toString();
  const used = new Set([...src.matchAll(/["'](\/[\w/.-]+\.\w+)["']/g)].map(m => m[1]));
  for (const n of ["tinyasr", "tinyasr-mt"]) for (const r of ["", "-relaxed"]) used.add(`/m/${n}${r}.wasm`);
  assert.ok(used.size > 8);
  for (const f of used) assert.ok(fs.statSync(D + f).size < 25 * 1024 * 1024, f);
});

test("filer som mangler gir 404, gamle lenker går til forsiden", async () => {
  const w = (await import("../worker.js")).default, go = p => w.fetch(new Request("https://x.no" + p));
  for (const p of ["/o/enuk.bin", "/m/vad.bin", "/oversett.js", "/api/tull"]) assert.equal((await go(p)).status, 404, p);
  assert.equal((await go("/123456")).status, 302);
  assert.equal((await go("/api/health")).status, 200);
});

test("skriptene har gyldig syntaks", () => { for (const f of ["app.js", "engine.js", "helper.js", "oversett.js", "bibel.js", "o/bergamot.js"]) new vm.Script(rd(f).toString()); });

test("nedlastingsmåleren kjenner riktig modellstørrelse", () => {
  const n = Number(/MODEL_BYTES = (\d+)/.exec(rd("app.js"))[1]);
  assert.equal(rd("m/norsk2-1.bin").length + rd("m/norsk2-2.bin").length, n);
});

test("filene mobilen lagrer, er de samme som CACHE-navnet ble gitt til", () => {
  const h = createHash("sha256");
  for (const f of ["tinyasr-mt-relaxed.wasm", "tinyasr-mt.wasm", "tinyasr-relaxed.wasm", "tinyasr.wasm", "vad.bin"]) h.update(rd("m/" + f));
  // Endres en av filene: gi CACHE i app.js nytt navn, ellers bruker mobilene den gamle, og oppdater begge her.
  assert.deepEqual([/CACHE = "([^"]+)"/.exec(rd("app.js"))[1], h.digest("hex").slice(0, 16)], ["tinyasr-c2e03f2-norsk2", "b7bcba57dc9a8b24"]);
});

const pairs = JSON.parse(fs.readFileSync(new URL("../verktoy/sprak.json", import.meta.url)));
const fetched = Object.keys(pairs).every(p => fs.existsSync(`${D}o/${p}.bin`));
const skip = fetched ? false : "språkmodellene er ikke hentet (node verktoy/hent-sprak.mjs)";

test("hvert språk i appen har en modell, og omvendt", () => {
  const list = /const LANGS = \{([\s\S]*?)\n\};/.exec(rd("app.js"))[1], codes = [...list.matchAll(/^ {2}(\w+):/gm)].map(m => m[1]);
  assert.deepEqual(Object.keys(pairs).sort(), ["nben", ...codes.filter(c => c !== "en").map(c => "en" + c)].sort());
});

test("nedlastingsmåleren kjenner størrelsen på språkfilene", { skip }, () => {
  const src = rd("app.js").toString(), size = f => fs.statSync(`${D}o/${f}.bin`).size;
  assert.equal(size("bergamot"), Number(/ENGINE_BYTES = (\d+)/.exec(src)[1]));
  assert.equal(size("nben"), Number(/NBEN_BYTES = (\d+)/.exec(src)[1]));
  for (const m of src.matchAll(/^ {2}(\w+): \{ name: .*bytes: (\d+)/gm)) if (m[1] !== "en") assert.equal(size("en" + m[1]), Number(m[2]), m[1]);
});

async function translator(...names) {
  const got = [], c = { performance, console, TextDecoder, TextEncoder, WebAssembly, setTimeout, clearTimeout, postMessage: m => got.push(m), location: { href: "" } };
  c.self = c; vm.createContext(c); c.importScripts = f => vm.runInContext(rd(f.slice(1)).toString(), c); vm.runInContext(rd("oversett.js").toString(), c);
  const gz = f => ab(zlib.gunzipSync(rd(`o/${f}.bin`)));
  await c.onmessage({ data: { type: "init", wasm: gz("bergamot"), models: names.map(pair => ({ pair, buf: gz(pair) })) } });
  assert.deepEqual(got.map(m => m.type), ["ready"]);
  return async text => { await c.onmessage({ data: { type: "tr", id: 0, key: 1, text } }); return got.at(-1).text; };
}

test("oversetteren kan kirkeord", { skip }, async () => {
  const t = await translator("nben");
  for (const [no, en] of [["Vi er frelst av nåde.", /saved.*grace/i], ["Hun ble døpt i går.", /baptized/i], ["Herren er min hyrde.", /lord.*shepherd/i], ["Vi skal feire nattverd i dag.", /communion/i],
    ["Vi lovsynger Gud.", /praise/i], ["Konfirmantene samles.", /confirm/i], ["Og det er nådde, altså.", /grace/i], ["Vi nådde toppen.", /reached/i], ["Neste onsdag klokka sju er det møte.", /seven o'clock/i], ["Klokka sju om morgenen er det møte.", /seven/i]]) assert.match(await t(no), en);
  assert.equal(await t("  "), "");
});

test("a-former blir forstått", { skip }, async () => {
  const t = await translator("nben");
  for (const [no, en] of [["Jødefolket har vandra i ørkenen i 40 år, og nå skal de inn i landet.", /walk|wander/i], ["Vi skal vandra i lyset.", /walk in the light/i], ["Gud har elska oss først.", /loved us/i], ["David ble salva til konge.", /anointed/i],
    ["Har du merka det?", /noticed/i], ["Gud skal ha æra.", /glory|honou?r/i], ["Trua på Gud er sterk.", /^Faith/], ["Han ble trua på livet.", /threat/i], ["Kjerka er full.", /church/i], ["Vi har synda mot deg.", /sinned/i], ["Synda skiller oss fra Gud.", /sin /i]]) assert.match(await t(no), en, no);
  // substantiv med samme form skal stå i fred
  for (const [no, en] of [["Vi husker minna fra krigen.", /memor/i], ["Plaga kom over Egypt.", /plague/i], ["Barna og jenta gikk hjem.", /(children|kids).*girl/i]]) assert.match(await t(no), en, no);
});

test("er og de avgjør hva a-formen betyr", { skip }, async () => {
  const t = await translator("nben");
  for (const [no, en] of [["Det er trua som frelser deg.", /the faith that saves/i], ["De trua ham på livet.", /threatened him/i], ["Soldatene trua ham.", /threatened him/i], ["Herren er styrka mi.", /is my strength/i], ["Han er styrka vår.", /our strength/i],
    ["Presten preika lenge i dag.", /preached/i], ["Konfirmantene samles.", /^The young/], ["Preika var god.", /sermon was good/i], ["Det er landa som trenger hjelp.", /countries/i]]) assert.match(await t(no), en, no);
});

test("kirkeord modellen bommer på", { skip }, async () => {
  const t = await translator("nben");
  for (const [no, en] of [["Kristus er oppstanden.", /Christ has risen/], ["Ja, han er sannelig oppstanden.", /he has certainly risen/], ["Herren er oppstanden.", /Lord is resurrected/], ["Han er oppstanden fra de døde.", /risen from the dead/],
    ["Vi går til nattverd.", /communion/], ["Vi tar opp takkoffer.", /offering/], ["Takkofferet i dag går til misjonen.", /^The offering.*mission/], ["Skriftemål og forbønn.", /^Confession and intercession/], ["Presten lyser velsignelsen.", /gives the blessing/], ["Vi møtes på bedehuset.", /prayer house/]]) assert.match(await t(no), en, no);
});

test("Joel og Malaki får engelsk versinndeling", { skip }, async () => {
  const t = await translator("nben");
  for (const [no, vil] of [["Vi leser Joel 3,1 i dag.", "Joel 2:28"], ["Vi leser Joel 3,1–5 i dag.", "Joel 2:28-32"], ["Vi leser Joel 3 i dag.", "Joel 2:28-32"], ["Vi leser Joel 4,2 i dag.", "Joel 3:2"], ["Vi leser Joel 4 i dag.", "Joel 3"],
    ["Vi leser Malaki 3,19 i dag.", "Malachi 4:1"], ["Vi leser Malaki 3,19–24 i dag.", "Malachi 4:1-6"], ["Vi leser Malaki 3,17–20 i dag.", "Malachi 3:17-4:2"], ["Vi leser Malaki 3,10 i dag.", "Malachi 3:10"]]) assert.ok((await t(no)).replace(/–/g, "-").includes(vil), `${no} ${await t(no)}`);
});

test("alle språkene gir tekst i riktig skrift", { skip }, async () => {
  for (const [l, re] of [["uk", /[а-яіїє]{4}/i], ["pl", /ł|ą|ę|ś|z/], ["es", /gracia/i], ["ar", /[\u0600-\u06ff]{4}/], ["fa", /[\u0600-\u06ff]{4}/]]) assert.match(await (await translator("nben", "en" + l))("Vi er frelst av nåde."), re, l);
});

test("ord de to lesningene er uenige om, blir usikre", () => {
  const { c } = engine(), d = (a, b) => [...c.differs(a.split(" "), b.split(" "))];
  assert.deepEqual(d("vær modig og sterk", "vær modig og sterk"), []);
  assert.deepEqual(d("vær modig og sterk", "vær modi og sterk"), [1]);
  assert.deepEqual(d("og så døgn moses", "så døde moses"), [0, 2]);
});

test("motoren starter, finner ikke på ord i stillhet og tåler å bli lettet", async () => {
  const { c, got } = engine(), go = d => c.onmessage({ data: d });
  await go({ type: "init", threads: 1, wasm: ab(rd("m/tinyasr.wasm")), vad: ab(zlib.gunzipSync(rd("m/vad.bin"))),
    model: ab(zlib.gunzipSync(Buffer.concat([rd("m/norsk2-1.bin"), rd("m/norsk2-2.bin")]))) });
  assert.equal(got[0].type, "ready");
  await go({ type: "start", church: ["Porsgrunn"] });
  for (let i = 0; i < 40; i++) { if (i === 10 || i === 20) await go({ type: "lighten" }); await go({ type: "audio", x: new Float32Array(1600) }); }
  await go({ type: "stop" });
  assert.deepEqual(got.filter(m => m.type === "error"), []);
  assert.equal(got.at(-1).type, "stopped");
  assert.equal(got.flatMap(m => m.words || []).length, 0);
  assert.equal(got.at(-2).level, 2);
});

function bibel() { const c = { module: { exports: {} } }; vm.createContext(c); vm.runInContext(rd("bibel.js").toString(), c); return c.module.exports; }
const steder = t => [...bibel().bibelsteder(t.split(" "))].map(b => b.text);

test("bibelsteder kjennes igjen, også når boka er hørt litt feil", () => {
  for (const [t, vil] of [["Vi skal til Josfa, kapittel 1, vers 1, til og med 9, om vi", "Josva 1,1–9"], ["første Mosebok kapittel tolv, vers en til tre.", "1. Mosebok 12,1–3"], ["Han siterer 5. Mosebog 6, vers 4.", "5. Mosebok 6,4"],
    ["i Romerbrevet 8, 28.", "Romerbrevet 8,28"], ["i Romerbrevet åtte, vers tjueåtte", "Romerbrevet 8,28"], ["Salme 23 er kjent", "Salme 23"], ["Efeserbrevet 2, vers 8 og 9:", "Efeserbrevet 2,8–9"], ["Matteus 5, vers 3-12.", "Matteus 5,3–12"],
    ["andre timotøysbrev 3, vers 16.", "2. Timoteusbrev 3,16"], ["Første Johannes brev 4, vers 19", "1. Johannesbrev 4,19"], ["Johannes' åpenbaring 21, vers 4", "Johannes' åpenbaring 21,4"], ["apostlenes gjerninger 2, vers 42.", "Apostlenes gjerninger 2,42"],
    ["Fra Johannes 3,16 leser vi", "Johannes 3,16"], ["Jakobs brev kapittel 1, vers 5.", "Jakobs brev 1,5"]]) assert.deepEqual(steder(t), [vil], t);
});

test("vanlig tale blir ikke til bibelsteder", () => {
  for (const t of ["Naboen heter Lukas og er 12 år.", "Kapittel 3 i boka handler om matlaging.", "Markus 5 år kom på besøk", "Johannes og jeg gikk 3 turer", "De 3 første versene er fine", "Romerne 8 sto der", "Vi leser vers 5 på nytt",
    "Josva kapittel 99, vers 1", "Det var 3 til 400 mennesker der", "Peter 3 og Daniel 4", "I boka, kapittel 3, vers 2"]) assert.deepEqual(steder(t), [], t);
});

test("salmenummer i sangen er ikke bibelsted", () => {
  for (const t of ["Vi synger salme 42", "Nå skal vi synge salme 42, vers 1 til 3.", "Vi sang Salme 23 sist søndag", "Salme nummer 42", "Vi finner sang nummer salme 100"]) assert.deepEqual(steder(t), [], t);
  assert.deepEqual(steder("Vi har sunget. Salme 23 sier det."), ["Salme 23"]);
});

test("liturgiske lesetekster og forkortelser kjennes igjen", () => {
  for (const [t, vil] of [["Det står skrevet hos profeten Jesaja i det 9. kapittel.", "Jesaja 9"], ["Dette hellige evangelium står skrevet hos evangelisten Lukas i det 2. kapittel.", "Lukas 2"], ["hos evangelisten Matteus i det femte kapittel, vers 3.", "Matteus 5,3"],
    ["Paulus' første brev til korinterne, kapittel 13", "1. Korinterbrev 13"], ["Paulus' andre brev til Timoteus 3, vers 16.", "2. Timoteusbrev 3,16"], ["i brevet til romerne 8", "Romerbrevet 8"], ["Peters første brev 2, vers 9", "1. Petersbrev 2,9"],
    ["Apostelgjerningene 2, vers 42", "Apostlenes gjerninger 2,42"], ["Andre Johannes brev vers 6", "2. Johannesbrev 6"], ["Ruth 2, vers 3", "Rut 2,3"], ["Salmenes bok 23", "Salme 23"], ["Salme hundre og tre", "Salme 103"], ["Salme etthundreogfemti", "Salme 150"], ["Jesaja sekstien", "Jesaja 61"], ["Salme hundre og nitten, vers hundre og fem.", "Salme 119,105"],
    ["1 Kor 13", "1. Korinterbrev 13"], ["Les 1. Kor. 13 hjemme.", "1. Korinterbrev 13"], ["Joh 3,16", "Johannes 3,16"], ["Joh. 3,16.", "Johannes 3,16"], ["1 Joh 4,19", "1. Johannesbrev 4,19"], ["Rom 8,28", "Romerbrevet 8,28"], ["Matt 5,3", "Matteus 5,3"], ["Apg 2,42", "Apostlenes gjerninger 2,42"], ["Sal 23", "Salme 23"], ["Jer. 29,11", "Jeremia 29,11"],
    ["Første Johannes 4, vers 19", "1. Johannesbrev 4,19"], ["Joel 4, vers 2", "Joel 4,2"], ["Obadja vers 3", "Obadja 3"], ["Filemon vers 6", "Filemon 6"], ["Judas brev vers 3", "Judas 3"]]) assert.deepEqual(steder(t), [vil], t);
});

test("falske bibelsteder", () => {
  for (const t of ["Kong Salomos 3 sønner", "For det andre Peter 3 ganger", "den andre Samuel 2 ganger", "Jesaja 6 år", "Hosea 6 uker", "Mikal kapittel 3", "i samme kapittel 3, vers 5", "Markus 5 år kom på besøk",
    "Møtet er i rom 8", "Rom 8 er ledig", "Vi sitter i sal 2", "Sangkoret har 2 kor 3 ganger", "Judas 30 sølvpenger", "Judas vers 3", "Filemon 1 kom"]) assert.deepEqual(steder(t), [], t);
  assert.deepEqual(steder("For det første, Johannes 3,16 sier det."), ["Johannes 3,16"]);
});

test("ordlisten har plass i motoren", () => { const k = bibel().KIRKEORD; assert.ok(k.length <= 32); assert.equal(new Set(k).size, k.length); });

test("bare ord fra listen og bibelsteder lånes fra kontrollen", () => {
  const { c } = engine(), w = t => t.split(" ").filter(Boolean).map(x => ({ t: x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""), w: x }));
  vm.runInContext('list = new Set(["josva", "betania"])', c);
  const f = (a, b, før = "") => JSON.parse(JSON.stringify(c.borrow(w(a), w(b), w(før))));
  assert.deepEqual(f("vi skal til Josfa, kapittel 1", "vi skal til Josva kapittel 1"), [{ at: 3, n: 1, words: ["Josva"] }]);
  assert.deepEqual(f("han sa til dem", "han så til dem"), []);
  assert.deepEqual(f("dette er slutt", "dette er slutt Romerbrevet 8 vers 28"), [{ at: 3, n: 0, words: ["Romerbrevet", "8", "vers", "28"] }]);
  assert.deepEqual(f("kom hit", "Betania kom hit", "i Betania"), []);
});

test("bibelsteder får riktig bok på andre språk", { skip }, async () => {
  const en = await translator("nben");
  for (const [no, vil] of [["Det står i 5. Mosebok 6,4.", "Deuteronomy 6:4"], ["Vi skal til Josva 1,1–9.", "Joshua 1:1-9"], ["Les Jakobs brev 1,5 i dag.", "James 1:5"], ["Vi leser Salme 23 sammen.", "Psalm 23"]]) assert.ok((await en(no)).replace("–", "-").includes(vil), no);
  const ar = await translator("nben", "enar"); assert.match(await ar("Vi leser fra Job 3,5 i dag."), /أيوب/);
  const pl = await translator("nben", "enpl"); assert.match(await pl("Vi leser fra Job 3,5 i dag."), /Hioba/);
});

test("bibelsteder blir like når ordene kommer litt etter litt", () => {
  const { references } = bibel(), ord = "Vi skal til Josfa, kapittel 1, vers 1, til og med 9, om vi leser. I dag ser vi på første Mosebok kapittel 12, vers 3. Paulus skriver i Romerbrevet 8, 28. Teksten står i Salme 23. Vi finner det i Matteus 5, vers 3-12. Han siterer 5. Mosebok 6, vers 4. Slutt på det hele nå".split(" ");
  const vil = "Vi skal til Josva 1,1–9, om vi leser. I dag ser vi på 1. Mosebok 12,3. Paulus skriver i Romerbrevet 8,28. Teksten står i Salme 23. Vi finner det i Matteus 5,3–12. Han siterer 5. Mosebok 6,4. Slutt på det hele nå";
  for (const n of [1, 2, 3, 5, 7, 11, ord.length]) for (const bak of [16, 17, 19, 22]) {
    const w = [];
    for (let i = 0; i < ord.length; i += n) { const f = w.length; for (const o of ord.slice(i, i + n)) w.push({ raw: o, text: o }); references(w, Math.max(0, f - bak)); }
    assert.equal(w.map(x => x.text).filter(Boolean).join(" "), vil, `${n} om gangen, ${bak} tilbake`);
  }
});
