"use strict";
// SundayTranslate: tinyasr skriver norsk tale på mobilen, og Firefox sin motor oversetter den der. Lyd og tekst sendes aldri.
// Ferdig tekst vises først når hele setningen er hørt; foreløpig tekst står for seg selv nederst.
const $ = id => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const KEY = "st.siste", CACHE = "tinyasr-c2e03f2-norsk2";
const MODEL = ["/m/norsk2-1.bin", "/m/norsk2-2.bin"], MODEL_BYTES = 38252288;
const TKEY = "st.sprak", OCACHE = "oversett-ff3.0", ENGINE_BYTES = 1779342, NBEN_BYTES = 15672887;
// Språkene er prøvd på norske kirkesetninger. bytes er størrelsen på fila fra engelsk til språket.
const LANGS = {
  en: { name: "English", bytes: 0 },
  uk: { name: "Українська", bytes: 24271497 },
  pl: { name: "Polski", bytes: 24210895 },
  es: { name: "Español", bytes: 24745874 },
  ar: { name: "العربية", bytes: 24325372 },
  fa: { name: "فارسی", bytes: 14980420 },
};
const show = id => ["start", "load", "listen", "done"].forEach(s => { $(s).hidden = s !== id; });
const no = (v, d = 1) => v.toFixed(d).replace(".", ",");
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const norm = t => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const dirOf = l => l === "ar" || l === "fa" ? "rtl" : "ltr";
const local = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: k => { try { localStorage.removeItem(k); } catch {} } };

let worker = null, threads = 1, run = null, last = null, translator = null, trLang = "", wake = null, size = Number(local.get("st.str")) || 28, busy = false;

function message(t) { $("msg").textContent = t; $("msg").hidden = !t; }

// ---- motor og modell ----
// Kommer det ingen nye byte på 20 sekunder, eller motoren ikke blir klar på et minutt, gir vi opp. «Avbryt» stopper alt med en gang.
const STILLE_MS = 20000, KLAR_MS = 60000;
let stopLoad = new AbortController(), asr = null, asrGot = 0, progress = () => {}, trGen = 0;
const aborted = () => new DOMException("avbrutt", "AbortError");
const abortable = (p, signal) => new Promise((res, rej) => {
  const stop = () => rej(aborted());
  if (signal.aborted) stop(); else signal.addEventListener("abort", stop, { once: true });
  p.then(res, rej).finally(() => signal.removeEventListener("abort", stop));
});
async function download(url, onBytes, signal) {
  if (signal.aborted) throw aborted();
  const ac = new AbortController(), stop = () => ac.abort(), parts = [];
  let timer, stalled = false;
  const wait = () => { clearTimeout(timer); timer = setTimeout(() => { stalled = true; ac.abort(); }, STILLE_MS); };
  signal.addEventListener("abort", stop);
  try {
    wait();
    const r = await fetch(url, { signal: ac.signal });
    if (r.redirected) throw new Error("Fila finnes ikke ennå. Prøv igjen om et minutt.");
    if (!r.ok) throw new Error(`Nedlastingen stoppet med feil ${r.status}.`);
    const rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; wait(); parts.push(value); onBytes(value.length); }
    return new Blob(parts);
  } catch (e) { throw stalled ? new Error("Nedlastingen stoppet opp.") : e; }
  finally { clearTimeout(timer); signal.removeEventListener("abort", stop); }
}
async function cached(url, onBytes, signal, name = CACHE) {
  const store = await (self.caches ? caches.open(name).catch(() => null) : null);
  const hit = store && await store.match(url);
  if (hit) { const b = await hit.arrayBuffer(); onBytes(b.byteLength); return b; }
  const blob = await download(url, onBytes, signal);
  if (store) await store.put(url, new Response(blob)).catch(() => {});  // full lagring: hentes på nytt neste gang
  return blob.arrayBuffer();
}
const gunzip = parts => new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
// vad.bin og wasm-filene ligger i samme lager som modellen. Endres de, må CACHE få nytt navn.
const small = (u, signal) => cached(u, () => {}, signal);
const pick = async (n, signal) => { const b = await small(`/m/${n}-relaxed.wasm`, signal); return WebAssembly.validate(b) ? b : small(`/m/${n}.wasm`, signal); };
// Venter til en worker melder «ready».
function ready(w, signal, why) {
  let timer;
  return abortable(new Promise((res, rej) => {
    timer = setTimeout(() => rej(new Error("Klargjøringen tok for lang tid.")), KLAR_MS);
    w.onerror = e => rej(new Error(e.message || why));
    w.onmessage = e => { if (e.data.type === "ready") res(e.data); else if (e.data.type === "error") rej(new Error(e.data.text)); };
  }), signal).finally(() => clearTimeout(timer));
}

