// st.js: вкладка СТ. Одразу список термінів придатності; кнопка «Додати» (код, назва або сканування
// штрихкоду, кількість, кінцевий термін, примітка); «Списано» для протермінованого (менеджер / адмін);
// значок уцінки −20% за правилами з аркуша; історія по товару.
window.HubST = (function () {
  let root = null, catalog = null, recent = [], sending = false, writing = false;
  const q = id => root.querySelector("#" + id);
  const digits = s => String(s || "").replace(/\D/g, "").replace(/^0+/, "");
  const canWO = () => !!(window.ME && (ME.role === "менеджер азс" || ME.role === "адмін"));

  const ICON_PLUS = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const ICON_REF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5"/></svg>';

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

  function flash(text, bad) {
    const m = q("stMsg");
    m.textContent = text;
    m.style.color = bad ? "var(--warn)" : "var(--ok)";
  }

  async function loadCatalog() {
    try {
      const list = await api("stCatalog");
      catalog = list.map(i => ({
        code: i.code,
        name: i.name,
        barcode: i.barcode,
        _c: i.code.toLowerCase(),
        _n: i.name.toLocaleLowerCase("uk"),
        _b: i.barcode.split(/[\s,;]+/).map(digits).filter(Boolean)
      }));
      q("stInfo").textContent = "Асортимент: " + catalog.length + " товарів";
    } catch (e) {
      q("stInfo").textContent = "Не вдалося завантажити асортимент: " + e.message;
    }
  }

  function fill(item) {
    q("stCode").value = item.code;
    q("stName").value = item.name;
    q("stBar").value = item.barcode;
    q("stSug").innerHTML = "";
  }

  function onName() {
    const terms = q("stName").value.toLocaleLowerCase("uk").split(/\s+/).filter(Boolean);
    const box = q("stSug");

    if (!catalog || !terms.length || (terms.length === 1 && terms[0].length < 2)) {
      box.innerHTML = "";
      return;
    }

    const found = catalog.filter(i => terms.every(t => i._n.includes(t))).slice(0, 8);
    box.innerHTML = "";

    found.forEach(i => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sug";
      b.innerHTML = esc(i.name) + "<small>" + esc(i.code) + "</small>";
      b.onclick = () => {
        fill(i);
        q("stQty").focus();
      };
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

    if (item) {
      fill(item);
      flash("Знайдено: " + item.name, false);
      q("stQty").focus();
      q("stQty").select();
    } else {
      q("stCode").value = "";
      q("stName").value = "";
      q("stBar").value = text;
      flash("Штрихкод " + text + " не знайдено в асортименті. Введіть код або назву.", true);
      q("stCode").focus();
    }
  }

  // Сканер: власний цикл. Спочатку вбудований BarcodeDetector (якщо є), далі ZXing.
  let stream = null, scanning = false, zx = null;
  const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function makeZX() {
    if (!(window.ZXing && ZXing.MultiFormatReader && ZXing.HTMLCanvasElementLuminanceSource)) return null;

    const Z = ZXing, hints = new Map(), F = Z.BarcodeFormat;
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [
      F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.ITF
    ]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);

    const r = new Z.MultiFormatReader();
    r.setHints(hints);
    return r;
  }

  const D = Math.PI / 180;
  const PASSES = [0, 90, 25, -25, 45, -45, 65, -65, 10, -10]
    .map((deg, i) => ({ a: deg * D, band: i === 0 }));

  function zxDecode(v, c, ctx, pass) {
    const vw = v.videoWidth, vh = v.videoHeight, P = PASSES[pass];
    let cw, ch, k;

    if (P.band) {
      k = Math.min(1, 1600 / vw);
      cw = Math.round(vw * k);
      ch = Math.round(vh * 0.6 * k);
    } else {
      const S = Math.min(vw, vh);
      k = Math.min(1, 1000 / S);
      cw = ch = Math.round(S * k);
    }

    c.width = cw;
    c.height = ch;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, cw, ch);
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate(P.a);
    ctx.scale(k, k);
    ctx.drawImage(v, -vw / 2, -vh / 2);

    try {
      const bmp = new ZXing.BinaryBitmap(
        new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(c))
      );
      return zx.decode(bmp).getText();
    } catch (e) {
      return null;
    }
  }

  async function startScan() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      flash("Камера недоступна в цьому браузері", true);
      return;
    }

    let native = null;
    if (window.BarcodeDetector) {
      try { native = new BarcodeDetector({ formats: FORMATS }); } catch (e) {}
    }

    zx = makeZX();

    if (!native && !zx) {
      flash("Сканер не завантажився. Перевірте інтернет і оновіть сторінку.", true);
      return;
    }

    q("stScanWrap").classList.remove("hidden");
    q("stHint").textContent = "Наведіть камеру на штрихкод";

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      });
    } catch (e) {
      stopScan();
      flash("Немає доступу до камери: " + (e.message || e.name), true);
      return;
    }

    const v = q("stVideo");
    v.setAttribute("playsinline", "");
    v.muted = true;
    v.srcObject = stream;

    try { await v.play(); } catch (e) {}
    try {
      await stream.getVideoTracks()[0].applyConstraints({
        advanced: [{ focusMode: "continuous" }]
      });
    } catch (e) {}

    scanning = true;
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const t0 = Date.now();
    let pass = 0;

    while (scanning) {
      if (v.readyState >= 2 && v.videoWidth) {
        let text = null;

        try {
          if (native) {
            const r = await native.detect(v);
            if (r.length) text = r[0].rawValue;
          }
          if (!text && zx) {
            text = zxDecode(v, c, ctx, pass % PASSES.length);
            pass++;
          }
        } catch (e) {}

        if (text && scanning) {
          stopScan();
          if (navigator.vibrate) navigator.vibrate(80);
          onScanned(text);
          return;
        }
      }

      if (Date.now() - t0 > 10000) {
        q("stHint").textContent = "Тримайте код у рамці, 10–20 см від камери, без відблисків";
      }
      await sleep(30);
    }
  }

  function stopScan() {
    scanning = false;

    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }

    if (root) {
      const v = q("stVideo");
      if (v) v.srcObject = null;
      q("stScanWrap").classList.add("hidden");
    }
  }

  async function submit() {
    if (sending) return;

    const d = {
      code: q("stCode").value.trim(),
      name: q("stName").value.trim(),
      qty: q("stQty").value.trim().replace(",", "."),
      date: q("stDate").value,
      note: q("stNote").value.trim()
    };

    if (!d.name) return flash("Вкажіть назву товару", true);
    if (!(Number(d.qty) > 0)) return flash("Вкажіть кількість", true);
    if (!d.date) return flash("Вкажіть кінцевий термін", true);

    sending = true;
    const btn = q("stAdd");
    btn.disabled = true;
    btn.textContent = "Додаю…";

    try {
      await api("stAdd", d);
      recent.unshift(d);
      recent = recent.slice(0, 5);

      ["stCode", "stName", "stBar", "stNote", "stDate"].forEach(id => {
        q(id).value = "";
      });

      q("stQty").value = "1";
      q("stSug").innerHTML = "";
      flash("Додано: " + d.name, false);
      renderRecent();
    } catch (e) {
      flash(e.message, true);
    }

    sending = false;
    btn.disabled = false;
    btn.textContent = "Додати в таблицю";
  }

  function renderRecent() {
    q("stRecent").innerHTML = recent.length
      ? '<div class="card"><h2>Додано щойно</h2>' + recent.map(r =>
        `<div class="shift"><span>${esc(r.name)}${r.note ? ' <span class="mute">(' + esc(r.note) + ")</span>" : ""}</span><span class="mute">${esc(r.qty)} шт · до ${esc(r.date.split("-").reverse().join("."))}</span></div>`
      ).join("") + "</div>"
      : "";
  }

  /* ---------- список термінів (головний екран вкладки) ---------- */
  const BACK = '<button class="btn sm alt" data-go="list" style="margin-bottom:14px">← До списку</button>';

  const LIST_SHELL = `
    <div class="stl-head"><h1 class="stl-title">Терміни придатності</h1>
      <button class="stl-ref" id="stReload" aria-label="Оновити" title="Оновити">${ICON_REF}</button></div>
    <input id="stSearch" placeholder="Пошук за назвою або кодом" autocomplete="off">
    <div class="stl-chips" id="stChips"></div>
    <div class="err" id="stListMsg" role="status" style="margin:4px 0;min-height:0"></div>
    <div class="card stl-card" id="stRows"></div>
    <div style="height:84px"></div>
    <button class="stl-fab" data-go="add" aria-label="Додати товар">${ICON_PLUS}<span>Додати</span></button>`;

  let items = null, todayItems = null, todayCanCheck = false, lfilter = "active", lquery = "", hist = null;
  let todayDraft = new Map(), todayBusyId = "", todayBusyResult = "", todaySubmitting = false, todayRetryTelegram = false;
  let recentlyWritten = new Set();

  (function listCss() {
    const st = document.createElement("style");
    st.textContent = `
      .stl-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
      .stl-title{font-size:20px;margin:0;letter-spacing:-.3px}
      .stl-ref{flex:none;width:40px;height:40px;display:grid;place-items:center;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink)}
      .stl-ref:active{background:var(--tint)}
      .stl-chips{display:flex;gap:8px;overflow-x:auto;margin:10px 0 4px;scrollbar-width:none}
      .stl-chips::-webkit-scrollbar{display:none}
      .stl-chip{flex:none;border:1px solid var(--line);background:var(--card);color:var(--mute);border-radius:99px;padding:7px 12px;font-weight:600;font-size:14px}
      .stl-chip.on{background:var(--tint);color:var(--brand);border-color:var(--brand)}
      .stl-card{padding:2px 14px}
      .stl{display:flex;gap:8px;align-items:flex-start;justify-content:space-between;padding:8px 0;border-top:1px solid var(--line);cursor:pointer;-webkit-tap-highlight-color:transparent}
      .stl:first-child{border-top:0}
      .stl-main{min-width:0}
      .stl-main b{font-size:14px;line-height:1.25;font-weight:600;overflow-wrap:anywhere}
      .stl-sub{font-size:12px;line-height:1.3;color:var(--mute);margin-top:1px;overflow-wrap:anywhere}
      .stl-hint{font-size:12px;line-height:1.3;font-weight:700;margin-top:2px}
      .stl-hint.on{color:var(--ok)}.stl-hint.off{color:var(--warn)}
      .stl-side{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex:none}
      .stl-d{font-weight:800;font-size:13px;white-space:nowrap;line-height:1.2}
      .stl-d.ok{color:var(--ok)}.stl-d.warn{color:var(--warn)}.stl-d.bad{color:var(--bad)}.stl-d.wo{color:var(--mute);font-weight:700}
      .stl-dc{font-size:12px;font-weight:800;border-radius:99px;padding:2px 9px;border:1px solid;line-height:1.35;white-space:nowrap}
      .stl-dc.off{color:var(--warn);border-color:var(--warn)}
      .stl-dc.on{background:var(--ok);border-color:var(--ok);color:#fff}
      .stl-wo{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:99px;padding:4px 11px;font-weight:700;font-size:12px}
      .stl-wo:active{background:var(--tint)}
      .stl-wo:disabled{opacity:.5}
      .stl-wo-done{font-size:12px;color:var(--mute);white-space:nowrap}
      .stl-absent{border:1px solid var(--warn);background:transparent;color:var(--warn);border-radius:99px;padding:4px 11px;font-weight:700;font-size:12px}
      .stl-absent:active{background:var(--tint)}
      .stl-absent:disabled{opacity:.5}
      .stl-absent-done{font-size:12px;font-weight:800;color:var(--warn);white-space:nowrap}
      .stl-absent-by{font-size:11px;color:var(--mute);white-space:nowrap}
      .stl-today{align-items:center}.stl-today .stl-side{gap:6px}.stl-today .stl-wo,.stl-today .stl-absent{min-width:92px;padding:7px 10px}
      .stl-spin{display:inline-block;width:13px;height:13px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;vertical-align:-2px;animation:stSpin .65s linear infinite;margin-right:5px}
      @keyframes stSpin{to{transform:rotate(360deg)}}
      .stl-today-selected{font-size:12px;font-weight:800;color:var(--ok);text-align:right;white-space:nowrap}
      .stl-today-submit{width:100%;margin:0 0 10px;padding:12px 16px;border:0;border-radius:12px;background:var(--brand);color:var(--brand-ink);font-size:14px;font-weight:800}
      .stl-today-submit:disabled{opacity:.48}
      .stl-today-retry{width:100%;margin:0 0 10px;padding:10px 14px;border:1px solid var(--warn);border-radius:12px;background:transparent;color:var(--warn);font-weight:800}
      .stl-today-progress{font-size:12px;color:var(--mute);margin:0 0 8px;text-align:center}
      .stl-h{padding:10px 0 2px;font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--mute)}
      .stl-fab{position:fixed;right:16px;bottom:24px;z-index:15;display:flex;align-items:center;gap:8px;border:0;border-radius:99px;padding:13px 20px 13px 16px;font-weight:800;font-size:15px;background:var(--brand);color:var(--brand-ink);box-shadow:0 8px 22px rgba(13,127,102,.38),0 2px 6px rgba(20,40,70,.2);-webkit-tap-highlight-color:transparent}
      .stl-fab:active{transform:scale(.97)}
      .phone .stl-fab{bottom:calc(86px + env(safe-area-inset-bottom))}
      .sth-sum{font-size:13px;color:var(--mute);margin:2px 0 4px}
      .sth-rule{display:inline-block;margin-top:8px;font-size:12px;font-weight:700;color:var(--warn);border:1px solid var(--warn);border-radius:99px;padding:3px 10px}
      .sth-rec{padding:9px 0;border-top:1px solid var(--line)}
      .sth-rec:first-child{border-top:0}
      .sth-rh{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
      .sth-rh b{font-size:14px}
      .sth-line{font-size:12px;line-height:1.35;color:var(--mute)}
      .sth-disc{margin-top:9px;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--bg)}
      .sth-disc-title{font-size:14px;font-weight:800;margin-bottom:4px}
      .sth-disc-status{font-size:13px;font-weight:800;margin-top:7px}
      .sth-disc-status.on{color:var(--ok)}
      .sth-disc-status.off{color:var(--warn)}
      .sth-disc-status.expired{color:var(--bad)}`;
    document.head.appendChild(st);
  })();

  const dmy = iso => iso ? iso.split("-").reverse().join(".") : "—";

  function stShiftDate(iso, days) {
    if (!iso || !Number.isFinite(Number(days))) return null;
    const parts = iso.split("-").map(Number);
    if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return null;

    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    d.setUTCDate(d.getUTCDate() + Number(days));

    return d.getUTCFullYear() + "-" +
      String(d.getUTCMonth() + 1).padStart(2, "0") + "-" +
      String(d.getUTCDate()).padStart(2, "0");
  }

  function discountHistory(it) {
    if (!it.disc) return "";

    const pct = Number(it.disc.pct);
    const threshold = it.disc.days == null ? null : Number(it.disc.days);

    let status = "", statusClass = "";

    if (it.days === null) {
      status = "Неможливо визначити дату початку — немає кінцевого терміну";
      statusClass = "off";
    } else if (it.days < 0) {
      status = "Термін придатності минув на " + Math.abs(it.days) + " дн. Уцінка вже неактуальна";
      statusClass = "expired";
    } else if (threshold === null || !Number.isFinite(threshold)) {
      status = "Не налаштовано кількість днів для початку уцінки";
      statusClass = "off";
    } else {
      const left = it.days - threshold;

      if (left > 0) {
        status = "Ще зарано — до початку уцінки " + left + " дн.";
        statusClass = "off";
      } else {
        status = "Можна клеїти";
        statusClass = "on";
      }
    }

    const startDate = threshold !== null && Number.isFinite(threshold)
      ? stShiftDate(it.date, -threshold)
      : null;

    return `
      <div class="sth-disc">
        <div class="sth-disc-title">Уцінка −${Number.isFinite(pct) ? pct : 0}%</div>
        <div class="sth-line">Наліпку можна клеїти за ${threshold !== null && Number.isFinite(threshold) ? threshold + " дн" : "—"} до кінцевого терміну</div>
        <div class="sth-line">Дата початку уцінки: <b>${startDate ? dmy(startDate) : "—"}</b></div>
        ${it.days !== null && it.days >= 0 && threshold !== null && Number.isFinite(threshold)
          ? `<div class="sth-line">${it.days > threshold
            ? "До початку уцінки залишилось: " + (it.days - threshold) + " дн"
            : "Період уцінки вже настав"}</div>`
          : ""}
        <div class="sth-disc-status ${statusClass}">${status}</div>
      </div>`;
  }

  const lmsg = (t, bad) => {
    const m = q("stListMsg");
    if (m) {
      m.textContent = t;
      m.style.color = bad ? "var(--warn)" : "var(--ok)";
    }
  };

  const cn = s => String(s || "").trim().replace(/^0+/, "");
  const nk = s => String(s || "").replace(/\s+/g, " ").trim().toLocaleLowerCase("uk");
  const same = (a, b) => (cn(a.code) && cn(a.code) === cn(b.code)) || nk(a.name) === nk(b.name);

  const LF = {
    today: () => false,
    active: i => !i.wo && (i.days === null || i.days >= 0),
    expired: i => i.days !== null && i.days < 0,
    absent: i => !!i.absent,
    written: i => i.wo,
    all: () => true,
    soon: i => !i.wo && i.days !== null && i.days >= 0 && i.days <= 3,
    disc: i => !i.wo && !!(i.disc && i.disc.active)
  };

  const CHIPS = [
    ["today", "Сьогодні"],
    ["active", "Активні"],
    ["expired", "Протерміновані"],
    ["absent", "Відсутні"],
    ["disc", "Уцінка −20%"],
    ["soon", "До 3 днів"],
    ["written", "Списані"],
    ["all", "Усі"]
  ];

  const grp = it => it.wo ? 3 : it.absent ? 4 : it.days === null ? 1 : it.days < 0 ? 2 : 0;
  const GROUP_TITLE = ["Діючі, найближчий термін зверху", "Без дати", "Протерміновані", "Списані", "Відсутні"];

  function order(a, b) {
    // У фільтрі «Протерміновані» статус списання/відсутності не змінює місце запису.
    if (lfilter === "expired") {
      return b.it.days - a.it.days || a.it.name.localeCompare(b.it.name, "uk");
    }

    const ga = grp(a.it), gb = grp(b.it);
    if (ga !== gb) return ga - gb;

    const byName = a.it.name.localeCompare(b.it.name, "uk");
    if (ga === 2) return b.it.days - a.it.days || byName;
    if (ga === 0) return a.it.days - b.it.days || byName;
    return byName;
  }

  function dayInfo(it) {
    if (it.wo) return { t: "списано", c: "wo" };

    const d = it.days;
    if (d === null) return { t: "без дати", c: "" };
    if (d < 0) return { t: "протерміновано на " + (-d) + " дн", c: "bad" };
    if (d === 0) return { t: "сьогодні", c: "bad" };

    return { t: d + " дн", c: d <= 3 ? "warn" : "ok" };
  }

  // Значок й підказка уцінки: лише для непротермінованих і несписаних
  function discParts(it) {
    if (!it.disc || it.wo || it.days === null || it.days < 0) {
      return { chip: "", hint: "" };
    }

    const p = it.disc.pct, on = it.disc.active;
    const chip = `<span class="stl-dc ${on ? "on" : "off"}">−${p}%${on ? " ✓" : ""}</span>`;

    const hint = on
      ? `<div class="stl-hint on">Можна клеїти −${p}%</div>`
      : it.disc.days !== null
        ? `<div class="stl-hint off">−${p}% за ${it.disc.days} дн до кінця</div>`
        : "";

    return { chip, hint };
  }

