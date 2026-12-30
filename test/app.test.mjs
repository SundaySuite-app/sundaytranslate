import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import vm from "node:vm"; import zlib from "node:zlib"; import { fileURLToPath } from "node:url";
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

test("skriptene har gyldig syntaks", () => { for (const f of ["app.js", "engine.js", "helper.js", "oversett.js", "o/bergamot.js"]) new vm.Script(rd(f).toString()); });

test("nedlastingsmåleren kjenner riktig modellstørrelse", () => {
  const n = Number(/MODEL_BYTES = (\d+)/.exec(rd("app.js"))[1]);
  assert.equal(rd("m/norsk2-1.bin").length + rd("m/norsk2-2.bin").length, n);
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
  await go({ type: "start", names: "Porsgrunn misjonskirke" });
  for (let i = 0; i < 40; i++) { if (i === 10 || i === 20) await go({ type: "lighten" }); await go({ type: "audio", x: new Float32Array(1600) }); }
  await go({ type: "stop" });
  assert.deepEqual(got.filter(m => m.type === "error"), []);
  assert.equal(got.at(-1).type, "stopped");
  assert.equal(got.flatMap(m => m.words || []).length, 0);
  assert.equal(got.at(-2).level, 2);
});
