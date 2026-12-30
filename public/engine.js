// Fra tinyasr (Apache 2.0), web/index.html @ c2e03f2. Se tinyasr-LICENSE.txt.
// Each engine has its own memory and helpers: live recognition and language ID can run concurrently.
let MEM, H = 0, ctl, runTask;
const mem = () => new Uint8Array(MEM.buffer);
function str(p) { if (!p) return null; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); }
const SPIN = 2000;  // checks before sleeping (the next step usually comes within microseconds)
function parallel_for(n, task, ctx) {
  ctl[1] = n; ctl[4] = task; ctl[5] = ctx; Atomics.store(ctl, 2, 0); Atomics.store(ctl, 3, 0);
  Atomics.add(ctl, 0, 1); Atomics.notify(ctl, 0);
  for (;;) { const i = Atomics.add(ctl, 2, 1); if (i >= n) break; runTask(task, ctx, i); }
  // every helper reports once per step (all of them started before the first): ctx is not used after this returns
  for (let k = 0, done; (done = Atomics.load(ctl, 3)) < H; k++) if (k > SPIN) Atomics.wait(ctl, 3, done, 1);
}
async function instantiate(m, name) {
  const now = () => performance.now() / 1000;
  if (m.mt && m.threads > 1 && self.crossOriginIsolated && typeof SharedArrayBuffer === "function") {
    const helpers = [];
    let src, timeout;
    try {
      MEM = new WebAssembly.Memory({ initial: 1024, maximum: 16384, shared: true });
      ctl = new Int32Array(new SharedArrayBuffer(64));  // step, n, next task, helpers done, task, ctx
      const mod = new WebAssembly.Module(m.mt);
      const ex = new WebAssembly.Instance(mod, { env: { memory: MEM, now, parallel_for } }).exports;
      runTask = ex[name + "_web_task"];
      if (!runTask) throw new Error("not a threaded build");
      const STACK = 1 << 20, alloc = ex[name + "_alloc"];
      src = URL.createObjectURL(new Blob([m.helper], { type: "text/javascript" }));
      await new Promise((resolve, reject) => {
        let up = 0;
        timeout = setTimeout(() => reject(new Error("helper startup timed out")), 10000);
        for (let k = 1; k < m.threads; k++) {
          const w = new Worker(src);
          helpers.push(w);
          w.onerror = w.onmessageerror = e => { e.preventDefault(); reject(e); };
          w.onmessage = () => { if (++up === m.threads - 1) resolve(); };
          w.postMessage({ mod, name, memory: MEM, ctl, top: alloc(STACK) + STACK, tls: alloc(ex.__tls_size.value), spin: SPIN });
        }
      });
      H = helpers.length;
      for (const w of helpers) w.onerror = w.onmessageerror = w.onmessage = null;
      return ex;
    } catch (err) {
      helpers.forEach(w => w.terminate());
      runTask = null;
      console.warn(name + ": using one thread", err);
    } finally {
      clearTimeout(timeout);
      if (src) URL.revokeObjectURL(src);
    }
  }
  const ex = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), { env: { now } }).exports;
  MEM = ex.memory;
  return ex;
}

// ---- SundayTranslate: én modell, tre lesninger av samme lyd ----
// A: grundig (beam 4), venter på hele setningen. Dette er den ferdige teksten.
// B: rask (beam 1), samme lyd. Ord der A og B er uenige, merkes som usikre.
// S: direkte lesning som bare viser foreløpig tekst mens A venter.
let x, M = 0, S = 0, A = 0, B = 0, heard = 0, busyMs = 0, level = 0, endA = 0, bWords = [], waiting = [], nextId = 0, live = [], open = [], shown = "";
const put = b => { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return p; };
const cstr = s => { const b = new TextEncoder().encode(s + "\0"); return [put(b), b.length]; };
const norm = t => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const pieces = f => { const out = []; for (let p; (p = x.tinyasr_file_next(f));) out.push(JSON.parse(str(p))); return out; };