async function boot(lang, signal) {
  const needAsr = !worker, needTr = lang && trLang !== lang;
  const total = (needAsr ? MODEL_BYTES : 0) + (needTr ? ENGINE_BYTES + NBEN_BYTES + LANGS[lang].bytes : 0);
  let got = 0;
  const step = n => {
    got += n;
    $("dl").style.width = Math.min(100, got / total * 100) + "%";
    $("dlt").textContent = got >= total ? "Gjør klar …" : `${Math.round(got / 1e6)} av ${Math.round(total / 1e6)} MB`;
  };
  $("dlh").textContent = lang ? `Henter norsk og ${LANGS[lang].name} til mobilen` : "Henter norsk til mobilen";
  if (!lang) dropTranslator();
  await abortable(Promise.all([needAsr && loadAsr(step, signal), needTr && bootTr(lang, step, signal)]), signal);
}
// Motoren startes bare én gang: et nytt forsøk venter på den som alt er på vei.
function loadAsr(step, signal) {
  progress = step;
  if (asr) { step(asrGot); return asr; }
  asrGot = 0;
  const p = asr = bootAsr(n => { asrGot += n; progress(n); }, signal);
  p.catch(() => { if (asr === p) asr = null; });
  return p;
}
function dropTranslator() { translator?.terminate(); translator = null; trLang = ""; }
async function bootTr(lang, step, signal) {
  dropTranslator();
  const gen = ++trGen, pairs = ["nben"].concat(lang === "en" ? [] : ["en" + lang]), names = ["bergamot", ...pairs];
  const [wasm, ...bufs] = await Promise.all(names.map(async n => gunzip([await cached(`/o/${n}.bin`, step, signal, OCACHE)])));
  const w = new Worker("/oversett.js");
  try {
    const ok = ready(w, signal, "oversetteren startet ikke");
    w.postMessage({ type: "init", wasm, models: pairs.map((pair, i) => ({ pair, buf: bufs[i] })) }, [wasm, ...bufs]);
    await ok;
  } catch (e) { w.terminate(); throw e; }
  if (gen !== trGen) return w.terminate();  // et nyere forsøk har tatt over
  w.onmessage = onTranslated;
  w.onerror = e => translatorFailed(e.message || "ukjent feil");
  translator = w; trLang = lang;
}
async function bootAsr(step, signal) {
  const isolated = self.crossOriginIsolated && typeof SharedArrayBuffer === "function";
  const want = Math.max(1, Number(Q.get("trader")) || (isolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1));
  const [parts, vadGz, wasm, mt, helper] = await Promise.all([
    Promise.all(MODEL.map(u => cached(u, step, signal))), small("/m/vad.bin", signal), pick("tinyasr", signal),
    isolated && want > 1 ? pick("tinyasr-mt", signal).catch(() => null) : null, download("/helper.js", () => {}, signal).then(b => b.text()),
  ]);
  const [model, vad] = await Promise.all([gunzip(parts), gunzip([vadGz])]);
  const w = new Worker("/engine.js");
  try {
    const ok = ready(w, signal, "motoren startet ikke");
    w.postMessage({ type: "init", wasm, mt, model, vad, helper, threads: want }, [wasm, model, vad].concat(mt ? [mt] : []));
    threads = (await ok).threads;
  } catch (e) { w.terminate(); throw e; }
  w.onmessage = onEngine;
  w.onerror = e => fail(e.message || "ukjent feil");
  worker = w;
}

