"use strict";
// Oversetter i egen tråd med Firefox sin motor (Bergamot): norsk -> engelsk -> valgt språk. Ingenting sendes ut av mobilen.
importScripts("/o/bergamot.js");
let b, service, models = [], lang = "";
const CONFIG = "beam-size: 1\nnormalize: 1.0\nword-penalty: 0\nmax-length-break: 128\nmini-batch-words: 1024\nworkspace: 8\nmax-length-factor: 2.0\nskip-cost: true\ncpu-threads: 0\nquiet: true\nquiet-translation: true\ngemm-precision: int8shiftAlphaAll\nalignment: soft\n";
// Ord den norske modellen bommer på, byttet med ord den kan. Hvert bytte er prøvd.
// stor: stor forbokstav beholdes.
const stor = t => m => m[0] === m[0].toLowerCase() ? t : t[0].toUpperCase() + t.slice(1);
const KIRKE = [
  // «Kristus er oppstanden» ble «Christ is the uprising». De to faste svarene får «risen», resten «gjenoppstått».
  [/(?<!\p{L})(Kristus er) oppstanden(?!\p{L}| fra)/giu, "$1 oppstått"], [/(?<!\p{L})(han) er (?:sannelig|virkelig) oppstanden(?!\p{L}| fra)/giu, "$1 har sannelig stått opp"],
  [/(?<!\p{L})oppstanden(?= fra de døde)/giu, stor("oppstått")], [/(?<!\p{L})(er|sannelig|virkelig) oppstanden(?!\p{L}| (?:i|mot|som)(?!\p{L}))/giu, "$1 gjenoppstått"],
  [/(?<!\p{L})(til) nattverd(?:en)?(?!\p{L})/giu, "$1 kommunion"],
  [/(?<!\p{L})takkofferet(?!\p{L})/giu, stor("offergaven")], [/(?<!\p{L})takkofferene(?!\p{L})/giu, stor("offergavene")], [/(?<!\p{L})takkoffer(?!\p{L})/giu, stor("offergaver")],
  [/(?<!\p{L})skriftemål(?!\p{L})/giu, stor("syndsbekjennelse")], [/(?<!\p{L})bedehus(?=et(?!\p{L})|(?!\p{L}))/giu, stor("bønnehus")],
  [/(?<!\p{L})lyser (?=velsignelsen)/giu, stor("gir ")], [/(?<!\p{L})lyste (?=velsignelsen)/giu, stor("ga ")],
];
// A-former som også er noe annet. Ordene rundt avgjør: «er trua som» er troen, «de trua» er truet, «presten preika» er prekte.
const AFORM = [
  [/(?<!\p{L})((?:er|var) (?:trua|synda|styrka|landa))(?= (?:som|vår|mi|di|hans|hennes|deres)(?!\p{L}))/giu, m => m.replace(/trua$/i, "troen").replace(/synda$/i, "synden").replace(/styrka$/i, "styrken").replace(/landa$/i, "landene")],
  [/(?<=(?<!\p{L})(?:de|\p{L}{3,}ene) )trua(?!\p{L}| (?:hans|hennes|deres|vår|sin|på (?:Gud|Jesus|Herren|Kristus))(?!\p{L}))/giu, "truet"],
  [/(?<=(?:(?:^|[.!?] |(?<!\p{L})(?:og|men|så|som|da) )(?:jeg|du|han|hun|vi|de|dere)|(?<!\p{L})(?:presten|pastoren|har|hadde)) )preika(?!\p{L}| (?:var|er|ble|hans|hennes|din|di|vår|sin)(?!\p{L}))/giu, "prekte"],
];
const SWAPS = [...KIRKE, ...AFORM, [/\blovsynge(r?)(?![\p{L}])/giu, "lovprise$1"], [/\blovsang (?=Gud|Herren|Jesus)/giu, "lovpriste "], [/\bklokka\b/giu, "klokken"], [/\bkonfirmantene\b/giu, stor("ungdommene som skal konfirmeres")],
  [/\b(er|av|Guds|hans|din|en) nådde(?!\p{L})/giu, "$1 nåde"]];