// Ordene i a som ikke finnes i samme rekkefølge i b (lengste felles følge).
function differs(a, b) {
  const n = a.length, m = b.length, w = m + 1, t = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n) {
    if (j < m && a[i] === b[j] && t[i * w + j] === t[(i + 1) * w + j + 1] + 1) { i++; j++; }
    else if (j < m && t[i * w + j + 1] >= t[(i + 1) * w + j]) j++;
    else out.push(i++);
  }
  return out;
}
function mark(all) {
  const out = [];
  while (waiting.length && B && (all || x.tinyasr_file_position(B) >= waiting[0].end - 0.1)) {
    const p = waiting.shift(), a = p.words.map(w => norm(w.text));
    const near = bWords.filter(w => w.end > p.start - 1 && w.start < p.end + 1).map(w => norm(w.text));
    // skrev B ingenting her, vet vi ikke noe om ordene
    if (near.length) out.push(...differs(a, near).filter(i => a[i]).map(i => p.id + i));
    bWords = bWords.filter(w => w.end > p.end - 3);
  }
  if (!B) waiting = [];
  return out;
}
function step(done) {
  const words = [];
  for (const ws of pieces(A)) {
    if (!ws.length) continue;
    waiting.push({ id: nextId, words: ws, start: ws[0].start, end: ws[ws.length - 1].end });
    nextId += ws.length; endA = ws[ws.length - 1].end; words.push(...ws);
  }
  if (B) for (const ws of pieces(B)) bWords.push(...ws);
  return { words, unsure: mark(done) };
}
function events(ev) {
  for (const e of ev) {
    if (e.type === "commit") { live.push(...e.words); open = []; }
    else if (e.type === "partial") open = e.open.concat(e.tail);
  }
  live = live.filter(w => w.start >= endA - 0.05);
}
function preview() {
  const t = live.concat(open.filter(w => w.start >= endA - 0.05)).map((w, i) => (i && !w.join ? " " : "") + w.text).join("");
  if (t === shown) return undefined;
  return (shown = t);
}
function free() {
  if (S) x.tinyasr_session_free(S); if (A) x.tinyasr_file_free(A); if (B) x.tinyasr_file_free(B);
  S = A = B = 0;
}
// Treg mobil: først bort med kontrollesningen, så med den foreløpige teksten. Den ferdige teksten går alltid foran.
function lighten() {
  if (B) { x.tinyasr_file_free(B); B = 0; waiting = []; bWords = []; level = 1; }
  else if (S) { x.tinyasr_session_free(S); S = 0; live = []; open = []; level = 2; }
}
onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === "init") {
      x = await instantiate(m, "tinyasr");
      const a = new Uint8Array(m.model), v = new Uint8Array(m.vad), err = x.tinyasr_alloc(256);
      const pa = put(a), pv = put(v);
      M = x.tinyasr_load(pa, a.length, pv, v.length, err, 256);
      const why = str(err);
      x.tinyasr_dealloc(pa, a.length); x.tinyasr_dealloc(pv, v.length); x.tinyasr_dealloc(err, 256);
      if (!M) throw new Error(why || "modellen kunne ikke lastes");
      if (H) x.tinyasr_set_parallel_for(M, x.tinyasr_web_parallel_for(), 0, H + 1);
      postMessage({ type: "ready", threads: H + 1 });
    } else if (m.type === "start") {
      free(); heard = busyMs = level = endA = nextId = 0; bWords = []; waiting = []; live = []; open = []; shown = "";
      const [l, n] = cstr("no-Bokmål"), err = x.tinyasr_alloc(512);
      mem()[err] = 0;
      A = x.tinyasr_file_new(M, l, 4, err, 512);
      B = x.tinyasr_file_new(M, l, 1, err, 512);
      S = x.tinyasr_session_new(M, l, x.tinyasr_clock(), 1, 1, err, 512);
      const why = str(err);
      x.tinyasr_dealloc(l, n); x.tinyasr_dealloc(err, 512);
      if (!S || !A || !B) throw new Error(why || "kunne ikke starte");
      if (m.names) { const [c, k] = cstr(m.names); x.tinyasr_file_set_context(A, c, 0, 0, 1.5); x.tinyasr_dealloc(c, k); }
    } else if (m.type === "audio" && A) {
      const t = performance.now(), n = m.x.length, p = x.tinyasr_alloc(n * 4);
      new Float32Array(MEM.buffer, p, n).set(m.x);
      x.tinyasr_file_push(A, p, n);
      if (B) x.tinyasr_file_push(B, p, n);
      const r = step(false);
      if (S) events(JSON.parse(str(x.tinyasr_session_push(S, p, n))));
      x.tinyasr_dealloc(p, n * 4);
      heard += n; busyMs += performance.now() - t;
      postMessage({ type: "text", ...r, preview: preview(), heard: heard / 16000, busyMs, level, bytes: MEM.buffer.byteLength });
    } else if (m.type === "lighten") {
      lighten();
    } else if (m.type === "stop") {
      let r = { words: [], unsure: [] };
      if (A) { x.tinyasr_file_finish(A); if (B) x.tinyasr_file_finish(B); r = step(true); }
      free();
      postMessage({ type: "stopped", ...r });
    }
  } catch (err) { postMessage({ type: "error", text: String(err && err.message || err) }); }
};