// ---- mikrofon (48 kHz -> 16 kHz i worklet, samme metode som tinyasr sin demo) ----
const PROC = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.t=0;this.p=0;this.q=0;this.o=[]}
process(i){const c=i[0][0];if(!c)return true;const r=this.r,n=c.length,x=new Float32Array(n);
for(let j=0;j<n;j++){const a=j>0?c[j-1]:this.p,b=c[j],d=j+1<n?c[j+1]:c[j];x[j]=r>=2?(a+b+d)/3:b}
let t=this.t;while(t<n-1){const k=Math.floor(t),f=t-k,a=k<0?this.q:x[k];this.o.push(a+(x[k+1]-a)*f);t+=r}
this.t=t-n;this.p=c[n-1];this.q=x[n-1];
if(this.o.length>=640){const o=Float32Array.from(this.o);this.o=[];this.port.postMessage(o,[o.buffer])}return true}}
registerProcessor("p",P)`;
async function openMic(raw, onChunk) {
  // mikrofonen og AudioContext bes om i selve trykket, før noe annet får ta tid
  const asked = navigator.mediaDevices.getUserMedia({ audio: raw ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : true });
  let ctx, stream;
  try {
    ctx = new AudioContext();
    ctx.resume().catch(() => {});
    stream = await asked;
    const url = URL.createObjectURL(new Blob([PROC], { type: "text/javascript" }));
    await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(ctx, "p");
    node.port.onmessage = e => onChunk(e.data);
    ctx.createMediaStreamSource(stream).connect(node);
    // svarer lyden aldri, går vi videre: vakten i tick() ser at det ikke kommer noe
    if (ctx.state !== "running") await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 3000))]);
  } catch (e) { asked.then(s => s.getTracks().forEach(t => t.stop()), () => {}); ctx?.close(); throw e; }
  const track = stream.getAudioTracks()[0], wakeUp = () => ctx.resume().catch(() => {});
  track.onended = () => event("mikrofonen ble koblet fra");
  track.onmute = () => event("mikrofonen ble dempet av mobilen");
  track.onunmute = () => { event("mikrofonen er tilbake"); wakeUp(); };
  ctx.onstatechange = () => { if (run && ctx.state !== "closed") { event("lyd: " + ctx.state); if (ctx.state !== "running") wakeUp(); } };
  return { stream, ctx };
}
function closeMic(m) { if (!m) return; m.ctx.onstatechange = null; m.stream.getTracks().forEach(t => { t.onended = t.onmute = t.onunmute = null; t.stop(); }); m.ctx.close(); }

// ---- vakt over mikrofonen ----
const MIC = ["", "Mikrofonen stoppet. Prøver igjen …", "Mikrofonen stoppet. Trykk Lytt for å starte igjen.", "Mikrofonen gir ingen lyd. Trykk Lytt for å prøve igjen."];
function micState(r, s) { r.micState = s; $("mikfeil").hidden = !s; $("mikt").textContent = MIC[s]; $("mikgo").hidden = s < 2; }
async function reopen(r) {
  const gen = ++r.micGen;
  closeMic(r.mic); r.mic = null; r.dead = 0; r.opening = true;
  try {
    const m = await openMic(r.raw, onChunk);
    if (run !== r || r.stopping || gen !== r.micGen) return closeMic(m);
    r.mic = m; r.dead = 0; r.opening = false;
  } catch (e) {
    event("mikrofonfeil: " + e.name);
    if (run === r && gen === r.micGen) { r.opening = false; micState(r, 2); }
  }
}
// Kommer det ingen lyd på tre sekunder (12 tikk), åpnes mikrofonen én gang til. Hjelper ikke det, sier vi fra.
function watch(r) {
  if (!r.useMic || r.stopping) return;
  if (r.fed > r.fedSeen) {
    r.fedSeen = r.fed; r.dead = 0;
    if (r.micState && !(r.micState === 3 && r.peak < 0.001)) micState(r, 0);
    return;
  }
  if (document.hidden) { r.dead = 0; return; }
  if (++r.dead < (r.opening ? 40 : 12) || r.micState >= 2) return;
  if (r.micState) return micState(r, 2);
  event("mikrofonen stoppet, prøver igjen");
  micState(r, 1); reopen(r);
}

// ---- hold skjermen våken ----
// Må startes av selve trykket. Virker ikke nettleserens egen lås, spilles en lydløs film: den holder også skjermen på.
const notes = [];
async function keepAwake() {
  try {
    wake = await navigator.wakeLock.request("screen");
    wake.onrelease = () => { wake = null; };
    return;
  } catch (e) { event("skjermlås: " + (e.name || "finnes ikke")); }
  const v = $("vaken");
  try {
    v.ontimeupdate = () => { if (v.currentTime > 6) v.currentTime = Math.random(); };
    await v.play(); event("skjermen holdes våken med film");
  } catch (e) { event("film: " + e.name); }
}
function sleepAgain() { wake?.release().catch(() => {}); wake = null; const v = $("vaken"); v.ontimeupdate = null; v.pause(); }
document.addEventListener("visibilitychange", () => {
  if (!run) return;
  event(document.hidden ? "siden ble skjult" : "siden er synlig igjen");
  save();
  if (!document.hidden) { if (!wake) keepAwake(); run.dead = 0; run.mic?.ctx.resume().catch(() => {}); }
});

// ---- lytting ----
function event(t) { const l = run ? run.log : notes; if (l.length < 200) l.push(run ? `${clock((Date.now() - run.t0) / 1000)} ${t}` : t); }
function fresh() {
  return { t0: Date.now(), useMic: false, raw: true, micState: 0, micGen: 0, dead: 0, fedSeen: 0, opening: false, fed: 0, heard: 0, busyMs: 0, bytes: 0, lag: 0, maxLag: 0, late: 0, level2: 0, minutes: [], words: [], paras: [], log: notes.splice(0), lang: "", key: Math.random(), sents: [], waiting: 0, trMs: 0, trMax: 0, trN: 0, trBytes: 0, pv: "", pvSent: null, pvOff: false, mic: null, peak: 0, quiet: 0, stopping: false, lent: 0 };
}
function onChunk(x) {
  if (!run || run.stopping) return;
  let p = 0, e = 0;
  for (const v of x) { p = Math.max(p, Math.abs(v)); e += v * v; }
  run.peak = Math.max(run.peak, p);
  run.level = Math.sqrt(e / x.length);
  run.fed += x.length / 16000;
  worker.postMessage({ type: "audio", x }, [x.buffer]);
}
// Noen mobiler gir bare stillhet uten nettleserens egen lydbehandling: åpne på nytt med den på.
async function checkSilent(r) {
  if (run !== r || r.stopping || r.peak >= 0.001 || !r.mic) return;
  event("ingen lyd, prøver mikrofonen med nettleserens lydbehandling");
  r.raw = false;
  await reopen(r);
  setTimeout(() => { if (run === r && !r.stopping && r.mic && r.peak < 0.001) micState(r, 3); }, 3000);
}
async function start(mic = true) {
  if (busy || run) return false;
  busy = true;
  const signal = stopLoad.signal;
  let m = null;
  const quit = t => { closeMic(m); sleepAgain(); show("start"); message(signal.aborted ? "" : t); return false; };
  try {
    message(""); keepAwake(); show("load");
    const lang = LANGS[$("lang").value] ? $("lang").value : "";
    local.set(TKEY, lang);
    $("dlh").textContent = "Venter på mikrofonen"; $("dlt").textContent = ""; $("dl").style.width = "0";
    // mikrofonen først: da kommer spørsmålet med en gang, og et nei koster ingen nedlasting
    if (mic) {
      const asked = openMic(true, onChunk);
      try { m = await abortable(asked, signal); }
      catch (e) {
        asked.then(closeMic, () => {});
        return quit(e.name === "NotAllowedError" ? "Mikrofonen er sperret. Gi siden lov til å bruke mikrofonen i nettleseren, og prøv igjen." : `Fikk ikke åpnet mikrofonen. (${e.name})`);
      }
    }
    try { await boot(lang, signal); }
    catch (e) { return quit(`Fikk ikke gjort klar språket. Sjekk nettet og prøv igjen. Feil: ${e.message}`); }
    if (signal.aborted) return quit("");
    // be nettleseren om å ikke rydde bort modellen
    if (!local.get("st.lager")) { local.set("st.lager", "1"); navigator.storage?.persist?.().catch(() => {}); }
    [...$("text").querySelectorAll(".para")].forEach(p => p.remove());
    $("dir").textContent = lang ? LANGS[lang].name : "Norsk";
    $("orig").hidden = !lang; $("trfail").hidden = true; $("nowt").lang = lang || "no"; $("nowt").dir = dirOf(lang);
    $("hint").hidden = false; $("nowt").textContent = ""; $("newest").hidden = true;
    $("stop").disabled = false; $("stop").textContent = "Stopp";
    const r = fresh(); r.mic = m; r.useMic = mic; r.lang = lang;
    micState(r, 0);
    worker.postMessage({ type: "start", church: KIRKEORD });
    run = r; show("listen");
    if (mic) setTimeout(() => checkSilent(r), 2500);
    r.timer = setInterval(tick, 250);
    return true;
  } finally { busy = false; }
}
function tick() {
  const r = run; if (!r) return;
  const lag = Math.max(0, r.fed - r.heard); r.lag = lag; r.maxLag = Math.max(r.maxLag, lag);
  const secs = (Date.now() - r.t0) / 1000;
  $("lvl").style.transform = `scaleX(${Math.min(1, Math.max(0, (20 * Math.log10((r.level || 0) + 1e-6) + 60) / 50))})`;
  r.quiet = (r.level || 0) < 0.002 ? r.quiet + 1 : 0;
  watch(r);
  $("info").textContent = r.stopping ? "Fullfører" : r.micState ? "Lytter ikke" : lag > 30 ? `Mobilen henger ${Math.round(lag)} sekunder etter` : r.quiet > 40 ? "Hører lite. Flytt mobilen nærmere." : `Lytter ${clock(secs)}`;
  // henger motoren etter i ti sekunder, slår vi av det som kan unnværes
  r.late = lag > 4 ? r.late + 1 : 0;
  if (r.late > 40 && r.level2 < 2 && !r.stopping) { r.late = 0; r.level2++; event(r.level2 === 1 ? "treg mobil: uten gule ord" : "treg mobil: uten foreløpig tekst"); worker.postMessage({ type: "lighten" }); if (r.level2 === 2) $("nowt").textContent = ""; }
  const min = Math.floor(secs / 60);
  if (r.minutes.length <= min) r.minutes.push({ lag: 0, mb: 0, load: 0, b0: r.busyMs, h0: r.heard });
  const m = r.minutes[min];
  if (m) { m.lag = Math.max(m.lag, lag); m.mb = Math.round(r.bytes / 1048576); m.load = (r.busyMs - m.b0) / 1000 / Math.max(0.5, r.heard - m.h0); }
  if (!r.saved || Date.now() - r.saved > 5000) save();
}

// ---- tekst ----
const ENDS = /[.!?…]["»”]?$/;
// «1.» foran Mosebok avslutter ingen setning. Uten neste ord vet vi det ikke ennå.
const NUMBERED = /^(mosebok|samuel|konge|krønike|korint|tessalonik|timot|peter|johannes)/i;
const isEnd = (words, i) => ENDS.test(words[i].raw ?? words[i].text) && !(/^[1-5]\.$/.test(words[i].raw) && (!words[i + 1] || NUMBERED.test(words[i + 1].raw)));
// Ord lånt fra ordlisten får listens store eller små bokstav, og tegnet som sto der fra før.
const PROPER = new Map(KIRKEORD.map(w => [norm(w), /brev|bok$/.test(w) ? "" : w]));
function borrowed(r, f) {
  const old = f.n ? r.words[f.id + f.n - 1].raw : "", start = !f.id || isEnd(r.words, f.id - 1);
  const ws = f.text.split(" ").map((w, i) => { const p = PROPER.get(norm(w)); return p && !(i === 0 && start) ? w.replace(/[\p{L}\p{N}-]+/u, p) : w; });
  let t = ws.join(" ");
  if (f.n) t = t.replace(/[.,:;!?…]+$/, "") + (/[.,:;!?…]+$/.exec(old)?.[0] || "");
  if (start) t = t[0].toUpperCase() + t.slice(1);
  if (f.n) { r.words[f.id].raw = t; for (let i = 1; i < f.n; i++) r.words[f.id + i].raw = ""; return; }
  // motoren hoppet over ordene: heng dem på ordet ved siden av
  if (f.at || !r.words[f.id]) r.words[f.id - 1].raw += " " + t; else r.words[f.id].raw = t + " " + r.words[f.id].raw;
}
// Nytt avsnitt ved pause etter en setning, eller når avsnittet er blitt langt.
function group(words, paras = []) {
  const from = paras.length ? paras[paras.length - 1].at(-1) + 1 : 0;
  for (let i = from; i < words.length; i++) {
    const p = paras.at(-1), prev = i && words[i - 1];
    if (!p || (isEnd(words, i - 1) && (words[i].start - prev.end > 1.2 || p.length > 45))) paras.push([i]); else p.push(i);
  }
  return paras;
}
function fill(el, words, ids) {
  el.replaceChildren();
  let mark = null;
  let k = 0;
  ids.forEach(id => {
    const w = words[id]; if (!w.text) return;
    const gap = k++ && !w.join ? " " : "";
    if (w.unsure) {
      if (!mark) { if (gap) el.append(gap); mark = document.createElement("mark"); el.append(mark); mark.append(w.text); } else mark.append(gap + w.text);
    } else if (w.ref) { mark = null; el.append(gap, Object.assign(document.createElement("b"), { textContent: w.text })); }
    else { mark = null; el.append(gap + w.text); }
  });
}
// Setninger er det som oversettes. Den siste kan vokse til den får punktum, og oversettes da på nytt.
function sentences(words, sents) {
  const changed = new Set();
  let i = sents.length ? sents.at(-1).to + 1 : 0;
  if (i && i < words.length && isEnd(words, i - 1)) sents.at(-1).closed = true;
  for (; i < words.length; i++) {
    let q = sents.at(-1);
    if (!q || q.closed) { q = { from: i, to: i, closed: false, tr: null }; sents.push(q); }
    q.to = i; q.closed = isEnd(words, i) || q.to - q.from >= 39;
    changed.add(sents.length - 1);
  }
  return changed;
}
const join = (words, from, to) => words.slice(from, to + 1).filter(w => w.text).map((w, k) => (k && !w.join ? " " : "") + w.text).join("");
const within = (r, ids) => r.sents.filter(q => q.from >= ids[0] && q.from <= ids.at(-1));
// En oversatt setning er gul når minst hvert fjerde ord i den norske var usikkert.
const shaky = (r, q) => { let n = 0; for (let i = q.from; i <= q.to; i++) if (r.words[i].unsure) n++; return n && n / (q.to - q.from + 1) >= 0.25; };
function paint(div, r, ids) {
  const no = document.createElement("p"); no.lang = "no"; fill(no, r.words, ids);
  if (!r.lang) return div.replaceChildren(no);
  const p = document.createElement("p"); p.lang = r.lang; p.dir = dirOf(r.lang); no.className = "orig";
  for (const q of within(r, ids)) {
    if (!q.tr) continue;
    if (p.childNodes.length) p.append(" ");
    if (shaky(r, q)) p.append(Object.assign(document.createElement("mark"), { textContent: q.tr })); else p.append(q.tr);
  }
  div.replaceChildren(p, no);
}
function repaint(dirty) {
  if (!dirty.size) return;
  const r = run, box = $("text"), atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 60, ps = box.getElementsByClassName("para"), tall = box.scrollHeight;
  while (ps.length < r.paras.length) box.append(Object.assign(document.createElement("div"), { className: "para" }));
  dirty.forEach(i => paint(ps[i], r, r.paras[i]));
  if (atEnd) box.scrollTop = box.scrollHeight; else if (box.scrollHeight > tall) $("newest").hidden = false;
}
const paraOf = (r, id) => r.paras.findIndex(p => p.at(-1) >= id);
function apply(m) {
  const r = run, dirty = new Set(), paint = new Set();
  for (const w of m.words) {
    r.words.push({ raw: w.text, text: w.text, start: w.start, end: w.end, join: w.join });
  }
  for (const id of m.unsure) if (r.words[id]) { r.words[id].unsure = true; dirty.add(id); }
  for (const f of m.fixes) { borrowed(r, f); for (let i = 0; i < f.n; i++) delete r.words[f.id + i].unsure; r.lent++; }
  const first = Math.min(r.words.length - m.words.length, ...m.unsure, ...m.fixes.map(f => f.id - 1)), changed = r.words.length ? references(r.words, Math.max(0, first - 16)) : [];
  changed.forEach(i => dirty.add(i));
  if (m.words.length) {
    const n = r.paras.length; group(r.words, r.paras); for (let i = Math.max(0, n - 1); i < r.paras.length; i++) paint.add(i);
    $("hint").hidden = true;
  }
  if (r.lang) {
    const again = m.words.length ? sentences(r.words, r.sents) : new Set();
    for (const id of changed) { const i = r.sents.findIndex(q => q.to >= id); if (i >= 0) again.add(i); }
    again.forEach(i => { const q = r.sents[i]; r.waiting++; translator.postMessage({ type: "tr", key: r.key, id: i, text: join(r.words, q.from, q.to) }); });
  }
  dirty.forEach(id => paint.add(paraOf(r, id)));
  repaint(paint);
  if (m.preview !== undefined) { r.pv = m.preview; if (r.lang) previewTr(); else $("nowt").textContent = m.preview; }
}
// Den foreløpige teksten oversettes bare når forrige er ferdig, så den aldri lager kø for den ferdige.
function previewTr() {
  const r = run;
  if (!r.pv || r.pvOff) { $("nowt").textContent = ""; return; }
  if (r.pvSent !== null || !translator) return;
  r.pvSent = r.pv; translator.postMessage({ type: "tr", key: r.key, id: -1, text: r.pv });
}
function onTranslated(e) {
  const m = e.data, r = run;
  if (m.type === "error") return translatorFailed(m.text);
  if (!r || m.type !== "tr" || m.key !== r.key || !r.lang) return;
  r.trBytes = Math.max(r.trBytes, m.bytes);
  if (m.id < 0) {
    const sent = r.pvSent; r.pvSent = null;
    if (m.ms > 700) { r.pvOff = true; event("treg mobil: uten foreløpig oversettelse"); }
    if (!r.stopping) { $("nowt").textContent = r.pv && !r.pvOff ? m.text : ""; if (r.pv !== sent) previewTr(); }
    return;
  }
  r.waiting--; r.trN++; r.trMs += m.ms; r.trMax = Math.max(r.trMax, m.ms);
  r.sents[m.id].tr = m.text;
  repaint(new Set([paraOf(r, r.sents[m.id].from)]));
  if (r.finished && !r.waiting) end("ferdig");
}
// Stopper oversetteren, fortsetter lyttingen på norsk.
function translatorFailed(t) {
  dropTranslator();
  const r = run; if (!r || !r.lang) return;
  event("oversetteren stoppet: " + t);
  r.lang = ""; r.waiting = 0; r.sents = [];
  $("dir").textContent = "Norsk"; $("orig").hidden = true; $("trfail").hidden = false; $("nowt").lang = "no"; $("nowt").dir = "ltr"; $("nowt").textContent = r.pv;
  repaint(new Set(r.paras.keys()));
  if (r.finished) end("ferdig");
}
$("text").addEventListener("scroll", () => { const b = $("text"); if (b.scrollTop + b.clientHeight >= b.scrollHeight - 60) $("newest").hidden = true; }, { passive: true });
$("newest").onclick = () => { $("text").scrollTop = $("text").scrollHeight; };
function onEngine(e) {
  const m = e.data;
  if (m.type === "error") return fail(m.text);
  if (!run) return;
  if (m.type === "text") { run.heard = m.heard; run.busyMs = m.busyMs; run.bytes = Math.max(run.bytes, m.bytes); apply(m); }
  else if (m.type === "stopped") {
    const r = run; apply(m); r.finished = true;
    if (!r.waiting) end("ferdig"); else setTimeout(() => { if (run === r) { event("oversettelsen ble ikke ferdig"); end("ferdig"); } }, 8000);
  }
}
function fail(t) {
  worker?.terminate(); worker = null; asr = null;
  if (run) { event("feil: " + t); end("feil"); } else { sleepAgain(); show("start"); message("Noe gikk galt. Prøv igjen. Feil: " + t); }
}

// ---- slutt og lagring ----
function result(state) {
  const r = run, secs = (Date.now() - r.t0) / 1000;
  return { state, when: new Date(r.t0).toISOString(), secs, fed: r.fed, heard: r.heard, busyMs: r.busyMs, bytes: r.bytes, maxLag: r.maxLag, endLag: r.lag, threads, minutes: r.minutes.map(({ lag, mb, load }) => ({ lag, mb, load })), log: r.log, words: r.words, lang: r.lang, sents: r.sents, lent: r.lent, trMs: r.trMs, trMax: r.trMax, trN: r.trN, trBytes: r.trBytes, ua: navigator.userAgent };
}
function save(state = "avbrutt") { if (run) { run.saved = Date.now(); if (run.words.length || state !== "avbrutt") local.set(KEY, JSON.stringify(result(state))); } }
function stop() {
  if (!run || run.stopping) return;
  run.stopping = true; run.lagAtStop = run.lag; $("stop").disabled = true; $("stop").textContent = "Fullfører …";
  closeMic(run.mic); run.mic = null; micState(run, 0);
  worker.postMessage({ type: "stop" });
}
function end(state) {
  if (run.stopping) run.lag = run.lagAtStop;
  clearInterval(run.timer); closeMic(run.mic); save(state); last = result(state); run = null; sleepAgain();
  results(last);
  if (state === "feil") { $("all").prepend(Object.assign(document.createElement("div"), { className: "note", textContent: "Lyttingen stoppet av en feil. Teksten fram til da er tatt vare på.", style: "font-family:system-ui" })); }
}
const mentioned = r => [...new Set(r.words.map(w => w.ref).filter(Boolean))];
const plain = r => group(r.words).map(p => r.lang ? within(r, p).map(q => q.tr || "").join(" ") : join(r.words, p[0], p.at(-1))).join("\n\n");
function results(r) {
  show("done"); scrollTo(0, 0);
  const all = $("all"); all.replaceChildren();
  if (!r.words.length) { const p = document.createElement("p"); p.textContent = "Ingen tale ble gjenkjent. Prøv å legge mobilen nærmere."; all.append(p); }
  for (const ids of group(r.words)) { const d = document.createElement("div"); d.className = "para"; paint(d, r, ids); all.append(d); }
  const refs = mentioned(r); $("refs").hidden = !refs.length; $("reflist").replaceChildren(...refs.flatMap((t, i) => [i ? "; " : "", Object.assign(document.createElement("span"), { textContent: t, style: "white-space:nowrap" })]));
  $("orig2").hidden = !r.lang || !r.words.length;
  $("copy").textContent = "Kopier teksten"; $("diag").textContent = "Kopier med måletall"; $("copy").hidden = !r.words.length;
}
const report = r => [
  "SundayTranslate " + r.when, "Status: " + r.state, "Lyttet: " + clock(r.secs), `Lyd mottatt: ${Math.round(Math.min(1, r.fed / Math.max(1, r.secs)) * 100)} %`,
  `Lengst etter: ${no(r.maxLag)} s`, `Etter ved slutt: ${no(r.endLag)} s`, `Arbeid per sekund lyd: ${no(r.busyMs / 1000 / Math.max(1, r.heard), 2)} s`, `Minne i motoren: ${Math.round(r.bytes / 1048576)} MB`,
  `Ord: ${r.words.filter(w => w.text).length}, usikre: ${r.words.filter(w => w.text && w.unsure).length}, fra ordlisten: ${r.lent || 0}`, `Bibelsteder: ${mentioned(r).join("; ") || "ingen"}`, "Tråder: " + r.threads,
  r.lang ? `Oversatt til: ${r.lang}, ${r.trN} setninger, snitt ${Math.round(r.trMs / Math.max(1, r.trN))} ms, lengst ${Math.round(r.trMax)} ms, minne ${Math.round(r.trBytes / 1048576)} MB` : "Oversatt til: ingen", "Nettleser: " + r.ua, "",
  "Per minutt (etter / arbeid / minne):", ...r.minutes.map((m, i) => `${i + 1}: ${no(m.lag)} s / ${no(m.load, 2)} / ${m.mb} MB`), "",
  "Hendelser:", ...(r.log.length ? r.log : ["ingen"]), "", "Tekst ([usikre ord] i klammer):",
  group(r.words).map(p => p.filter(id => r.words[id].text).map(id => r.words[id].unsure ? `[${r.words[id].text}]` : r.words[id].text).join(" ")).join("\n\n"),
  ...(r.lang ? ["", "Oversettelse:", plain(r)] : []),
].join("\n");
async function copy(btn, text) {
  try { await navigator.clipboard.writeText(text); btn.textContent = "Kopiert"; }
  catch { btn.textContent = "Fikk ikke kopiert. Marker teksten selv."; }
}
$("go").onclick = () => start();
$("cancel").onclick = () => { stopLoad.abort(); stopLoad = new AbortController(); asr = null; };
$("mikgo").onclick = () => { const r = run; if (!r || r.stopping) return; if (!wake) keepAwake(); micState(r, 1); reopen(r); };
$("stop").onclick = stop;
$("again").onclick = () => { show("start"); message(""); $("oldBtn").hidden = !last; };
$("copy").onclick = () => copy($("copy"), plain(last));
$("diag").onclick = () => copy($("diag"), report(last));
$("del").onclick = () => { local.del(KEY); last = null; $("oldBtn").hidden = true; show("start"); };
$("oldBtn").onclick = () => results(last);
const zoom = d => { size = Math.min(52, Math.max(18, size + d)); document.documentElement.style.setProperty("--s", size + "px"); local.set("st.str", size); };
$("less").onclick = () => zoom(-4); $("more").onclick = () => zoom(4); zoom(0);
for (const [k, v] of Object.entries(LANGS)) $("lang").append(Object.assign(document.createElement("option"), { value: k, textContent: v.name, lang: k }));
$("lang").value = LANGS[local.get(TKEY)] ? local.get(TKEY) : "";
function original(on) { const b = $("text"), atEnd = b.scrollTop + b.clientHeight >= b.scrollHeight - 60; document.body.classList.toggle("showorig", on); if (atEnd) b.scrollTop = b.scrollHeight; for (const id of ["orig", "orig2"]) { $(id).textContent = on ? "Skjul norsk" : "Vis norsk"; $(id).setAttribute("aria-pressed", on); } }
$("orig").onclick = $("orig2").onclick = () => original(!document.body.classList.contains("showorig"));
local.del("st.navn");  // navnefeltet er borte
try {
  last = JSON.parse(local.get(KEY));
  if (last && last.words) { $("oldBtn").hidden = false; if (last.state === "avbrutt") message(`Forrige lytting ble avbrutt etter ${clock(last.secs)}. Teksten er tatt vare på.`); } else last = null;
} catch { last = null; }
if (self.caches) caches.keys().then(ks => ks.filter(k => (k.startsWith("tinyasr-") && k !== CACHE) || (k.startsWith("oversett-") && k !== OCACHE)).forEach(k => caches.delete(k))).catch(() => {});
if (!navigator.mediaDevices || !self.AudioWorkletNode || !self.DecompressionStream) { $("go").disabled = true; message("Denne nettleseren er for gammel. Oppdater mobilen, eller prøv en annen nettleser."); }

// Til testing uten mikrofon: mater et opptak gjennom samme vei som mikrofonen.
self.prove = {
  start: () => start(false), stop, get run() { return run; }, get last() { return last; }, report: () => report(last),
  async feed(pcm, speed = 1) {
    const t0 = performance.now();
    for (let i = 0; i < pcm.length && run && !run.stopping;) {
      const due = Math.min(pcm.length, Math.floor((performance.now() - t0) / 1000 * speed * 16000));
      while (i + 640 <= due) { onChunk(pcm.slice(i, i + 640)); i += 640; }
      if (due >= pcm.length) break;
      await new Promise(r => setTimeout(r, 40));
    }
  },
};
