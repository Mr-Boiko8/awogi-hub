// st.js: вкладка СТ. Код, назва або сканування штрихкоду, кількість, кінцевий термін, примітка.
window.HubST = (function () {
  let root = null, catalog = null, recent = [], reader = null, sending = false;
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
      <div class="scanbar"><span>Наведіть камеру на штрихкод</span><button class="btn sm alt" id="stClose" style="color:#fff;border-color:#888">Закрити</button></div>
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

  async function startScan() {
    if (!window.ZXing) { flash("Сканер не завантажився. Перевірте інтернет і оновіть сторінку.", true); return; }
    q("stScanWrap").classList.remove("hidden");
    const Z = ZXing, hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.ITF]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    reader = new Z.BrowserMultiFormatReader(hints, 300);
    try {
      await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } },
        q("stVideo"),
        res => { if (res) { const t = res.getText(); stopScan(); if (navigator.vibrate) navigator.vibrate(80); onScanned(t); } });
    } catch (e) { stopScan(); flash("Немає доступу до камери: " + (e.message || e.name), true); }
  }

  function stopScan() {
    if (reader) { try { reader.reset(); } catch (e) {} reader = null; }
    q("stScanWrap").classList.add("hidden");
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
