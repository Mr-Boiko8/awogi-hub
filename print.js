// print.js: друк етикеток (X6 FC через Web Bluetooth). Екран будується один раз,
// тому принтер залишається підключеним при переході між вкладками.
window.HubPrint = (function () {
  'use strict';

  const X6_SERVICE = '49535343-fe7d-4ae5-8fa9-9fafd205e455';
  const X6_TX = '49535343-8841-43f4-a8d4-ecbe34729bb3';

  let root = null, built = false, productsLoaded = false;
  let products = [], selectedProduct = null, currentFilter = 'Усі';
  let x6Device = null, x6Tx = null, printing = false, stopRequested = false;
  let manualTime = false, userClosed = false, reconnecting = false;

  const label = { w: 24, h: 14, gap: 2.5, shift: 0, feedOut: 0, textW: 22, textH: 12, init: 'off', ruler: 50 };
  try { Object.assign(label, JSON.parse(localStorage.getItem('wogLabel') || '{}')); } catch (e) {}
  // Одноразово: етикетка 14 мм + 2,5 мм проміжок (крок 16,5 мм), без додаткової прокрутки в кінці
  try { if (localStorage.getItem('wogLabelV') !== '3') { label.gap = 2.5; label.feedOut = 0; localStorage.setItem('wogLabelV', '3'); localStorage.setItem('wogLabel', JSON.stringify(label)); } } catch (e) {}
  const dots = mm => Math.round(mm * 8);
  // Корекція довжини: лінійка 50 мм має вийти рівно 50. Якщо вийшла X, рядків додається у 50 / X разів
  const corr = () => 50 / (Number(label.ruler) || 50);
  const $ = id => root.querySelector('#' + id);
  const delay = ms => new Promise(r => setTimeout(r, ms));
  const pad = n => String(n).padStart(2, '0');
  const escapeHtml = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const CSS = `
.tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:5px;margin-bottom:15px}
.tab{border:0;border-radius:10px;padding:12px 2px;font-size:13px;font-weight:700;color:var(--mute);background:transparent}
.tab.active{background:var(--tint);color:var(--brand)}
.panel{display:none}
.panel.active{display:block}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:16px;margin-bottom:13px}
h2{font-size:17px;margin:0 0 14px}
label{font-size:12px;font-weight:700;color:var(--mute);margin:12px 0 6px}
input,select{width:100%;border:1px solid var(--line);border-radius:10px;background:var(--card);padding:12px;font-size:15px;color:var(--ink);min-height:45px}
.btn{border:0;border-radius:11px;padding:14px 15px;background:var(--brand);color:var(--brand-ink);font-size:15px;font-weight:750;width:100%;margin-top:10px}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn.secondary{background:var(--tint);color:var(--brand)}
.btn.danger{background:rgba(192,57,43,.15);color:var(--bad)}
.row{display:flex;gap:10px}
.row>*{flex:1;min-width:0}
.filters{display:flex;gap:7px;margin:10px 0}
.filter{flex:1;border:1px solid var(--line);background:var(--card);color:var(--mute);padding:10px 4px;border-radius:9px;font-size:13px;font-weight:700}
.filter.active{background:var(--tint);color:var(--brand);border-color:var(--brand)}
.product-list{max-height:370px;overflow:auto}
#productPicker{max-height:232px;-webkit-overflow-scrolling:touch}
#expiryPreview{text-align:center}
#expiryPreview canvas{max-width:100%;border:1px solid var(--line);background:#fff}
.product{padding:12px 10px;border-bottom:1px solid var(--line);cursor:pointer}
.product:last-child{border-bottom:0}
.product.selected{background:var(--tint);border-radius:9px}
.product-name{font-size:15px;font-weight:750}
.product-meta{font-size:12px;color:var(--mute);margin-top:4px}
.pill{display:inline-block;padding:3px 7px;border-radius:6px;font-size:11px;font-weight:750;background:var(--tint);color:var(--brand);margin-right:5px;border:0}
.status{background:rgba(127,127,127,.12);border-radius:10px;padding:12px;font-size:14px;line-height:1.5;overflow-wrap:anywhere}
.status.ok{background:rgba(31,122,69,.15);color:var(--ok)}
.status.error{background:rgba(192,57,43,.15);color:var(--bad)}
.status.warning{background:rgba(232,163,61,.18);color:var(--warn)}
.small{font-size:12px;color:var(--mute);line-height:1.5}
.selected-box{padding:12px;background:var(--tint);border-radius:11px;margin-top:10px}
.selected-box strong{color:var(--brand)}
.preview{border:1px dashed var(--line);border-radius:10px;padding:12px;font-size:13px;line-height:1.6}
.history-item{padding:12px 0;border-bottom:1px solid var(--line)}
.history-item:last-child{border-bottom:0}
.history-title{font-weight:750;font-size:15px}
.history-meta{color:var(--mute);font-size:12px;line-height:1.6;margin-top:4px}
.progress{height:8px;background:var(--line);border-radius:8px;overflow:hidden;margin-top:10px}
.progress>div{height:100%;width:0;background:var(--brand);transition:width .15s}`;

  const HTML = `
<div class="tabs">
  <button class="tab active" data-tab="print">Друк</button>
  <button class="tab" data-tab="products">Продукти</button>
  <button class="tab" data-tab="history">Історія</button>
  <button class="tab" data-tab="printer">Принтер</button>
</div>
<section class="panel active" id="panel-print">
  <div class="card">
    <h2>Вибір продукту</h2>
    <input id="search" placeholder="Пошук продукту..." autocomplete="off">
    <div class="filters">
      <button class="filter active" data-filter="Усі">Усі</button>
      <button class="filter" data-filter="Страва">Страва</button>
      <button class="filter" data-filter="Інгредієнт">Інгредієнт</button>
    </div>
    <div class="product-list" id="productPicker"><div class="small">Завантаження продуктів...</div></div>
    <div class="selected-box" id="selectedBox">Продукт не вибрано</div>
  </div>
  <div class="card">
    <h2>Параметри етикетки</h2>
    <label for="manufacture">Дата та час виготовлення</label>
    <div class="row">
      <input type="datetime-local" id="manufacture">
      <button class="btn secondary" id="nowButton" style="flex:0 0 90px;margin-top:0">Зараз</button>
    </div>
    <label for="quantity">Кількість етикеток</label>
    <input type="number" id="quantity" min="1" max="100" value="1">
    <div class="preview" id="expiryPreview" style="margin-top:12px">Спочатку виберіть продукт.</div>
    <button class="btn" id="printButton" disabled>Надрукувати етикетки</button>
    <button class="btn danger" id="stopButton" hidden>Зупинити друк</button>
    <div class="progress"><div id="progressBar"></div></div>
    <div class="small" id="printProgress"></div>
  </div>
</section>
<section class="panel" id="panel-products">
  <div class="card">
    <h2>База продуктів</h2>
    <div class="small">Дані з аркуша «Терміни ГХ». Редагування тут не передбачено.</div>
    <div id="productsFull" class="product-list" style="margin-top:12px"></div>
  </div>
</section>
<section class="panel" id="panel-history">
  <div class="card">
    <h2>Історія друку</h2>
    <button class="btn secondary" id="refreshHistory">Оновити історію</button>
    <div id="historyList" style="margin-top:12px"><div class="small">Завантаження...</div></div>
  </div>
</section>
<section class="panel" id="panel-printer">
  <div class="card">
    <h2>Bluetooth-принтер</h2>
    <div class="status warning" id="bluetoothStatus">Принтер не підключено.</div>
    <div class="small" id="printerInfo" style="margin-top:8px">Модель: X6 FC</div>
    <button class="btn" id="connectButton">Підключити X6 FC</button>
    <button class="btn secondary" id="testButton" disabled>Тестова етикетка</button>
    <p class="small">Потрібен браузер з підтримкою Web Bluetooth. На iPhone використовуйте Bluefy. Виберіть BLE-пристрій принтера.</p>
  </div>
  <div class="card">
    <h2>Етикетка та калібрування</h2>
    <label for="preset">Розмір (ширина × висота)</label>
    <select id="preset">
      <option value="24x14">24 × 14 мм</option>
      <option value="26x16">26 × 16 мм</option>
      <option value="custom">Свій розмір</option>
    </select>
    <div class="row">
      <div><label for="labelW">Ширина, мм</label><input type="number" id="labelW" min="20" max="48" step="0.5"></div>
      <div><label for="labelH">Висота, мм</label><input type="number" id="labelH" min="12" max="40" step="0.5"></div>
    </div>
    <div class="row">
      <div><label for="labelGap">Проміжок, мм</label><input type="number" id="labelGap" min="0" max="40" step="0.125"></div>
      <div><label for="labelShift">Зсув вправо (+) / вліво (−), мм</label><input type="number" id="labelShift" min="-14" max="14" step="0.5"></div>
    </div>
    <label for="labelInit">Команди перед друком</label>
    <select id="labelInit"><option value="off">Без команд (друк одразу)</option><option value="on">Ініціалізація та густота</option></select>
    <p class="small">Рекомендовано «Без команд»: друк починається з першого рядка, принтер нічого не просуває. Якщо друк стане блідим, увімкніть ініціалізацію.</p>
    <label for="labelStep">Крок етикетки, мм (від верху однієї до верху наступної)</label>
    <input type="number" id="labelStep" min="12" max="80" step="0.0625">
    <p class="small">Кожна наступна етикетка друкується вище? Збільште крок на стільки мм, на скільки вона зсунулась. Нижче? Зменште. Крок = висота + проміжок.</p>
    <div class="row">
      <div><label for="labelTextW">Текст: ширина, мм</label><input type="number" id="labelTextW" min="10" max="48" step="0.5"></div>
      <div><label for="labelTextH">Текст: висота, мм</label><input type="number" id="labelTextH" min="6" max="40" step="0.5"></div>
    </div>
    <label for="labelFeedOut">Від краю етикетки до лінії відриву, мм (0 = без прокрутки)</label>
    <input type="number" id="labelFeedOut" min="0" max="40" step="0.5">
    <p class="small">Крок етикетки: <b id="stepHint"></b>. Прокрутка в кінці друку: <b id="feedHint"></b>.</p>
    <button class="btn secondary" id="rulerButton" disabled>Надрукувати лінійку 50 мм</button>
    <label for="labelRuler">Скільки мм вийшла лінійка (від верхньої довгої лінії до нижньої)</label>
    <input type="number" id="labelRuler" min="30" max="70" step="0.5">
    <p class="small">Лінійка має вийти рівно 50 мм. Виміряйте її лінійкою й впишіть результат: програма сама підлаштує довжину кроку й прокрутки. Надрукуйте її двічі: довжина має збігатися.</p>
    <button class="btn secondary" id="frameButton" disabled>Надрукувати 3 рамки</button>
    <div class="row">
      <button class="btn secondary feed" data-dots="8" disabled>Підсунути 1 мм</button>
      <button class="btn secondary feed" data-dots="1" disabled>Підсунути 0,125 мм</button>
    </div>
    <p class="small">Крок однієї етикетки = висота + проміжок. Папір назад не повертається.</p>
    <label for="gapCmd">Тест датчика проміжку: команда «до наступної етикетки»</label>
    <select id="gapCmd">
      <option value="1d0c">1D 0C (найпоширеніша)</option>
      <option value="0c">0C</option>
      <option value="1d0c0c">1D 0C ×2</option>
    </select>
    <button class="btn secondary" id="gapButton" disabled>Подати до наступної етикетки</button>
    <p class="small">Надрукуйте одну етикетку, натисніть кнопку кілька разів. Якщо принтер щоразу зупиняється рівно на початку наступної етикетки, датчик працює.</p>
  </div>
</section>
<div id="message" class="status" hidden></div>`;

  function injectStyle() {
    const css = CSS.replace(/(^|})\s*([^{}]+)\{/g, (m, a, sel) =>
      a + sel.split(',').map(s => '#print-root ' + s.trim()).join(',') + '{');
    const st = document.createElement('style');
    st.textContent = '#print-root{--tint:rgba(15,150,125,.14)}' + css;
    document.head.appendChild(st);
  }

  /* ---------- статус ---------- */
  function showMessage(text, error) {
    const box = $('message');
    box.hidden = false; box.textContent = text;
    box.className = 'status ' + (error ? 'error' : 'ok');
  }
  function setBluetoothStatus(text, type) {
    const box = $('bluetoothStatus');
    box.textContent = text; box.className = 'status ' + (type || 'warning');
  }
  function headerStatus(text, on) { if (api_.onStatus) api_.onStatus(text, on); }

  /* ---------- продукти ---------- */
  async function loadProducts() {
    $('productPicker').innerHTML = '<div class="small">Завантаження...</div>';
    try {
      products = await api('products');
      productsLoaded = true;
      renderProducts(); renderFullProducts();
      if (!products.length) $('productPicker').innerHTML = '<div class="small">Продуктів не знайдено. Перевірте таблицю.</div>';
    } catch (e) {
      $('productPicker').innerHTML = '<div class="status error">' + escapeHtml(e.message) + '</div>';
    }
  }

  function renderProducts() {
    const search = $('search').value.trim().toLocaleLowerCase('uk');
    const list = products.filter(p =>
      p.name.toLocaleLowerCase('uk').includes(search) &&
      (currentFilter === 'Усі' || p.type === currentFilter));
    const box = $('productPicker');
    box.innerHTML = '';
    if (!list.length) { box.innerHTML = '<div class="small">Нічого не знайдено.</div>'; return; }
    list.forEach(p => {
      const item = document.createElement('div');
      item.className = 'product' + (selectedProduct && selectedProduct.row === p.row ? ' selected' : '');
      item.innerHTML = `<div class="product-name">${escapeHtml(p.name)}</div>
        <div class="product-meta"><span class="pill">${escapeHtml(p.type)}</span>${escapeHtml(p.term)} ${escapeHtml(p.unit)}</div>`;
      item.addEventListener('click', () => selectProduct(p));
      box.appendChild(item);
    });
  }

  function renderFullProducts() {
    const box = $('productsFull');
    box.innerHTML = '';
    products.forEach(p => {
      const item = document.createElement('div');
      item.className = 'product';
      item.innerHTML = `<div class="product-name">${escapeHtml(p.name)}</div>
        <div class="product-meta">${escapeHtml(p.type)} · ${escapeHtml(p.term)} ${escapeHtml(p.unit)}</div>`;
      box.appendChild(item);
    });
  }

  function selectProduct(p) {
    selectedProduct = p;
    $('selectedBox').innerHTML = `<strong>${escapeHtml(p.name)}</strong>
      <div class="small">${escapeHtml(p.type)} · ${escapeHtml(p.term)} ${escapeHtml(p.unit)}</div>`;
    manualTime = false;
    setPrinterButtons();
    refreshNow();
    renderProducts();
  }

  /* ---------- дати ---------- */
  function addCalendarMonths(date, amount) {
    const r = new Date(date), day = r.getDate();
    r.setDate(1); r.setMonth(r.getMonth() + amount);
    r.setDate(Math.min(day, new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate()));
    return r;
  }
  function addCalendarYears(date, amount) {
    const r = new Date(date), month = r.getMonth(), day = r.getDate();
    r.setDate(1); r.setFullYear(r.getFullYear() + amount); r.setMonth(month);
    r.setDate(Math.min(day, new Date(r.getFullYear(), month + 1, 0).getDate()));
    return r;
  }
  function getExpiryDate(p, manufacture) {
    const r = new Date(manufacture);
    switch (p.unit) {
      case 'години': r.setTime(r.getTime() + p.term * 3600000); break;
      case 'дні': r.setDate(r.getDate() + p.term); break;
      case 'місяці': return addCalendarMonths(r, p.term);
      case 'роки': return addCalendarYears(r, p.term);
      default: throw new Error('Невідома одиниця терміну');
    }
    return r;
  }
  const formatDate = d => pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear();
  const formatTime = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const toLocalInputValue = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());

  function calculateExpiry() {
    if (!selectedProduct) { $('expiryPreview').textContent = 'Спочатку виберіть продукт.'; return null; }
    const value = $('manufacture').value;
    if (!value) return null;
    const manufacture = new Date(value);
    if (Number.isNaN(manufacture.getTime())) return null;
    const expiry = getExpiryDate(selectedProduct, manufacture);
    const canvas = createLabelCanvas(selectedProduct, manufacture, expiry);
    canvas.style.width = (label.w * 9) + 'px';
    $('expiryPreview').replaceChildren(canvas);
    return { manufacture, expiry };
  }

  function refreshNow() {
    if (!manualTime) $('manufacture').value = toLocalInputValue(new Date());
    calculateExpiry();
  }

  /* ---------- етикетка ---------- */
  function createLabelCanvas(product, manufacture, expiry) {
    const canvas = document.createElement('canvas');
    canvas.width = dots(label.w); canvas.height = dots(label.h);
    const ctx = canvas.getContext('2d');
    // Поле тексту (за замовчуванням 22 × 12 мм) по центру етикетки
    const bw = Math.min(canvas.width, dots(label.textW)), bh = Math.min(canvas.height, dots(label.textH));
    const bx = Math.floor((canvas.width - bw) / 2), by = Math.floor((canvas.height - bh) / 2);
    const k = Math.min(bw / 192, bh / 110);
    const max = bw - 2;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000'; ctx.textBaseline = 'top'; ctx.textAlign = 'center';
    const font = size => { ctx.font = `bold ${size}px Arial`; };

    function wrap(text) {
      const lines = []; let line = '';
      for (const word of String(text).split(/\s+/).filter(Boolean)) {
        const test = line ? line + ' ' + word : word;
        if (ctx.measureText(test).width <= max) { line = test; continue; }
        if (line) lines.push(line);
        line = '';
        for (const ch of word) {
          if (line && ctx.measureText(line + ch).width > max) { lines.push(line); line = ''; }
          line += ch;
        }
      }
      if (line) lines.push(line);
      return lines;
    }

    let size = Math.round(21 * k);
    const minSize = Math.round(15 * k);
    font(size);
    let lines = wrap(product.name);
    while (size > minSize && lines.length > 2) { font(--size); lines = wrap(product.name); }
    if (lines.length > 2) {
      lines = lines.slice(0, 2);
      while (lines[1] && ctx.measureText(lines[1] + '…').width > max) lines[1] = lines[1].slice(0, -1);
      lines[1] += '…';
    }

    const top = by + Math.max(0, Math.floor((bh - 110 * k) / 2));
    const at = y => top + Math.round(y * k);
    const center = bx + bw / 2;
    const nameY = lines.length === 1 ? 11 : 0;
    lines.forEach((line, i) => ctx.fillText(line, center, at(nameY + i * 22)));
    ctx.fillRect(bx + 1, at(46), max, 2);

    function row(text, y, startSize) {
      let s = Math.round(startSize * k);
      font(s);
      while (s > 10 && ctx.measureText(text).width > max) font(--s);
      ctx.fillText(text, center, at(y), max);
    }
    const dateOnly = ['місяці', 'роки'].includes(product.unit);
    const stamp = d => formatDate(d).replace(/\d\d(\d\d)$/, '$1') + (dateOnly ? '' : ' ' + formatTime(d));
    row('Вигот: ' + stamp(manufacture), 51, 17);
    row('ДО: ' + stamp(expiry), 71, 22);
    row('Термін: ' + product.term + ' ' + product.unit, 95, 15);
    return canvas;
  }

  // Точний крок у рядках (дробове число): 1 рядок = 0,125 мм, тому дробову частину
  // розподіляємо між етикетками (наприклад 129 і 130 рядків по черзі = 129,5 у середньому)
  const pitchExact = () => Math.max(dots(label.h), (label.h + label.gap) * 8 * corr());
  function placeOnStrip(labelCanvas, heightOverride) {
    const strip = document.createElement('canvas');
    strip.width = 384;
    strip.height = heightOverride || Math.max(dots(label.h), Math.round((dots(label.h) + dots(label.gap)) * corr()));
    const ctx = strip.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, strip.width, strip.height);
    const x = Math.round((384 - labelCanvas.width) / 2) + dots(label.shift);
    ctx.drawImage(labelCanvas, Math.max(0, Math.min(384 - labelCanvas.width, x)), 0);
    return strip;
  }

  function canvasToPackedRows(canvas) {
    const image = canvas.getContext('2d').getImageData(0, 0, 384, canvas.height);
    const rows = [];
    for (let y = 0; y < canvas.height; y++) {
      const packet = new Uint8Array(56);
      packet.set([0x1d, 0x76, 0x30, 0x00, 0x30, 0x00, 0x01, 0x00], 0);
      for (let x = 0; x < 384; x++) {
        const i = (y * 384 + x) * 4;
        const lum = 0.299 * image.data[i] + 0.587 * image.data[i + 1] + 0.114 * image.data[i + 2];
        if (lum < 160) packet[8 + Math.floor(x / 8)] |= (0x80 >> (x % 8));
      }
      rows.push(packet);
    }
    return rows;
  }

  /* ---------- Bluetooth ---------- */
  async function writeBlePacket(data) {
    if (!x6Tx || !x6Device || !x6Device.gatt.connected) throw new Error('Принтер не підключений');
    if (x6Tx.writeValueWithResponse) await x6Tx.writeValueWithResponse(data);
    else if (x6Tx.writeValue) await x6Tx.writeValue(data);
    else throw new Error('Характеристика не підтримує запис');
  }

  const labelRows = (product, manufacture, expiry) =>
    canvasToPackedRows(placeOnStrip(createLabelCanvas(product, manufacture, expiry)));

  // count етикеток підряд із довжиною кроку, що в середньому точно дорівнює заданому
  function labelStrips(product, manufacture, expiry, count) {
    const pf = pitchExact(), base = Math.floor(pf + 1e-9), cache = {};
    const canvas = createLabelCanvas(product, manufacture, expiry);
    const rowsFor = h => cache[h] || (cache[h] = canvasToPackedRows(placeOnStrip(canvas, h)));
    const strips = [];
    for (let i = 0; i < count; i++) {
      strips.push(rowsFor(Math.floor((i + 1) * pf + 1e-9) - Math.floor(i * pf + 1e-9)));
    }
    return strips;
  }

  // Прокрутка в кінці. feedOut: відстань від нижнього краю етикетки до лінії відриву (мм).
  // 3 мм відступу вже є в кінці кожної етикетки, решта добирається цілими кроками (14 + 3 = 17 мм),
  // щоб наступна етикетка почала друкуватись з її початку.
  function feedPlan() {
    const d = Number(label.feedOut) || 0;
    const pitch = Math.max(dots(label.h), Math.round((dots(label.h) + dots(label.gap)) * corr()));
    const need = (dots(d) - dots(label.gap)) * corr();
    const rows = d > 0 && need > 0 ? Math.ceil(need / pitch) * pitch : 0;
    return { rows, mm: Math.round(rows / corr() / 8 * 10) / 10 };
  }

  // Одне завдання: етикетки йдуть підряд, друк починається з першого рядка, без пауз між етикетками.
  async function streamJob(strips, stoppable, onDone) {
    if (label.init === 'on') {
      await writeBlePacket(new Uint8Array([0x1d, 0x49, 0xf0, 25]));
      await writeBlePacket(new Uint8Array([0x1b, 0x40]));
    }
    let done = 0;
    for (const rows of strips) {
      if (stoppable && stopRequested) break;
      for (let i = 0; i < rows.length; i++) {
        await writeBlePacket(rows[i]);
        if (i % 20 === 0) $('printProgress').textContent = 'Етикетка ' + (done + 1) + ' з ' + strips.length + ', рядок ' + (i + 1) + ' / ' + rows.length;
      }
      done++;
      if (onDone) onDone(done);
    }
    const feed = done > 0 ? feedPlan().rows : 0;
    if (feed) {
      const blank = new Uint8Array(56);
      blank.set([0x1d, 0x76, 0x30, 0x00, 0x30, 0x00, 0x01, 0x00], 0);
      $('printProgress').textContent = 'Прокрутка паперу...';
      for (let i = 0; i < feed; i++) await writeBlePacket(blank);
    }
    await delay(300);
    return done;
  }

  function setPrinterButtons() {
    const off = !x6Tx || printing;
    $('testButton').disabled = off;
    $('frameButton').disabled = off;
    $('rulerButton').disabled = off;
    $('gapButton').disabled = off;
    root.querySelectorAll('.feed').forEach(b => { b.disabled = off; });
    $('printButton').disabled = off || !selectedProduct;
  }

  async function runPrinterJob(job, doneText) {
    if (printing || !x6Tx) return;
    printing = true; setPrinterButtons();
    try { await job(); showMessage(doneText); }
    catch (e) { showMessage('Помилка: ' + e.message, true); }
    finally { printing = false; setPrinterButtons(); }
  }

  // Лінійка рівно 50 мм: 400 рядків між верхньою й нижньою довгими лініями
  function printRuler() {
    return runPrinterJob(async () => {
      const mm = 50, h = dots(mm) + 2, c = document.createElement('canvas');
      c.width = 384; c.height = h;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 384, h);
      ctx.fillStyle = '#000'; ctx.font = 'bold 20px Arial'; ctx.textBaseline = 'middle';
      for (let i = 0; i <= mm; i++) {
        const y = i * 8, len = (i === 0 || i === mm) ? 384 : i % 10 === 0 ? 120 : i % 5 === 0 ? 70 : 36;
        ctx.fillRect(0, y, len, 2);
        if (i % 10 === 0 && i > 0 && i < mm) ctx.fillText(String(i), 130, y + 1);
      }
      await streamJob([canvasToPackedRows(c)], false);
    }, 'Лінійку передано. Виміряйте відстань між верхньою й нижньою довгими лініями.');
  }

  function printFrames() {
    return runPrinterJob(async () => {
      const frame = document.createElement('canvas');
      frame.width = dots(label.w); frame.height = dots(label.h);
      const ctx = frame.getContext('2d');
      ctx.font = 'bold 20px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const strips = [];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, frame.width, frame.height);
        ctx.fillStyle = '#fff'; ctx.fillRect(3, 3, frame.width - 6, frame.height - 6);
        const bw = Math.min(frame.width, dots(label.textW)), bh = Math.min(frame.height, dots(label.textH));
        ctx.strokeStyle = '#000'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
        ctx.strokeRect((frame.width - bw) / 2 + 0.5, (frame.height - bh) / 2 + 0.5, bw - 1, bh - 1);
        ctx.setLineDash([]);
        ctx.fillStyle = '#000'; ctx.fillText(String(i + 1), frame.width / 2, frame.height / 2);
        strips.push(canvasToPackedRows(placeOnStrip(frame)));
      }
      await streamJob(strips, false);
    }, 'Рамки передано. Виміряйте зсув.');
  }

  const GAP_CMDS = { '1d0c': [0x1d, 0x0c], '0c': [0x0c], '1d0c0c': [0x1d, 0x0c, 0x1d, 0x0c] };
  function gapFeed() {
    return runPrinterJob(async () => {
      await writeBlePacket(new Uint8Array(GAP_CMDS[$('gapCmd').value] || GAP_CMDS['1d0c']));
      await delay(600);
    }, 'Команду передано. Подивіться, чи зупинився принтер на початку наступної етикетки.');
  }

  function feedPaper(count) {
    return runPrinterJob(async () => {
      const blank = new Uint8Array(56);
      blank.set([0x1d, 0x76, 0x30, 0x00, 0x30, 0x00, 0x01, 0x00], 0);
      for (let i = 0; i < count; i++) await writeBlePacket(blank);
    }, 'Папір підсунуто');
  }

  async function openX6(device) {
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(X6_SERVICE);
    const ch = await service.getCharacteristic(X6_TX);
    if (userClosed || device !== x6Device) { device.gatt.disconnect(); return; }
    x6Tx = ch;
    $('printerInfo').textContent = 'Підключено: ' + (device.name || 'X6 FC');
    setBluetoothStatus('Підключено до X6 FC', 'ok');
    headerStatus('Принтер: підключено', true);
    $('connectButton').textContent = 'Відключити принтер';
    setPrinterButtons();
  }

  async function reconnectX6(device) {
    if (reconnecting) return;
    reconnecting = true;
    while (!userClosed && device === x6Device && !x6Tx) {
      try { await openX6(device); } catch (e) { await delay(5000); }
    }
    reconnecting = false;
  }

  function onX6Disconnected(event) {
    if (event.target !== x6Device) return;
    x6Tx = null; setPrinterButtons();
    $('connectButton').textContent = 'Підключити X6 FC';
    if (userClosed) return;
    $('printerInfo').textContent = 'X6 FC: немає з’єднання';
    setBluetoothStatus('Зв’язок втрачено. Підключаюся знову...', 'error');
    headerStatus('Принтер: з’єднання…', false);
    reconnectX6(event.target);
  }

  async function connectX6() {
    const button = $('connectButton');
    try {
      if (!navigator.bluetooth) throw new Error('Web Bluetooth недоступний. Перевірте Bluefy.');
      button.disabled = true;
      setBluetoothStatus('Виберіть X6 FC у вікні Bluetooth...');
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [X6_SERVICE] }], optionalServices: [X6_SERVICE]
      });
      x6Device = device; userClosed = false;
      device.addEventListener('gattserverdisconnected', onX6Disconnected);
      setBluetoothStatus('Пристрій вибрано. Встановлюємо з’єднання...');
      await openX6(device);
      showMessage('Bluetooth-з’єднання з X6 FC встановлено.');
    } catch (e) {
      x6Tx = null;
      setBluetoothStatus('Помилка підключення: ' + e.name + ': ' + e.message, 'error');
      headerStatus('Принтер: не підключено', false);
      showMessage('Не вдалося підключити X6 FC: ' + e.message, true);
    } finally {
      button.disabled = false; setPrinterButtons();
    }
  }

  function disconnectX6() {
    userClosed = true;
    if (x6Device && x6Device.gatt && x6Device.gatt.connected) x6Device.gatt.disconnect();
    x6Tx = null;
    $('connectButton').textContent = 'Підключити X6 FC';
    setPrinterButtons();
    setBluetoothStatus('Принтер відключено');
    headerStatus('Принтер: не підключено', false);
  }

  function testPrint() {
    return runPrinterJob(async () => {
      const m = new Date();
      await streamJob([labelRows({ name: 'WOG LABEL TEST', term: 24, unit: 'години' }, m, new Date(m.getTime() + 24 * 3600000))], false);
    }, 'Дані тестової етикетки передано. Перевірте друк.');
  }

  /* ---------- друк ---------- */
  async function startPrint() {
    if (printing || !selectedProduct || !x6Tx) return;
    const quantity = Number($('quantity').value);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      showMessage('Кількість копій має бути від 1 до 100.', true); return;
    }
    refreshNow();
    const product = selectedProduct;
    const calc = calculateExpiry();
    if (!calc) { showMessage('Перевірте дату та час виготовлення.', true); return; }

    printing = true; stopRequested = false;
    setPrinterButtons();
    $('progressBar').style.width = '0';
    $('stopButton').hidden = false;
    $('printProgress').textContent = 'Починаємо друк...';

    let completed = 0;
    let status = 'Передано Bluetooth; фізичний друк не підтверджено';
    const operationId = 'WOG-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);

    try {
      const strips = labelStrips(product, calc.manufacture, calc.expiry, quantity);
      await streamJob(strips, true, n => {
        completed = n;
        $('progressBar').style.width = (n / quantity * 100) + '%';
      });
      if (stopRequested) status = 'Зупинено користувачем; передано копій: ' + completed;
      $('printProgress').textContent = 'Передано: ' + completed + ' з ' + quantity;
    } catch (e) {
      status = 'Помилка передачі Bluetooth: ' + e.message + '; передано копій: ' + completed;
      showMessage(status, true);
    } finally {
      if (completed > 0) {
        try {
          await api('saveHistory', {
            operationId, name: product.name, type: product.type,
            term: product.term, unit: product.unit,
            manufactureDate: toLocalInputValue(calc.manufacture).slice(0, 10),
            manufactureTime: formatTime(calc.manufacture),
            expiryDate: toLocalInputValue(calc.expiry).slice(0, 10),
            expiryTime: formatTime(calc.expiry),
            quantity: completed,
            device: x6Device ? (x6Device.name || 'X6 FC') : 'X6 FC',
            status
          });
        } catch (e) {
          showMessage('Друк передано, але історію не збережено: ' + e.message, true);
        }
      }
      printing = false;
      $('stopButton').hidden = true;
      manualTime = false;
      refreshNow();
      setPrinterButtons();
    }
  }

  async function loadHistory() {
    $('historyList').innerHTML = '<div class="small">Завантаження...</div>';
    try {
      const history = await api('history');
      const box = $('historyList');
      box.innerHTML = '';
      if (!history.length) { box.innerHTML = '<div class="small">Історія поки порожня.</div>'; return; }
      history.forEach(h => {
        const div = document.createElement('div');
        div.className = 'history-item';
        div.innerHTML = `<div class="history-title">${escapeHtml(h.name)}</div>
          <div class="history-meta">${escapeHtml(h.printedAt)}${h.user ? ' · ' + escapeHtml(h.user) : ''}<br>
          ${escapeHtml(h.type)} · ${escapeHtml(h.term)} ${escapeHtml(h.unit)} · Копій: ${escapeHtml(h.quantity)}<br>
          Виготовлено: ${escapeHtml(h.manufactureDate)} ${escapeHtml(h.manufactureTime)}<br>
          Вжити до: ${escapeHtml(h.expiryDate)} ${escapeHtml(h.expiryTime)}<br>
          Статус: ${escapeHtml(h.status)}</div>`;
        box.appendChild(div);
      });
    } catch (e) {
      $('historyList').innerHTML = '<div class="status error">' + escapeHtml(e.message) + '</div>';
    }
  }

  /* ---------- налаштування етикетки ---------- */
  const LIMITS = { w: [20, 48], h: [12, 40], gap: [0, 40], shift: [-14, 14], feedOut: [0, 40], textW: [10, 48], textH: [6, 40], ruler: [30, 70] };
  const FIELDS = { w: 'labelW', h: 'labelH', gap: 'labelGap', shift: 'labelShift', feedOut: 'labelFeedOut', textW: 'labelTextW', textH: 'labelTextH', ruler: 'labelRuler' };

  function showLabelSettings() {
    Object.entries(FIELDS).forEach(([k, id]) => { $(id).value = label[k]; });
    const stepEl = $('stepHint'); if (stepEl) stepEl.textContent = (Math.round((label.h + label.gap) * 1000) / 1000) + ' мм';
    const stepIn = $('labelStep'); if (stepIn) stepIn.value = Math.round((label.h + label.gap) * 1000) / 1000;
    const initEl = $('labelInit'); if (initEl) initEl.value = label.init === 'on' ? 'on' : 'off';
    const fh = $('feedHint'); if (fh) { const f = feedPlan(); fh.textContent = f.rows ? f.mm + ' мм після останньої етикетки' : 'немає'; }
    const preset = label.w + 'x' + label.h;
    $('preset').value = ['24x14', '26x16'].includes(preset) ? preset : 'custom';
  }
  function saveLabelSettings() {
    Object.entries(LIMITS).forEach(([k, [min, max]]) => {
      const v = Number(label[k]);
      label[k] = Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : min;
    });
    label.textW = Math.min(label.textW, label.w); label.textH = Math.min(label.textH, label.h);
    try { localStorage.setItem('wogLabel', JSON.stringify(label)); } catch (e) {}
    showLabelSettings(); calculateExpiry();
  }

  /* ---------- побудова екрана ---------- */
  function build() {
    injectStyle();
    root.innerHTML = HTML;
    built = true;

    root.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => {
      root.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
      root.querySelectorAll('.panel').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      $('panel-' + b.dataset.tab).classList.add('active');
      if (b.dataset.tab === 'history') loadHistory();
      if (b.dataset.tab === 'products') renderFullProducts();
    }));
    root.querySelectorAll('.filter').forEach(b => b.addEventListener('click', () => {
      root.querySelectorAll('.filter').forEach(x => x.classList.remove('active'));
      b.classList.add('active'); currentFilter = b.dataset.filter; renderProducts();
    }));
    $('search').addEventListener('input', renderProducts);
    $('manufacture').addEventListener('input', () => { manualTime = true; calculateExpiry(); });
    $('nowButton').addEventListener('click', () => { manualTime = false; refreshNow(); });
    $('quantity').addEventListener('change', () => {
      $('quantity').value = Math.max(1, Math.min(100, Number($('quantity').value) || 1));
    });
    $('connectButton').addEventListener('click', () => {
      if (x6Device && x6Device.gatt && x6Device.gatt.connected) disconnectX6(); else connectX6();
    });
    $('testButton').addEventListener('click', testPrint);
    $('printButton').addEventListener('click', startPrint);
    $('stopButton').addEventListener('click', () => {
      stopRequested = true; $('printProgress').textContent = 'Зупиняємо після поточної етикетки...';
    });
    $('refreshHistory').addEventListener('click', loadHistory);
    $('frameButton').addEventListener('click', printFrames);
    $('rulerButton').addEventListener('click', printRuler);
    $('gapButton').addEventListener('click', gapFeed);
    root.querySelectorAll('.feed').forEach(b => b.addEventListener('click', () => feedPaper(Number(b.dataset.dots))));
    $('preset').addEventListener('change', () => {
      if ($('preset').value === 'custom') return;
      [label.w, label.h] = $('preset').value.split('x').map(Number);
      label.textW = label.w - 2; label.textH = label.h - 2;
      saveLabelSettings();
    });
    Object.entries(FIELDS).forEach(([k, id]) => $(id).addEventListener('change', () => {
      label[k] = $(id).value; saveLabelSettings();
    }));

    $('labelStep').addEventListener('change', () => { label.gap = Number($('labelStep').value) - label.h; saveLabelSettings(); });
    $('labelInit').addEventListener('change', () => { label.init = $('labelInit').value; saveLabelSettings(); });
    setInterval(() => { if (!printing) refreshNow(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !printing) refreshNow(); });
    saveLabelSettings();
    refreshNow();
  }

  /* ---------- публічний інтерфейс ---------- */
  const api_ = {
    onStatus: null,
    // Для розрахунку дати у вкладці ГХ: той самий розрахунок і той самий малюнок етикетки, що при друку
    expiry: (product, manufacture) => getExpiryDate(product, manufacture),
    drawLabel: (product, manufacture, expiry) => createLabelCanvas(product, manufacture, expiry),
    mount(el) {
      root = el;
      if (!built) build();
      if (!productsLoaded) loadProducts();
    },
    // Вихід або втрата сесії: очищаємо дані, принтер лишається підключеним
    reset() {
      products = []; selectedProduct = null; productsLoaded = false;
      if (built) {
        $('selectedBox').textContent = 'Продукт не вибрано';
        $('productPicker').innerHTML = ''; $('productsFull').innerHTML = '';
        $('historyList').innerHTML = ''; $('message').hidden = true;
        $('search').value = '';
        setPrinterButtons(); calculateExpiry();
      }
    }
  };
  return api_;
})();