// A-former: motoren kan «vandret», men gjør «har vandra» til «undancing». Etter «å» og «skal» er det infinitiv («å vandra» -> «å vandre»).
// NOUN er former som også er substantiv («vitna», «minna»), og rettes bare rett etter har, er, vi og lignende.
const VERB = "vandr vandl forvandl elsk åpn lukk vent våkn hent saml handl endr forandr undr velsign salv angr sørg kjemp skad dans leit trøst oppmuntr bekymr ønsk smak dann hvisk knytt utfordr tvil fornekt forakt åpenbar hedr feir drukn knus klapp jubl rist sikr trygg vokt kast slutt start flytt";
const NOUN = "ofr vitn merk arv ramm hindr minn klag plag styrk land tru synd";
const form = (list, lead) => new RegExp(`(?<!\\p{L})(${lead})(${list.replaceAll(" ", "|")})a(?!\\p{L})`, "giu");
const INF = "(?:å|skal|skulle|vil|ville|kan|kunne|må|måtte|bør|burde|får|få)(?: (?:ikke|også|alltid|aldri|bare|vi|jeg|du|han|hun|dere))* ";
const PAST = "(?:har|hadde|er|var|bli|blir|ble|blitt|jeg|vi|du|han|hun|dere)(?: (?:ikke|også|alltid|aldri|bare|selv|vi|jeg|du|han|hun|dere))* ";
SWAPS.push([form(`${VERB} ${NOUN}`, INF), "$1$2e"], [form(VERB, ""), "$1$2et"], [form(NOUN, PAST), "$1$2et"],
  [/(?<!\p{L})(t)rua(?!\p{L})/giu, "$1roen"], [/(?<!\p{L})(k)j[ei]rka(?!\p{L})/giu, "$1irken"], [/(?<!\p{L})(p)reika(?!\p{L})/giu, "$1rekenen"], [/(?<!\p{L})(omfa)mna(?!\p{L})/giu, "$1vnet"],
  [/(?<!\p{L})(ær|sjel|synd|pins|salm|verd)a(?!\p{L})/giu, "$1en"]);
const before = t => SWAPS.reduce((s, [a, c]) => s.replace(a, c), places(t));
// «klokken sju» blir gjerne «seven a.m.» selv om ingen har sagt noe om morgen.
// Bibelsteder får det engelske navnet før oversettelsen. Uten det ble alle fem Mosebøkene til «Genesis».
const BOOKS = { "1. Mosebok": "Genesis", "2. Mosebok": "Exodus", "3. Mosebok": "Leviticus", "4. Mosebok": "Numbers", "5. Mosebok": "Deuteronomy", "Josva": "Joshua", "Dommerne": "Judges", "Rut": "Ruth",
  "1. Samuelsbok": "1 Samuel", "2. Samuelsbok": "2 Samuel", "1. Kongebok": "1 Kings", "2. Kongebok": "2 Kings", "1. Krønikebok": "1 Chronicles", "2. Krønikebok": "2 Chronicles", "Esra": "Ezra", "Nehemja": "Nehemiah",
  "Ester": "Esther", "Job": "Job", "Salme": "Psalm", "Ordspråkene": "Proverbs", "Forkynneren": "Ecclesiastes", "Høysangen": "Song of Solomon", "Jesaja": "Isaiah", "Jeremia": "Jeremiah", "Klagesangene": "Lamentations",
  "Esekiel": "Ezekiel", "Daniel": "Daniel", "Hosea": "Hosea", "Joel": "Joel", "Amos": "Amos", "Jona": "Jonah", "Mika": "Micah", "Nahum": "Nahum", "Habakkuk": "Habakkuk", "Sefanja": "Zephaniah", "Haggai": "Haggai",
  "Sakarja": "Zechariah", "Malaki": "Malachi", "Matteus": "Matthew", "Markus": "Mark", "Lukas": "Luke", "Johannes": "John", "Apostlenes gjerninger": "Acts", "Romerbrevet": "Romans", "1. Korinterbrev": "1 Corinthians",
  "2. Korinterbrev": "2 Corinthians", "Galaterbrevet": "Galatians", "Efeserbrevet": "Ephesians", "Filipperbrevet": "Philippians", "Kolosserbrevet": "Colossians", "1. Tessalonikerbrev": "1 Thessalonians",
  "2. Tessalonikerbrev": "2 Thessalonians", "1. Timoteusbrev": "1 Timothy", "2. Timoteusbrev": "2 Timothy", "Titus": "Titus", "Hebreerbrevet": "Hebrews", "Jakobs brev": "James", "1. Petersbrev": "1 Peter",
  "2. Petersbrev": "2 Peter", "1. Johannesbrev": "1 John", "2. Johannesbrev": "2 John", "3. Johannesbrev": "3 John", "Johannes' åpenbaring": "Revelation",
  "Obadja": "Obadiah", "Filemon": "Philemon", "Judas": "Jude" };
const PLACE = new RegExp(`(?<![\\p{L}\\d])(${Object.keys(BOOKS).sort((a, b) => b.length - a.length).join("|").replaceAll(".", "\\.")}) (\\d{1,3})(?:,(\\d{1,3}(?:–\\d{1,3})?))?(?![\\d])`, "gu");
// Joel og Malaki har annen kapittelinndeling på engelsk: Joel 3 er 2:28–32 og Joel 4 er 3, Malaki 3,19–24 er 4:1–6.
function vers(b, c, v) {
  if (b === "Joel" && c === "4") c = "3";
  else if (b === "Joel" && c === "3") return "2:" + (v ? v.replace(/\d+/g, n => Number(n) + 27) : "28–32");
  else if (b === "Malaki" && c === "3" && v) {
    const [a, z = a] = v.split("–").map(Number);
    if (a >= 19) return "4:" + v.replace(/\d+/g, n => n - 18);
    if (z >= 19) return `3:${a}–4:${z - 18}`;
  }
  return c + (v ? ":" + v : "");
}
const places = t => t.replace(PLACE, (_, b, c, v) => `${BOOKS[b]} ${vers(b, c, v)}`);
const between = (en, no) => /morgen|formiddag|natt/i.test(no) ? en : en.replace(/ ?\b[ap]\.m\.(?=,| )/g, " o'clock").replace(/ ?\b[ap]\.m\.$/, " o'clock.");

