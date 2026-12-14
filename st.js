// st.js: вкладка СТ. Код, назва або сканування штрихкоду, кількість, кінцевий термін, примітка.
window.HubST = (function () {
  let root = null, catalog = null, recent = [], sending = false;
  const q = id => root.querySelector("#" + id);
  const digits = s => String(s || "").replace(/\D/g, "").replace(/^0+/, "");

  const HTML = `
    <div class="card">
      <h2>Додати товар</h2>
      <button class="btn" id="stScan">Сканувати штрихкод</button>
      <label for="stCode">Внутрішній код</label>
      <input id="stCode" autocomplete="off" placeholder="Код товару АЗС">
      <label for="stName">Назва товару</label>
      <input id="stName" autocomplete="off" placeholder="Почніть вводити назву">
      <div id="stSug"></div>
      <label for="stBar">Штрихкод (можна порожнім)</label>
      <input id="stBar" inputmode="numeric" autocomplete="off">
      <label for="stQty">Кількість</label>
      <input id="stQty" inputmode="decimal" value="1" autocomplete="off">
      <label for="stNote">Примітка (склад, ТЗ тощо)</label>
      <input id="stNote" autocomplete="off">
      <label for="stDate">Кінцевий термін</label>
      <input id="stDate" type="date">
      <div class="err" id="stMsg" role="status" style="margin-bottom:0"></div>
      <button class="btn" id="stAdd">Додати в таблицю</button>
      <p class="mute" id="stInfo">Завантаження асортименту…</p>
    </div>
    <div id="stRecent"></div>
    <div class="scanwrap hidden" id="stScanWrap">
      <video id="stVideo" playsinline muted></video>
      <div style="position:absolute;left:6%;right:6%;top:36%;height:24%;border:3px solid #2fb59d;border-radius:14px;pointer-events:none"></div>
      <div class="scanbar"><span id="stHint">Наведіть камеру на штрихкод</span><button class="btn sm alt" id="stClose" style="color:#fff;border-color:#888">Закрити</button></div>
    </div>`;

  function flash(text, bad) { const m = q("stMsg"); m.textContent = text; m.style.color = bad ? "var(--warn)" : "var(--ok)"; }

  async function loadCatalog() {
    try {
      const list = await api("stCatalog");
      catalog = list.map(i => ({ code: i.code, name: i.name, barcode: i.barcode,
        _c: i.code.toLowerCase(), _n: i.name.toLocaleLowerCase("uk"),
        _b: i.barcode.split(/[\s,;]+/).map(digits).filter(Boolean) }));
      q("stInfo").textContent = "Асортимент: " + catalog.length + " товарів";
    } catch (e) { q("stInfo").textContent = "Не вдалося завантажити асортимент: " + e.message; }
  }

  function fill(item) {
    q("stCode").value = item.code; q("stName").value = item.name; q("stBar").value = item.barcode;
    q("stSug").innerHTML = "";
  }

  function onName() {
    const terms = q("stName").value.toLocaleLowerCase("uk").split(/\s+/).filter(Boolean);
    const box = q("stSug");
    if (!catalog || !terms.length || (terms.length === 1 && terms[0].length < 2)) { box.innerHTML = ""; return; }
    const found = catalog.filter(i => terms.every(t => i._n.includes(t))).slice(0, 8);
    box.innerHTML = "";
    found.forEach(i => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "sug";
      b.innerHTML = esc(i.name) + "<small>" + esc(i.code) + "</small>";
      b.onclick = () => { fill(i); q("stQty").focus(); };
      box.appendChild(b);
    });
  }

  function onCode() {
    const c = q("stCode").value.trim().toLowerCase();
    const item = catalog && c && catalog.find(i => i._c === c);
    if (item) fill(item);
  }

  function onBarcode() {
    const d = digits(q("stBar").value);
    const item = catalog && d.length >= 8 && catalog.find(i => i._b.indexOf(d) !== -1);
    if (item) fill(item);
  }

  function onScanned(text) {
    const d = digits(text);
    const item = catalog && catalog.find(i => i._b.indexOf(d) !== -1);
    if (item) { fill(item); flash("Знайдено: " + item.name, false); q("stQty").focus(); q("stQty").select(); }
    else {
      q("stCode").value = ""; q("stName").value = ""; q("stBar").value = text;
      flash("Штрихкод " + text + " не знайдено в асортименті. Введіть код або назву.", true);
      q("stCode").focus();
    }
  }

  // Сканер: власний цикл. Спочатку вбудований BarcodeDetector (якщо є), далі ZXing по трьох
  // областях кадру (середня смуга, весь кадр, вертикальна смуга з поворотом).
  let stream = null, scanning = false, zx = null;
  const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function makeZX() {
    if (!(window.ZXing && ZXing.MultiFormatReader && ZXing.HTMLCanvasElementLuminanceSource)) return null;
    const Z = ZXing, hints = new Map(), F = Z.BarcodeFormat;
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.ITF]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    const r = new Z.MultiFormatReader(); r.setHints(hints); return r;
  }

  // Проходи розпізнавання: смуга по центру в повній роздільності + центральний квадрат під різними кутами.
  const D = Math.PI / 180;
  const PASSES = [0, 90, 25, -25, 45, -45, 65, -65, 10, -10].map((deg, i) => ({ a: deg * D, band: i === 0 }));

  function zxDecode(v, c, ctx, pass) {
    const vw = v.videoWidth, vh = v.videoHeight, P = PASSES[pass];
    let cw, ch, k;
    if (P.band) { k = Math.min(1, 1600 / vw); cw = Math.round(vw * k); ch = Math.round(vh * 0.6 * k); }
    else { const S = Math.min(vw, vh); k = Math.min(1, 1000 / S); cw = ch = Math.round(S * k); }
    c.width = cw; c.height = ch;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cw, ch);
    ctx.translate(cw / 2, ch / 2); ctx.rotate(P.a); ctx.scale(k, k);
    ctx.drawImage(v, -vw / 2, -vh / 2);
    try {
      const bmp = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(c)));
      return zx.decode(bmp).getText();
    } catch (e) { return null; }
  }

  async function startScan() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { flash("Камера недоступна в цьому браузері", true); return; }
    let native = null;
    if (window.BarcodeDetector) { try { native = new BarcodeDetector({ formats: FORMATS }); } catch (e) {} }
    zx = makeZX();
    if (!native && !zx) { flash("Сканер не завантажився. Перевірте інтернет і оновіть сторінку.", true); return; }

    q("stScanWrap").classList.remove("hidden");
    q("stHint").textContent = "Наведіть камеру на штрихкод";
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) { stopScan(); flash("Немає доступу до камери: " + (e.message || e.name), true); return; }

    const v = q("stVideo");
    v.setAttribute("playsinline", ""); v.muted = true; v.srcObject = stream;
    try { await v.play(); } catch (e) {}
    try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch (e) {}

    scanning = true;
    const c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true });
    const t0 = Date.now(); let pass = 0;
    while (scanning) {
      if (v.readyState >= 2 && v.videoWidth) {
        let text = null;
        try {
          if (native) { const r = await native.detect(v); if (r.length) text = r[0].rawValue; }
          if (!text && zx) { text = zxDecode(v, c, ctx, pass % PASSES.length); pass++; }
        } catch (e) {}
        if (text && scanning) { stopScan(); if (navigator.vibrate) navigator.vibrate(80); onScanned(text); return; }
      }
      if (Date.now() - t0 > 10000) q("stHint").textContent = "Тримайте код у рамці, 10–20 см від камери, без відблисків";
      await sleep(30);
    }
  }

  function stopScan() {
    scanning = false;
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    if (root) { const v = q("stVideo"); if (v) v.srcObject = null; q("stScanWrap").classList.add("hidden"); }
  }

  async function submit() {
    if (sending) return;
    const d = { code: q("stCode").value.trim(), name: q("stName").value.trim(),
      qty: q("stQty").value.trim().replace(",", "."), date: q("stDate").value, note: q("stNote").value.trim() };
    if (!d.name) return flash("Вкажіть назву товару", true);
    if (!(Number(d.qty) > 0)) return flash("Вкажіть кількість", true);
    if (!d.date) return flash("Вкажіть кінцевий термін", true);
    sending = true; const btn = q("stAdd"); btn.disabled = true; btn.textContent = "Додаю…";
    try {
      await api("stAdd", d);
      recent.unshift(d); recent = recent.slice(0, 5);
      ["stCode", "stName", "stBar", "stNote", "stDate"].forEach(id => { q(id).value = ""; });
      q("stQty").value = "1"; q("stSug").innerHTML = "";
      flash("Додано: " + d.name, false); renderRecent();
    } catch (e) { flash(e.message, true); }
    sending = false; btn.disabled = false; btn.textContent = "Додати в таблицю";
  }

  function renderRecent() {
    q("stRecent").innerHTML = recent.length ? '<div class="card"><h2>Додано щойно</h2>' + recent.map(r =>
      `<div class="shift"><span>${esc(r.name)}${r.note ? ' <span class="mute">(' + esc(r.note) + ")</span>" : ""}</span><span class="mute">${esc(r.qty)} шт · до ${esc(r.date.split("-").reverse().join("."))}</span></div>`).join("") + "</div>" : "";
  }

  /* ---------- меню та список термінів ---------- */
  const MENU = `<div id="stMenu">
      <h1>СТ</h1>
      <button class="btn" data-go="add" style="margin-top:14px">Додати термін придатності</button>
      <button class="btn alt" data-go="list" style="margin-top:12px">Список термінів придатності</button>
    </div>`;
  const BACK = '<button class="btn sm alt" data-go="menu" style="margin-bottom:14px">← Назад</button>';
  const LIST_SHELL = `${BACK}
    <div class="team-head" style="margin-bottom:10px"><h1 style="margin:0">Терміни придатності</h1><button class="btn sm alt" id="stReload">Оновити</button></div>
    <input id="stSearch" placeholder="Пошук за назвою або кодом" autocomplete="off">
    <div class="stl-chips" id="stChips"></div>
    <div class="err" id="stListMsg" role="status" style="margin:6px 0;min-height:0"></div>
    <div class="card" id="stRows" style="padding:4px 16px"></div>`;
  let items = null, lfilter = "active", lquery = "";

  (function listCss() {
    const st = document.createElement("style");
    st.textContent = `
      .stl-chips{display:flex;gap:8px;overflow-x:auto;margin:12px 0 6px;scrollbar-width:none}
      .stl-chip{flex:none;border:1px solid var(--line);background:var(--card);color:var(--mute);border-radius:99px;padding:9px 14px;font-weight:600}
      .stl-chip.on{background:var(--tint);color:var(--brand);border-color:var(--brand)}
      .stl{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid var(--line)}
      .stl:first-child{border-top:0}
      .stl-main{min-width:0}
      .stl-main b{overflow-wrap:anywhere}
      .stl-side{display:flex;flex-direction:column;align-items:flex-end;gap:6px;flex:none}
      .stl-d{font-weight:800;font-size:15px;white-space:nowrap}
      .stl-d.ok{color:var(--ok)}.stl-d.warn{color:var(--warn)}.stl-d.bad{color:var(--bad)}
      .stl-h{padding:12px 0 4px;font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--mute)}
      .stl-disc{border:1px solid var(--line);background:transparent;color:var(--mute);border-radius:99px;padding:6px 12px;font-weight:700;font-size:14px}
      .stl-disc.on{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}`;
    document.head.appendChild(st);
  })();

  const dmy = iso => iso ? iso.split("-").reverse().join(".") : "—";
  const lmsg = (t, bad) => { const m = q("stListMsg"); if (m) { m.textContent = t; m.style.color = bad ? "var(--warn)" : "var(--ok)"; } };
  const LF = {
    active: i => i.days === null || i.days >= 0,   // діючі: не прострочені (без дати теж тут, внизу)
    expired: i => i.days !== null && i.days < 0,
    all: () => true,
    soon: i => i.days !== null && i.days >= 0 && i.days <= 3, disc: i => i.discount };
  // Групи: 0 діючі (найближчий термін першим), 1 без дати, 2 прострочені (щойно вийшов термін першими)
  const grp = it => it.days === null ? 1 : it.days < 0 ? 2 : 0;
  const GROUP_TITLE = ["Діючі, найближчий термін зверху", "Без дати", "Прострочені"];
  function order(a, b) {
    const ga = grp(a.it), gb = grp(b.it);
    if (ga !== gb) return ga - gb;
    const byName = a.it.name.localeCompare(b.it.name, "uk");
    if (ga === 2) return b.it.days - a.it.days || byName;
    if (ga === 0) return a.it.days - b.it.days || byName;
    return byName;
  }

  function dayInfo(d) {
    if (d === null) return { t: "без дати", c: "" };
    if (d < 0) return { t: "прострочено на " + (-d) + " дн", c: "bad" };
    if (d === 0) return { t: "сьогодні", c: "bad" };
    return { t: d + " дн", c: d <= 3 ? "warn" : "ok" };
  }

  function renderList() {
    if (!items) return;
    const cnt = f => items.filter(LF[f]).length;
    q("stChips").innerHTML = [["active", "Активні"], ["expired", "Прострочені"], ["all", "Усі разом"], ["soon", "До 3 днів"], ["disc", "Зі знижкою"]]
      .map(([k, n]) => `<button class="stl-chip${lfilter === k ? " on" : ""}" data-lf="${k}">${n} (${cnt(k)})</button>`).join("");
    const w = lquery.toLocaleLowerCase("uk");
    const shown = items.map((it, i) => ({ it, i })).filter(x => LF[lfilter](x.it) &&
      (!w || x.it.name.toLocaleLowerCase("uk").includes(w) || x.it.code.toLowerCase().includes(w)))
      .sort(order);
    const titles = lfilter === "all" || lfilter === "disc"; // у змішаних списках показуємо назви груп
    let lastGroup = -1;
    q("stRows").innerHTML = shown.length ? shown.map(({ it, i }) => {
      const d = dayInfo(it.days);
      let head = "";
      if (titles && grp(it) !== lastGroup) { lastGroup = grp(it); head = `<div class="stl-h">${GROUP_TITLE[lastGroup]}</div>`; }
      return head + `<div class="stl"><div class="stl-main"><b>${esc(it.name)}</b>
        <div class="mute">${it.code ? esc(it.code) + " · " : ""}${esc(it.qty)} шт · до ${dmy(it.date)}${it.note ? " · " + esc(it.note) : ""}</div></div>
        <div class="stl-side"><span class="stl-d ${d.c}">${d.t}</span>
        <button class="stl-disc${it.discount ? " on" : ""}" data-disc="${i}" aria-pressed="${it.discount}">−20%</button></div></div>`;
    }).join("") : '<div class="mute" style="padding:16px 0">' + (lquery ? "Нічого не знайдено" : lfilter === "expired" ? "Прострочених немає" : lfilter === "active" ? "Діючих записів немає" : "Нічого не знайдено") + "</div>";
  }

  async function loadList() {
    lmsg("");
    if (!items) q("stRows").innerHTML = '<div class="mute" style="padding:16px 0">Завантаження…</div>';
    try { items = await api("stList"); renderList(); }
    catch (e) { q("stRows").innerHTML = '<div class="mute" style="padding:16px 0">' + esc(e.message) + "</div>"; }
  }

  async function toggleDisc(i) {
    const it = items[i], on = !it.discount;
    it.discount = on; renderList();
    try { await api("stDiscount", { row: it.row, name: it.name, on: on }); }
    catch (e) { it.discount = !on; renderList(); lmsg(e.message, true); }
  }

  function go(view) {
    if (view !== "add") stopScan();
    q("stMenu").classList.toggle("hidden", view !== "menu");
    q("stAddView").classList.toggle("hidden", view !== "add");
    q("stListView").classList.toggle("hidden", view !== "list");
    if (view === "add" && !catalog) loadCatalog();
    if (view === "list") { lfilter = "active"; lquery = ""; q("stSearch").value = ""; if (items) renderList(); loadList(); }
    window.scrollTo(0, 0);
  }

  return {
    mount(el) {
      if (root !== el) {
        root = el;
        root.innerHTML = MENU + `<div id="stAddView" class="hidden">${BACK}${HTML}</div><div id="stListView" class="hidden">${LIST_SHELL}</div>`;
        q("stName").addEventListener("input", onName);
        q("stCode").addEventListener("input", onCode);
        q("stBar").addEventListener("input", onBarcode);
        q("stScan").onclick = startScan;
        q("stClose").onclick = stopScan;
        q("stAdd").onclick = submit;
        q("stSearch").addEventListener("input", e => { lquery = e.target.value.trim(); renderList(); });
        q("stReload").onclick = loadList;
        root.addEventListener("click", e => {
          const b = e.target.closest("[data-go],[data-lf],[data-disc]"); if (!b) return;
          if (b.dataset.go) go(b.dataset.go);
          else if (b.dataset.lf) { lfilter = b.dataset.lf; renderList(); }
          else toggleDisc(Number(b.dataset.disc));
        });
      }
      go("menu");
    },
    reset() { if (root) { stopScan(); root.innerHTML = ""; root = null; } catalog = null; recent = []; items = null; lfilter = "active"; lquery = ""; }
  };
})();
