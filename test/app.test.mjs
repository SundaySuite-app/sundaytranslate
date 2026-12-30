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

test("skriptene har gyldig syntaks", () => { for (const f of ["app.js", "engine.js", "helper.js"]) new vm.Script(rd(f).toString()); });

test("nedlastingsmåleren kjenner riktig modellstørrelse", () => {
  const n = Number(/MODEL_BYTES = (\d+)/.exec(rd("app.js"))[1]);
  assert.equal(rd("m/norsk2-1.bin").length + rd("m/norsk2-2.bin").length, n);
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