// Boknavn motoren bommer på, rettet til navnet i bibelen på språket. Gjelder bare rett foran kapittel og vers.
const NAMES = {
  uk: "Однівання|Отвенення|Озброєн\\p{L}*|Озв\\p{L}*(?:['’]\\p{L}+)?=Об'явлення; Ламентації|нажертях|плаки|Пожалки=Плач Єремії; Хосе|осеї=Осії; Хаггая=Аггея; Хабаккука|Гаваккуні=Авакума; суддів=Суддів; Йоу=Йова; Солунів|Селонянам|Сесалонам|Седонам=Солунян; Заффанії=Софонії; Галтян=Галатів; Джошуа=Ісус Навин",
  pl: "pracy|Pracy|pracę|Job=Hioba; \\S*\uFFFD\\S*=Ozeasza; Amos=Amosa; Habakku=Habakuka; Haggai=Aggeusza; Malachii=Malachiasza; Króla=Królewska; Powtórzonej=Powtórzonego Prawa",
  es: "Juestos=Jueces; Hoséah=Oseas; Nahús=Nahúm; Esther=Ester",
  ar: "جوشوا=يشوع; الوظيفة|العمل|وظيفة=أيوب; الأرقام|أرقام=العدد; سجلات|السجلات=أخبار الأيام; الكنسية=الجامعة; أغنية سليمان=نشيد الأنشاد; الفهدان|الرفق=مراثي إرميا; Hoseah=هوشع; جويل=يوئيل; جونا=يونان; ميكا=ميخا; Habakkuk=حبقوق; Zephaniah=صفنيا; زكاية=زكريا; ماثيو=متى; مارك=مرقس; تيموثي=تيموثاوس; تيتوس=تيطس; جيمس=يعقوب; بيتر=بطرس; روث=راعوث; إستر=أستير; أعمال=أعمال الرسل",
  fa: "Exodus=خروج; شماره|اعداد=اعداد; جاشوا=یوشع; روث=روت; پادشاه=پادشاهان; Nehemiah=نحمیا; Job|شغل=ایوب; مزامیرم=مزامیر; ضرب المثل های|ضرب المثل=امثال; Ecclesiastes=جامعه; آهنگ سلیمان=غزل غزل‌ها; لاحش|لطاقات|عطش=مراثی; هوسه=هوشع; جوئل=یوئیل; آموس=عاموس; میکا=میکاه; هابکوک=حبقوق; زفانیا=صفنیا; هاگای|Haggai=حجی; مالاکی=ملاکی; متیو=متی; مارک|Mark=مرقس; لوک=لوقا; جان=یوحنا; تیموتی=تیموتائوس; تیتوس=تیطس; جیمز=یعقوب; تسالونیان|Thessalonians=تسالونیکیان",
};
const FIXES = Object.fromEntries(Object.entries(NAMES).map(([l, t]) => [l, t.split("; ").map(p => { const [bad, good] = p.split("="); return [new RegExp(`(?<![\\p{L}])(?:${bad})(?= \\d{1,3}(?::\\d|(?!\\d)))`, "gu"), good]; })]));
const after = (t, no) => FIXES[lang] && no.search(PLACE) >= 0 ? FIXES[lang].reduce((s, [a, c]) => s.replace(a, c), t) : t;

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
  return after(t, text);
}
onmessage = async e => {
  const m = e.data;
  try {
    if (m.type === "init") {
      b = await new Promise((res, rej) => {
        const mod = loadBergamot({ INITIAL_MEMORY: 16777216, print() {}, printErr() {}, onAbort: () => rej(new Error("oversetteren startet ikke")), wasmBinary: m.wasm, onRuntimeInitialized: () => setTimeout(() => res(mod), 0) });
      });
      service = new b.BlockingService({ cacheSize: 0 });
      lang = m.models.at(-1).pair.slice(2); models = m.models.map(load);
      m.models.length = 0;
      translate("Hei.");
      postMessage({ type: "ready" });
    } else if (m.type === "tr") {
      const t = performance.now(), text = translate(m.text);
      postMessage({ type: "tr", id: m.id, key: m.key, text, ms: performance.now() - t, bytes: b.HEAP8 ? b.HEAP8.length : 0 });
    }
  } catch (err) { postMessage({ type: "error", text: String(err && err.message || err) }); }
};
