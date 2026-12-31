// Kjører public/engine.js uten nettleser: node motor.mjs <wav> <ut.tsv>
import fs from "fs"; import vm from "vm"; import zlib from "zlib"; import {fileURLToPath} from "url";
const D=fileURLToPath(new URL("../public/",import.meta.url)),rd=f=>fs.readFileSync(D+f),ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
const out=fs.openSync(process.argv[3],"w");let FIX=[],mb=[],pre=0,W=[],t=0;
const mod={exports:{}};vm.runInNewContext(rd("bibel.js").toString(),{module:mod});const {KIRKEORD}=mod.exports;
const c={performance,console,TextDecoder,TextEncoder,WebAssembly,Math,JSON,postMessage:m=>{
  if(m.type==="error")throw new Error(m.text);
  if(m.words)for(const w of m.words)W.push({...w,at:t});
  for(const f of m.fixes||[])FIX.push([f,W.slice(f.id,f.id+f.n).map(w=>w.text).join(" ")]);
  if(m.unsure)for(const i of m.unsure)W[i].u=1;
  if(m.preview)pre++; if(m.bytes)mb.push(m.bytes>>20); if(m.busyMs)c.busy=m.busyMs;}};
c.self=c;vm.createContext(c);vm.runInContext(rd("engine.js").toString(),c);
const go=d=>c.onmessage({data:d});
await go({type:"init",wasm:ab(rd("m/tinyasr-relaxed.wasm")),threads:1,model:ab(zlib.gunzipSync(Buffer.concat([rd("m/norsk2-1.bin"),rd("m/norsk2-2.bin")]))),vad:ab(zlib.gunzipSync(rd("m/vad.bin")))});
await go({type:"start",church:process.env.UTEN?[]:KIRKEORD});
const b=fs.readFileSync(process.argv[2]),at=b.indexOf("data")+8,n=(b.length-at)>>1;
for(let i=0;i+1600<=n;i+=1600){const x=new Float32Array(1600);for(let j=0;j<1600;j++)x[j]=b.readInt16LE(at+2*(i+j))/32768;t=(i+1600)/16000;await go({type:"audio",x});}
await go({type:"stop"});
for(const [f,old] of FIX){console.log("  lånt: [",old,"=>",f.text,"]");if(f.n){W[f.id].text=f.text;for(let i=1;i<f.n;i++)W[f.id+i].text="";}else if(W[f.id])W[f.id].text=f.text+" "+W[f.id].text;else W.at(-1).text+=" "+f.text;}
for(const w of W)fs.writeSync(out,[w.text,w.start,w.end,w.u?-9:0,t&&w.at.toFixed(2)].join("\t")+"\n");
console.log(process.argv[3].split("/").pop(),"ord",W.length,"gule",W.filter(w=>w.u).length,"MB",mb[100],mb[mb.length>>1],mb.at(-1),"forhåndsvisninger",pre,"arbeid",(c.busy/1000/(n/16000)).toFixed(2));