function woPart(it, i) {
  if (it.wo) {
    return `<span class="stl-wo-done">✓ ${esc(String(it.woAt || "").slice(0, 10))}</span>`;
  }

  // Якщо товар позначений як відсутній — кнопку списання не показуємо
  if (canWO() && !it.absent && it.days !== null && it.days < 0) {
    return `<button class="stl-wo" data-wo="${i}">✓ Списано</button>`;
  }

  return "";
}

  function absentPart(it, i) {
    if (it.absent) {
      return `<span class="stl-absent-done">Відсутній · ${esc(String(it.absentAt || "").slice(0, 10))}</span>` +
        (it.absentBy ? `<span class="stl-absent-by">${esc(it.absentBy)}</span>` : "");
    }

    if (canWO() && !it.wo) {
      return `<button class="stl-absent" data-absent="${i}">Відсутній</button>`;
    }

    return "";
  }

  function rowHtml(it, i) {
    const d = dayInfo(it), dp = discParts(it);

    const sub = (it.code ? esc(it.code) + " · " : "") +
      esc(it.qty) + " шт · до " + dmy(it.date) +
      (it.note ? " · " + esc(it.note) : "") +
      (it.wo && it.woBy ? " · списав: " + esc(it.woBy) : "");

    return `<div class="stl" data-hist="${i}">
      <div class="stl-main">
        <b>${esc(it.name)}</b>
        <div class="stl-sub">${sub}</div>
        ${dp.hint}
      </div>
      <div class="stl-side">
        <span class="stl-d ${d.c}">${d.t}</span>
        ${dp.chip}
        ${woPart(it, i)}
        ${absentPart(it, i)}
      </div>
    </div>`;
  }

  function renderList() {
    if (!items || !root) return;

    const cnt = f => f === "today" ? (todayItems && todayCanCheck ? todayItems.length : "") : items.filter(LF[f]).length;

    q("stChips").innerHTML = CHIPS.map(([k, n]) =>
      `<button class="stl-chip${lfilter === k ? " on" : ""}" data-lf="${k}">${n} (${cnt(k)})</button>`
    ).join("");

    const w = lquery.toLocaleLowerCase("uk");

    if (lfilter === "today") {
      const shownToday = (todayItems || []).filter(it =>
        !w || it.name.toLocaleLowerCase("uk").includes(w) || String(it.code || "").toLowerCase().includes(w)
      );
      const draftCount = todayItems ? todayItems.filter(it => todayDraft.has(String(it.recordId))).length : 0;
      const totalCount = todayItems ? todayItems.length : 0;
      const allMarked = totalCount > 0 && draftCount === totalCount;
      const retry = todayRetryTelegram
        ? `<button class="stl-today-retry" data-today-retry>↻ Повторити надсилання звіту в групу</button>` : "";
      const submit = todayCanCheck && totalCount
        ? `<div class="stl-today-progress">Позначено ${draftCount} із ${totalCount}</div>
           <button class="stl-today-submit" data-today-submit ${(!allMarked || todaySubmitting) ? "disabled" : ""}>${todaySubmitting ? '<span class="stl-spin"></span>Відправляю звіт…' : 'Відправити звіт у групу та записати дані'}</button>`
        : "";
      q("stRows").innerHTML = retry + submit + (shownToday.length
        ? shownToday.map((it, i) => todayRowHtml(it, i)).join("")
        : `<div class="mute" style="padding:16px 0">${todayItems ? "Усі товари перевірені. Дякуємо!" : "Завантаження…"}</div>`);
      return;
    }

    const shown = items.map((it, i) => ({ it, i })).filter(x =>
      (LF[lfilter](x.it) || recentlyWritten.has(String(x.it.row))) &&
      (!w || x.it.name.toLocaleLowerCase("uk").includes(w) || x.it.code.toLowerCase().includes(w))
    ).sort(order);

    const titles = lfilter === "all";
    let lastGroup = -1;

    q("stRows").innerHTML = shown.length
      ? shown.map(({ it, i }) => {
        let head = "";

        if (titles && grp(it) !== lastGroup) {
          lastGroup = grp(it);
          head = `<div class="stl-h">${GROUP_TITLE[lastGroup]}</div>`;
        }

        return head + rowHtml(it, i);
      }).join("")
      : '<div class="mute" style="padding:16px 0">' +
        (lquery
          ? "Нічого не знайдено"
          : ({ expired: "Протермінованих немає", absent: "Відсутніх товарів немає", active: "Діючих записів немає", disc: "Зараз немає товарів, які можна уцінити", written: "Списаних немає", soon: "Немає товарів із терміном до 3 днів" })[lfilter] || "Нічого не знайдено") +
        "</div>";
  }

  function todayRowHtml(it, i) {
    const key = String(it.recordId);
    const selected = todayDraft.get(key);
    const busy = todayBusyId === key;
    const spinnerYes = busy && todayBusyResult === "Є" ? '<span class="stl-spin"></span>' : '';
    const spinnerAbsent = busy && todayBusyResult === "Відсутній" ? '<span class="stl-spin"></span>' : '';
    const actions = todayCanCheck ? `<div class="stl-side">
      <button class="stl-wo" data-today-yes="${i}" ${busy || todaySubmitting ? "disabled" : ""}>${busy && todayBusyResult === "Є" ? spinnerYes : (selected && selected.result === "Є" ? "✓ " : "") }Є</button>
      <button class="stl-absent" data-today-absent="${i}" ${busy || todaySubmitting ? "disabled" : ""}>${busy && todayBusyResult === "Відсутній" ? spinnerAbsent : (selected && selected.result === "Відсутній" ? "✓ " : "") }Відсутній</button>
      ${selected ? `<span class="stl-today-selected">${selected.result === "Є" ? "Є · " + esc(selected.actualQty) + " шт." : "Відсутній"} · позначено</span>` : ""}
    </div>` : "";
    return `<div class="stl stl-today">
      <div class="stl-main"><b>${esc(it.name)}</b>
        <div class="stl-sub">${it.code ? esc(it.code) + " · " : ""}Облік: ${esc(it.qty)} шт. · Термін: ${dmy(it.date)}</div>
        ${it.wo ? '<div class="stl-hint off">Раніше позначено як списаний</div>' : ""}
        ${it.absent ? '<div class="stl-hint off">Раніше позначено як відсутній</div>' : ""}
      </div>${actions}
    </div>`;
  }

  async function loadToday() {
    todayItems = null;
    todayCanCheck = false;
    todayDraft = new Map();
    todayBusyId = "";
    renderList();
    try {
      const result = await api("stTodayList");
      todayItems = Array.isArray(result) ? result : (Array.isArray(result.items) ? result.items : []);
      todayCanCheck = !!(result && result.canCheck);
      todayRetryTelegram = !!(result && result.retryTelegram);
      if (window.updateSTBadge) updateSTBadge(todayItems.length, todayCanCheck);
      if (!todayCanCheck && window.ME && ME.role === "оператор") lmsg("Перегляд доступний, але позначати товари можна лише під час своєї зміни та до 08:30 після нічної зміни.", true);
      renderList();
    } catch (e) {
      todayItems = []; todayCanCheck = false;
      if (window.updateSTBadge) updateSTBadge(0, false);
      lmsg("Не вдалося завантажити перевірку: " + e.message, true);
      renderList();
    }
  }

  async function checkToday(index, result) {
    const it = todayItems && todayItems[index];
    if (!it || !todayCanCheck || todaySubmitting) return;
    let actualQty = 0;
    if (result === "Є") {
      const raw = prompt(`Фактична кількість товару «${it.name}»?`, String(it.qty));
      if (raw === null) return;
      actualQty = Number(String(raw).replace(",", "."));
      if (!Number.isFinite(actualQty) || actualQty <= 0 || actualQty > 100000) return lmsg("Вкажіть фактичну кількість більше нуля", true);
    }

    const key = String(it.recordId);
    todayBusyId = key;
    todayBusyResult = result;
    renderList();
    // Короткий локальний стан завантаження: жодного запиту до таблиці на кожне натискання.
    await new Promise(resolve => setTimeout(resolve, 180));
    todayDraft.set(key, { recordId: it.recordId, result: result, actualQty: actualQty });
    todayBusyId = "";
    todayBusyResult = "";
    lmsg(`Позначено: ${it.name} — ${result === "Є" ? actualQty + " шт." : "відсутній"}. Після перевірки всіх товарів натисніть «Відправити звіт».`, false);
    renderList();
  }

  async function submitToday() {
    if (todaySubmitting || !todayItems || !todayItems.length) return;
    const checks = todayItems.map(it => todayDraft.get(String(it.recordId))).filter(Boolean);
    if (checks.length !== todayItems.length) {
      return lmsg(`Ще потрібно перевірити ${todayItems.length - checks.length} товар(ів).`, true);
    }
    todaySubmitting = true;
    renderList();
    try {
      const result = await api("stTodaySubmit", { checks: checks });
      todaySubmitting = false;
      todayDraft = new Map();
      todayRetryTelegram = !(result && result.telegram && result.telegram.ok);
      if (todayRetryTelegram) {
        lmsg("Дані записано в таблицю, але Telegram не підтвердив відправлення. Можна повторити надсилання.", true);
      } else {
        lmsg(`Звіт відправлено в Telegram-групу. Записано товарів: ${result.count || checks.length}.`, false);
      }
      await loadToday();
      if (window.HubNotifications) HubNotifications.refreshBadge();
      renderList();
    } catch (e) {
      todaySubmitting = false;
      renderList();
      lmsg(e.message, true);
    }
  }

  async function retryTodayTelegram() {
    if (todaySubmitting) return;
    todaySubmitting = true;
    renderList();
    try {
      const result = await api("stTodayRetryTelegram", {});
      todaySubmitting = false;
      todayRetryTelegram = !(result && result.ok);
      lmsg(todayRetryTelegram ? "Не вдалося відправити звіт у Telegram: " + ((result && result.error) || "невідома помилка") : "Звіт успішно відправлено в Telegram-групу.", todayRetryTelegram);
      renderList();
    } catch (e) {
      todaySubmitting = false;
      todayRetryTelegram = true;
      renderList();
      lmsg(e.message, true);
    }
  }

  async function loadList() {
    lmsg("");

    if (!items) {
      q("stRows").innerHTML = '<div class="mute" style="padding:16px 0">Завантаження…</div>';
    }

    try {
      items = await api("stList");
      if (lfilter === "today") await loadToday(); else refreshView();
    } catch (e) {
      if (root && !items) {
        q("stRows").innerHTML = '<div class="mute" style="padding:16px 0">' + esc(e.message) + "</div>";
      } else {
        lmsg(e.message, true);
      }
    }
  }

  function refreshView() {
    if (!root) return;
    if (!q("stHistView").classList.contains("hidden")) renderHist();
    else renderList();
  }

  /* ---------- «Списано»: один раз, запис в аркуш ---------- */
  async function writeOff(i) {
    const it = items && items[i];
    if (!it || it.wo || it.absent || writing) return;

    writing = true;

    const prev = {
      wo: it.wo,
      woBy: it.woBy,
      woAt: it.woAt
    };

    const nowTxt = (() => {
      const d = new Date();
      const p = n => String(n).padStart(2, "0");
      return p(d.getDate()) + "." + p(d.getMonth() + 1) + "." +
        d.getFullYear() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
    })();

    recentlyWritten.add(String(it.row));
    it.wo = true;
    it.woBy = (window.ME && ME.name) || "";
    it.woAt = nowTxt;

    refreshView();

    try {
      const r = await api("stWriteOff", { row: it.row, name: it.name });

      if (r) {
        it.wo = true;
        it.woBy = r.by || it.woBy;
        it.woAt = r.at || it.woAt;
      }
    } catch (e) {
      it.wo = prev.wo;
      it.woBy = prev.woBy;
      it.woAt = prev.woAt;
      recentlyWritten.delete(String(it.row));
      lmsg(e.message, true);
    }

    writing = false;
    refreshView();
  }

  /* ---------- «Відсутній»: фіксуємо конкретний запис товару ---------- */
  async function markAbsent(i) {
    const it = items && items[i];
    if (!it || it.absent || it.wo || !canWO() || writing) return;

    if (!confirm(`Позначити «${it.name}» (${it.qty} шт., термін до ${dmy(it.date)}) як відсутній?`)) return;

    writing = true;

    const prev = {
      absent: it.absent,
      absentBy: it.absentBy,
      absentAt: it.absentAt
    };

    const now = new Date();
    const p2 = n => String(n).padStart(2, "0");
    const nowTxt = p2(now.getDate()) + "." + p2(now.getMonth() + 1) + "." + now.getFullYear() +
      " " + p2(now.getHours()) + ":" + p2(now.getMinutes());

    it.absent = true;
    it.absentBy = (window.ME && ME.name) || "";
    it.absentAt = nowTxt;
    refreshView();

    try {
      const r = await api("stMarkAbsent", {
        row: it.row,
        name: it.name,
        code: it.code,
        date: it.date,
        qty: it.qty
      });

      if (r) {
        it.absent = true;
        it.absentBy = r.by || it.absentBy;
        it.absentAt = r.at || it.absentAt;
      }
    } catch (e) {
      it.absent = prev.absent;
      it.absentBy = prev.absentBy;
      it.absentAt = prev.absentAt;
      lmsg(e.message, true);
    }

    writing = false;
    refreshView();
  }

  /* ---------- історія товару ---------- */
  function renderHist() {
    const box = q("stHistView");

    const recs = items.map((it, i) => ({ it, i }))
      .filter(x => same(x.it, hist))
      .sort((a, b) =>
        (b.it.date || "").localeCompare(a.it.date || "") || b.it.row - a.it.row
      );

    const first = recs[0] && recs[0].it;
    const name = first ? first.name : hist.name;
    const code = (recs.find(x => x.it.code) || { it: hist }).it.code;
    const wo = recs.filter(x => x.it.wo).length;

    box.innerHTML = BACK + `
      <h1 class="stl-title" style="margin-bottom:2px">${esc(name)}</h1>
      <div class="sth-sum">
        ${code ? "Код " + esc(code) + " · " : ""}
        записів: ${recs.length}${wo ? " · списано: " + wo : ""}
      </div>
      <div class="card stl-card" style="margin-top:12px">
        ${recs.length ? recs.map(({ it, i }) => {
          const d = dayInfo(it), dp = discParts(it);

          return `<div class="sth-rec">
            <div class="sth-rh">
              <b>до ${dmy(it.date)}</b>
              <span class="stl-d ${d.c}">${d.t}</span>
            </div>
            <div class="sth-line">${esc(it.qty)} шт${it.note ? " · " + esc(it.note) : ""}</div>
            <div class="sth-line">Внесено ${esc(it.added || "—")}${it.who ? " · " + esc(it.who) : ""}</div>
            ${it.wo ? `<div class="sth-line">Списано ${esc(it.woAt || "")}${it.woBy ? " · " + esc(it.woBy) : ""}</div>` : ""}
            ${it.absent ? `<div class="sth-line">Відсутній з ${esc(it.absentAt || "")}${it.absentBy ? " · позначив: " + esc(it.absentBy) : ""}</div>` : ""}
            ${dp.hint}
            ${discountHistory(it)}
            ${woPart(it, i) ? `<div style="margin-top:6px">${woPart(it, i)}</div>` : ""}
          </div>`;
        }).join("") : '<div class="mute" style="padding:14px 0">Записів немає</div>'}
      </div>`;
  }

  function openHist(i) {
    const it = items && items[i];
    if (!it) return;

    hist = { code: it.code, name: it.name };
    go("hist");
  }

  function go(view, opts) {
    opts = opts || {};

    if (view !== "add") stopScan();

    q("stListView").classList.toggle("hidden", view !== "list");
    q("stAddView").classList.toggle("hidden", view !== "add");
    q("stHistView").classList.toggle("hidden", view !== "hist");

    if (view === "add" && !catalog) loadCatalog();

    if (view === "list") {
      if (opts.fresh) {
        lfilter = "active";
        lquery = "";
        q("stSearch").value = "";
      }

      if (items) renderList();
      loadList();
    }

    if (view === "hist") renderHist();

    window.scrollTo(0, 0);
  }

  return {
    openToday() {
      if (!root) return;
      lfilter = "today";
      go("list");
    },
    openDiscounts() {
      if (!root) return;
      lfilter = "disc";
      go("list");
    },
    mount(el) {
      if (root !== el) {
        root = el;

        root.innerHTML = `
          <div id="stListView">${LIST_SHELL}</div>
          <div id="stAddView" class="hidden">${BACK}${HTML}</div>
          <div id="stHistView" class="hidden"></div>`;

        q("stName").addEventListener("input", onName);
        q("stCode").addEventListener("input", onCode);
        q("stBar").addEventListener("input", onBarcode);
        q("stScan").onclick = startScan;
        q("stClose").onclick = stopScan;
        q("stAdd").onclick = submit;

        q("stSearch").addEventListener("input", e => {
          lquery = e.target.value.trim();
          renderList();
        });

        q("stReload").onclick = loadList;

        root.addEventListener("click", e => {
          const b = e.target.closest("[data-wo],[data-absent],[data-today-yes],[data-today-absent],[data-today-submit],[data-today-retry],[data-go],[data-lf],[data-hist]");
          if (!b) return;

          if (b.dataset.todaySubmit !== undefined) {
            submitToday();
          } else if (b.dataset.todayRetry !== undefined) {
            retryTodayTelegram();
          } else if (b.dataset.todayYes !== undefined) {
            checkToday(Number(b.dataset.todayYes), "Є");
          } else if (b.dataset.todayAbsent !== undefined) {
            checkToday(Number(b.dataset.todayAbsent), "Відсутній");
          } else if (b.dataset.wo !== undefined) {
            writeOff(Number(b.dataset.wo));
          } else if (b.dataset.absent !== undefined) {
            markAbsent(Number(b.dataset.absent));
          } else if (b.dataset.go) {
            go(b.dataset.go);
          } else if (b.dataset.lf) {
            if (lfilter !== b.dataset.lf) recentlyWritten.clear();
            lfilter = b.dataset.lf;
            if (lfilter === "today") loadToday(); else renderList();
          } else {
            openHist(Number(b.dataset.hist));
          }
        });
      }

      go("list", { fresh: true });
    },

    reset() {
      if (root) {
        stopScan();
        root.innerHTML = "";
        root = null;
      }

      catalog = null;
      recent = [];
      items = null;
      todayItems = null;
      todayCanCheck = false;
      todayDraft = new Map();
      todayBusyId = "";
      todayBusyResult = "";
      todaySubmitting = false;
      todayRetryTelegram = false;
      hist = null;
      lfilter = "active";
      lquery = "";
      recentlyWritten.clear();
      writing = false;
    }
  };
})();
