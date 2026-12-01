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

  return {
    mount(el) {
      if (root !== el) {
        root = el; root.innerHTML = HTML;
        q("stName").addEventListener("input", onName);
        q("stCode").addEventListener("input", onCode);
        q("stBar").addEventListener("input", onBarcode);
        q("stScan").onclick = startScan;
        q("stClose").onclick = stopScan;
        q("stAdd").onclick = submit;
      }
      if (!catalog) loadCatalog();
    },
    reset() { if (root) { stopScan(); root.innerHTML = ""; root = null; } catalog = null; recent = []; }
  };
})();
