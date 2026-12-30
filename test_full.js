/* اختبار لعبة الحروف — بدون أي مكتبات: node test_full.js [مسار index.html] */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, "index.html"), "utf8");
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log("  ✗ " + name); } }

// ---- DOM مصغّر يكفي لتشغيل اللعبة ----
function El(id) {
  const cls = new Set(), h = {};
  let inner = "";
  return {
    id, style: {}, dataset: {}, value: "", textContent: "", children: [], attrs: {},
    classList: {
      add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c),
      toggle: (c, f) => ((f === undefined ? !cls.has(c) : f) ? cls.add(c) : cls.delete(c))
    },
    get innerHTML() { return inner; },
    set innerHTML(v) { inner = v; this.children = []; },
    appendChild(c) { this.children.push(c); return c; },
    querySelectorAll() { return this.children; },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(t, f) { (h[t] = h[t] || []).push(f); },
    fire(t, e) { (h[t] || []).forEach((f) => f.call(this, Object.assign({ target: this, preventDefault() {} }, e))); },
    focus() {}
  };
}
function boot(opts) {
  opts = opts || {};
  const els = {};
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) els[m[1]] = El(m[1]);
  els["screen-start"].classList.add("active");
  const timers = [], swH = {};
  let reloads = 0;
  const win = {
    addEventListener(t, f) { if (t === "load") f(); }, scrollTo() {},
    matchMedia: () => ({ matches: true }), location: { reload() { reloads++; } }
  };
  const ctx = {
    window: win, console, setInterval: () => 1, clearInterval() {},
    setTimeout: (f) => { timers.push(f); return timers.length; },
    localStorage: { getItem: () => null, setItem() {} },
    navigator: { serviceWorker: {
      controller: opts.controller || null,
      register: () => Promise.resolve({ update() {} }),
      addEventListener(t, f) { swH[t] = f; }
    } },
    document: {
      readyState: "complete", body: El("body"), getElementById: (i) => els[i] || null,
      querySelectorAll: () => Object.values(els).filter((e) => e.id.startsWith("screen-")),
      createElement: () => El(""), addEventListener() {}
    }
  };
  if (opts.firebase) ctx.firebase = opts.firebase;
  vm.runInNewContext(code, ctx);
  return {
    $: (i) => els[i], H: win.__HUROOF__, sw: swH, reloads: () => reloads,
    flush() { while (timers.length) timers.shift()(); },
    active: () => Object.values(els).filter((e) => e.classList.contains("active")).map((e) => e.id).join()
  };
}
function login(g) {
  g.$("nameInput").value = "سارة"; g.$("nameInput").fire("input");
  g.$("animals").children[0].onclick();
}

