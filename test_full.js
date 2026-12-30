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
  const timers = [], swH = {}, ivs = {}, head = El("head");
  let ivN = 0;
  const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem(k, v) { m[k] = String(v); } }; };
  const local = opts.local || mem(), session = opts.session || mem();
  let reloads = 0;
  const win = {
    addEventListener(t, f) { if (t === "load") f(); }, scrollTo() {},
    matchMedia: () => ({ matches: true }), location: { reload() { reloads++; } }, localStorage: local, sessionStorage: session
  };
  const ctx = {
    window: win, console, setInterval: (f) => { ivs[++ivN] = f; return ivN; }, clearInterval: (i) => { delete ivs[i]; },
    clearTimeout() {}, setTimeout: (f) => { timers.push(f); return timers.length; },
    localStorage: local,
    navigator: { serviceWorker: {
      controller: opts.controller || null,
      register: () => Promise.resolve({ update() {} }),
      addEventListener(t, f) { swH[t] = f; }
    } },
    document: {
      readyState: "complete", head, body: El("body"), getElementById: (i) => els[i] || null,
      querySelectorAll: () => Object.values(els).filter((e) => e.id.startsWith("screen-")),
      createElement: () => El(""), addEventListener() {}
    }
  };
  if (opts.firebase) ctx.firebase = opts.firebase;
  vm.runInNewContext(code, ctx);
  return {
    $: (i) => els[i], H: win.__HUROOF__, sw: swH, reloads: () => reloads, head, local, session,
    tick() { Object.values(ivs).forEach((f) => f()); },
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
  ok(!/Firebase/.test(g.$("lobbyError").innerHTML + g.$("lobbyError").textContent), "رسالة الاتصال بلا مصطلحات تقنية");
  ok(g.head.children.length === 1 && g.$("createRoomBtn").disabled === true, "Firebase يُحمّل عند فتح التحدي");
  g.head.children[0].onerror(); ok(/إنترنت/.test(g.$("lobbyError").textContent), "رسالة انقطاع النت");
  ok(!/<script src=/.test(html), "لا سكربتات خارجية تؤخر اللعب الفردي");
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

  console.log("غرفة كاملة بساعة جهاز متأخرة ١٠٠ ثانية");
  const SKEW = 100000, wait = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
  async function join(o) {
    const log = { room: [], me: [] }; let onRoom, onPlayers;
    const me = {
      set: () => Promise.resolve(), delete: () => Promise.resolve(),
      update: (u) => { log.me.push(u); return Promise.resolve(); },
      get: () => Promise.resolve({ data: () => ({ syncAt: { toMillis: () => Date.now() + SKEW } }) })
    };
    const rm = {
      get: () => Promise.resolve({ exists: true, data: () => ({ host: o.host || "other" }) }),
      update: (u) => { log.room.push(u); return Promise.resolve(); },
      onSnapshot: (f) => { onRoom = f; return () => {}; },
      collection: () => ({ doc: () => me, onSnapshot: (f) => { onPlayers = f; return () => {}; } })
    };
    const fs2 = () => ({ collection: () => ({ doc: () => rm }) }); fs2.FieldValue = firestore.FieldValue;
    const g = boot({ firebase: { initializeApp() {}, firestore: fs2 } }); login(g); g.$("mpBtn").fire("click");
    g.$("joinCodeInput").value = "1234"; g.$("joinRoomBtn").fire("click"); await wait();
    const snap = (d) => onRoom({ exists: true, data: () => Object.assign({ host: "other", round: 1, perCat: 30, letter: "ب", status: "playing" }, d) });
    return { g, log, snap, players: (a) => onPlayers(a.map((p) => ({ id: p.id, data: () => Object.assign({}, p) }))), pid: g.session.getItem("huroof_pid") };
  }
  const srv = () => Date.now() + SKEW;
  let j = await join({});
  ok(!!j.pid && j.g.session.getItem("huroof_room") === "1234", "هوية اللاعب ورمز الغرفة محفوظان للرجوع");
  const start = srv() + 3000; j.snap({ startedAt: start }); j.g.tick();
  ok(j.g.active() === "screen-countin" && j.g.$("countNum").textContent === 3, "العد يبدأ من ٣ رغم فرق الساعة");
  j.snap({ startedAt: start, host: j.pid }); ok(j.g.$("hostControls").style.display === "block", "استلام دور المضيف");
  j.snap({ round: 2, startedAt: srv() - 95000 }); j.g.tick();
  ok(j.g.$("catName").textContent === "حيوان", "الخانة الصحيحة حسب ساعة الخادم");
  j.g.$("answer").value = "بقرة"; j.g.$("answer").fire("input");
  j.snap({ round: 3, startedAt: srv() - 200000 }); j.g.tick();
  ok(j.g.active() === "screen-results" && j.g.$("mpReview").children.length === 6, "مراجعة الإجابات بعد التحدي");
  j = await join({}); j.snap({ startedAt: srv() - 500000 }); j.g.tick();
  ok(j.g.active() === "screen-lobby", "الداخل بعد نهاية الجولة ينتظر في الغرفة");
  j.snap({ round: 2, startedAt: srv() + 3000 }); j.g.tick(); ok(j.g.active() === "screen-countin", "ثم يدخل الجولة التالية");
  j = await join({}); j.snap({ status: "lobby", round: 0, host: j.pid });
  const at = (n) => ({ toMillis: () => n });
  j.players([{ id: j.pid, name: "أ", joinedAt: at(1) }, { id: "late", name: "ب", joinedAt: at(9) }, { id: "early", name: "ج", joinedAt: at(5) }]);
  j.g.$("startChallengeBtn").fire("click");
  ok(Math.abs(j.log.room[0].startedAt - srv() - 3000) < 500, "المضيف يبدأ بساعة الخادم");
  j.g.$("leaveRoomBtn").fire("click");
  ok(j.log.room.some((u) => u.host === "early"), "خروج المضيف ينقل الدور لأقدم لاعب");

  j = await join({}); j.snap({ status: "lobby", round: 0 }); 
  ok(j.g.$("claimHostBtn").style.display === "none", "زر استلام الدور مخفي في البداية");
  j.g.flush(); ok(j.g.$("claimHostBtn").style.display === "block", "يظهر بعد انتظار المضيف");
  j.g.$("claimHostBtn").fire("click"); ok(j.log.room.some((u) => u.host === j.pid), "استلام الدور عند انقطاع المضيف");
  j.snap({ status: "lobby", round: 0, host: j.pid }); j.g.flush();
  ok(j.g.$("claimHostBtn").style.display === "none" && j.g.$("hostControls").style.display === "block", "المستلم يصير مضيفاً");

  console.log("لوحة الحروف");
  g = boot(); login(g); g.$("soloBtn").fire("click"); g.$("lettersBtn").fire("click");
  const cells = g.$("lettersGrid").children; ok(cells.length === g.H.LETTERS.length, "كل الحروف معروضة");
  cells[1].onclick(); ok(g.$("revealLetter").textContent === "ب", "اختيار الحرف");
  g.$("goBtn").fire("click");
  for (const c of g.H.CATS) {
    const w = g.H.WORD_LISTS[c.key]; g.$("answer").value = w ? w.find((x) => g.H.matches(x, "ب", c.key)) : "باب";
    g.$("nextBtn").fire("click"); g.flush();
  }
  ok(/ذهبي/.test(g.$("resBest").textContent), "٦ نجوم تجعل الحرف ذهبياً");
  g.$("againBtn").fire("click"); g.$("lettersBtn").fire("click");
  ok(/full/.test(g.$("lettersGrid").children[1].className) && /1 من 23/.test(g.$("lettersNote").textContent), "الإنجاز محفوظ");

  console.log("الملفات");
  for (const m of fs.readFileSync(path.join(__dirname, "sw.js"), "utf8").match(/ASSETS = \[(.*?)\]/)[1].matchAll(/'\.\/([^']+)'/g))
    ok(fs.existsSync(path.join(__dirname, m[1])), "ملف في الكاش غير موجود: " + m[1]);
  for (const i of JSON.parse(fs.readFileSync(path.join(__dirname, "manifest.json"), "utf8")).icons)
    ok(fs.existsSync(path.join(__dirname, i.src)), "أيقونة مفقودة: " + i.src);

  console.log("تذكّر اللاعب");
  g = boot(); login(g); g.$("soundBtn").fire("click");
  let g2 = boot({ local: g.local });
  ok(g2.$("nameInput").value === "سارة" && g2.$("soloBtn").disabled === false, "الاسم والشخصية محفوظان");
  ok(g2.$("soundBtn").textContent === "🔇", "إعداد الصوت محفوظ");

  console.log("تحديث التطبيق");
  g = boot(); g.sw.controllerchange(); ok(g.reloads() === 0, "أول زيارة: بلا إعادة تحميل");
  g = boot({ controller: {} }); g.sw.controllerchange(); ok(g.reloads() === 1, "تحديث في الشاشة الرئيسية: يعيد التحميل");
  g = boot({ controller: {} }); login(g); g.$("soloBtn").fire("click"); g.sw.controllerchange();
  ok(g.reloads() === 0, "تحديث أثناء اللعب: لا يقطع الجولة");
  g.$("newBtn").fire("click"); ok(g.reloads() === 1, "يُطبّق عند الرجوع للرئيسية");

  console.log(`\n${pass} ناجح، ${fail} فاشل`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