(async function () {
  console.log("المعرّفات");
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of code.matchAll(/\$\("([^"]+)"\)/g)) ok(ids.has(m[1]), "معرّف مفقود: " + m[1]);

  console.log("الإجابات");
  const { H } = boot();
  const T = (w, l, c, want) => ok(H.matches(w, l, c) === want, `${w} / ${l} / ${c} يجب أن تكون ${want}`);
  T("الجزائر", "ج", "country", true); T("جزائر", "ج", "country", true);
  T("طاجيكستان", "ط", "country", true); T("السعودية", "س", "country", true);
  T("ألمانيا", "أ", "country", true); T("المانيا", "أ", "country", true);
  T("المانيا", "م", "country", false); T("مانيا", "م", "country", false);
  T("السعودية", "أ", "country", false); T("الأردن", "أ", "country", true);
  T("سيارة", "س", "country", false); T("قِطّة", "ق", "animal", true);
  T("ب", "ب", "girl", false); T("إلهام", "أ", "girl", true); T("الهام", "أ", "girl", true);
  T("كرسي", "ك", "thing", true); T("كرسي", "ب", "thing", false); T("", "ب", "food", false);
  for (const l of H.LETTERS) for (const c of ["country", "animal", "food"])
    ok(H.WORD_LISTS[c].some((w) => H.matches(w, l, c)), `لا توجد إجابة ممكنة: ${c} بحرف ${l}`);
  for (const c in H.WORD_LISTS) for (const w of H.WORD_LISTS[c])
    ok(H.LETTERS.some((l) => H.matches(w, l, c)), `كلمة لا يقبلها أي حرف: ${w} (${c})`);

  console.log("المؤقّت المتزامن");
  const st = (e) => { const s = H.mpCategoryState(e, 30, 6); return s.phase + s.index + ":" + s.timeLeft; };
  ok(st(-2.5) === "countin-1:3", "العد التنازلي"); ok(st(0) === "play0:30", "بداية أول خانة");
  ok(st(30) === "play1:30", "الانتقال للخانة الثانية"); ok(st(179.5) === "play5:1", "آخر ثانية");
  ok(st(180) === "done6:0", "النهاية");

  console.log("اللعب الفردي");
  let g = boot(); login(g);
  ok(g.$("soloBtn").disabled === false, "زر اللعب يتفعّل");
  g.$("soloBtn").fire("click"); ok(g.active() === "screen-reveal", "واجهة الحرف");
  g.$("goBtn").fire("click"); ok(g.active() === "screen-play", "واجهة اللعب");
  g.$("answer").fire("keydown", { key: "Enter" }); g.$("answer").fire("keydown", { key: "Enter" });
  ok(g.$("splashMsg").textContent !== "انتهى الوقت", "التخطي لا يقول انتهى الوقت");
  g.flush(); ok(g.$("catName").textContent === "اسم ولد", "Enter مرتين لا يتخطى خانة");
  const L = g.$("playLetter").textContent;
  for (const c of g.H.CATS.slice(1)) {
    const w = g.H.WORD_LISTS[c.key];
    g.$("answer").value = w ? w.find((x) => g.H.matches(x, L, c.key)) || "" : L + "اب";
    g.$("nextBtn").fire("click"); g.flush();
  }
  ok(g.active() === "screen-results", "واجهة النتائج");
  ok(/50/.test(g.$("resScore").textContent), "النقاط ٥٠ من ٦٠");
  g = boot(); login(g); g.$("soloBtn").fire("click"); g.$("goBtn").fire("click");
  for (let i = 0; i < 6; i++) { g.$("nextBtn").fire("click"); g.flush(); }
  ok(g.$("review").children.filter((r) => /مثال/.test(r.innerHTML)).length === 3, "مثال لكل خانة واقعية فاتت");
  let last = g.$("playLetter").textContent, repeated = false;
  for (let i = 0; i < 300; i++) {
    g.$("againBtn").fire("click"); const n = g.$("revealLetter").textContent;
    if (n === last) repeated = true; last = n;
  }
  ok(!repeated, "الحرف لا يتكرر مباشرة");

  console.log("التحدي");
  g = boot(); login(g); g.$("mpBtn").fire("click");
  ok(!/Firebase/.test(g.$("lobbyError").innerHTML + g.$("lobbyError").textContent), "رسالة انقطاع النت بلا مصطلحات تقنية");
  const evil = { name: "<b>x</b>", animal: "<img src=x onerror=alert(1)>", score: "<i>9</i>", stars: "<u>1</u>", done: true };
  let roomCb;
  const pdoc = { set: () => Promise.resolve(), update: () => Promise.resolve(), delete: () => Promise.resolve() };
  const room = {
    get: () => Promise.resolve({ exists: true, data: () => ({ host: "other" }) }),
    onSnapshot: (f) => { roomCb = f; return () => {}; },
    collection: () => ({ doc: () => pdoc, onSnapshot: (f) => { f([{ id: "z", data: () => Object.assign({}, evil) }]); return () => {}; } })
  };
  const firestore = () => ({ collection: () => ({ doc: () => room }) });
  firestore.FieldValue = { serverTimestamp: () => 0, increment: () => 1 };
  g = boot({ firebase: { initializeApp() {}, firestore } }); login(g); g.$("mpBtn").fire("click");
  g.$("joinCodeInput").value = "1234"; g.$("joinRoomBtn").fire("click");
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
  ok(g.$("playersList").innerHTML.includes("lb-row"), "قائمة اللاعبين تظهر");
  ok(!/<img|<b>/.test(g.$("playersList").innerHTML), "بيانات اللاعبين معقّمة في الغرفة");
  ok(typeof roomCb === "function", "الاستماع للغرفة يعمل");

  console.log("تحديث التطبيق");
  g = boot(); g.sw.controllerchange(); ok(g.reloads() === 0, "أول زيارة: بلا إعادة تحميل");
  g = boot({ controller: {} }); g.sw.controllerchange(); ok(g.reloads() === 1, "تحديث في الشاشة الرئيسية: يعيد التحميل");
  g = boot({ controller: {} }); login(g); g.$("soloBtn").fire("click"); g.sw.controllerchange();
  ok(g.reloads() === 0, "تحديث أثناء اللعب: لا يقطع الجولة");
  g.$("newBtn").fire("click"); ok(g.reloads() === 1, "يُطبّق عند الرجوع للرئيسية");

  console.log(`\n${pass} ناجح، ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
