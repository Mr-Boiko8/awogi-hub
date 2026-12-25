// klc.js — вкладка «Перевірка»: контрольний лист спостереження (КЛС)
// Менеджер оцінює і надсилає звіт, оператор бачить лише свої оцінювання.
const HubKlc = (() => {
  const CLIENTS = ["Перший", "Другий", "Третій", "Четвертий", "П'ятий", "Проміжний"];
  const MAX = 28;
  const GREET = ["Вітаємо на WOG / Слава Україні!", "Добрий день"];
  const BLOCKS = [
    ["Блок 2: ОСНОВНИЙ ДІАЛОГ/ЗАМОВЛЕННЯ", [
      'Запропонував клієнту зробити замовлення: "Замовляйте, будь ласка"',
      "З'ясував номер колонки",
      "З'ясував тип та об'єм пального",
      "З'ясував форму оплати"]],
    ["Блок 3: PRIDE та АКЦІЇ", [
      "Запитав про наявність застосунку PRIDE",
      "Якщо клієнт не має застосунку, запропонував ввести № телефону",
      "Запропонував встановити застосунок PRIDE на телефон",
      "Запропонував участь в Акції щодо НП/Привітав з участю в Акції Компанії"]],
    ["Блок 4: АКТИВНА/ДОДАТКОВА ПРОПОЗИЦІЯ", [
      "Запропонував Клієнту напої та товар СТ/ГХ",
      "Запропонував фокусний товар або взяти участь в акції щодо ГХ",
      "Запропонував воду в дорогу або омивач для безпеки"]],
    ["Блок 5: РОЗРАХУНОК та ВИДАЧА ТОВАРУ", [
      "Озвучив замовлення та суму до оплати",
      "Проінформував про наявність ... грн/л на PRIDE",
      "Назвав отриману від клієнта суму готівки",
      "Озвучив суму решти",
      "Повідомив про № та готовність замовлення ГХ",
      'Під час видачі замовлення Клієнту побажав "Смачного"']],
    ["Блок 6: ПРОЩАННЯ", [
      "Щасливої дороги",
      "Чекаємо на WOG або Все буде Україна!"]],
    ["Блок 7: Загальна поведінка", [
      "Першим активно починає діалог",
      "Дивиться в очі при спілкуванні",
      "Привітний, проявляє увагу до потреб клієнта",
      "Стоїть рівно, не спирається / не сидить",
      "Говорить чітко, достатньо голосно",
      "Дає решту повністю або нараховує на PRIDE",
      "Видає клієнту чек",
      "Одяг чистий, зовн.вигляд відповідає стандартам"]]
  ];
  const TOTAL = BLOCKS.reduce((s, b) => s + b[1].length, 0); // 27

  let data = null;       // { manager, records, workers, reports, today }
  let failed = "";
  let loading = false;
  let view = { name: "list" };
  let draft = null;      // форма
  let filter = "";       // фільтр менеджера за оператором
  let notice = "";       // повідомлення зверху
  let confirmAsk = "";   // двоетапне підтвердження відправки
  let busy = false;
  let newDialog = false;
  let tabEl = null;
  let version = 0;

  const style = document.createElement("style");
  style.textContent = `
    .kl-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:12px}
    .kl-head h1{margin:0;margin-right:auto}
    .kl-btn{min-height:48px;border:1px solid var(--line);border-radius:13px;padding:10px 16px;background:var(--card);color:var(--ink);font:inherit;font-weight:700}
    .kl-btn.main{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
    .kl-btn.red{color:var(--bad);border-color:var(--bad)}
    .kl-btn.wide{display:block;width:100%;min-height:56px;font-size:17px;margin-top:12px}
    .kl-btn:disabled{opacity:.5}
    .kl-select,.kl-date,.kl-note{width:100%;min-height:48px;border:2px solid var(--line);border-radius:13px;padding:10px 12px;background:var(--card);color:var(--ink);font:inherit}
    .kl-note{min-height:90px;resize:vertical}
    .kl-list{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr))}
    .kl-card{display:block;width:100%;text-align:left;padding:14px;border:1px solid var(--line);border-left:7px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);font:inherit;box-shadow:var(--shadow);min-width:0}
    .kl-card b{display:block;font-size:17px;overflow-wrap:anywhere;margin-bottom:4px}
    .kl-card.ok{border-left-color:var(--ok)}
    .kl-card.warn{border-left-color:var(--warn)}
    .kl-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13px;color:var(--mute)}
    .kl-chip{border:1px solid currentColor;border-radius:99px;padding:1px 9px;font-weight:700;font-size:12px;color:var(--mute)}
    .kl-chip.ok{color:var(--ok)} .kl-chip.warn{color:var(--warn)} .kl-chip.bad{color:var(--bad)}
    .kl-tiles{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(min(190px,100%),1fr));margin-top:12px}
    .kl-tile{border:1px solid var(--line);border-radius:16px;padding:14px;background:var(--card);color:var(--ink);font:inherit;text-align:left;min-height:84px}
    .kl-tile b{display:block;font-size:16px}
    .kl-tile.done{border-color:var(--ok);background:var(--tint)}
    .kl-tile .mute{font-size:14px}
    .kl-block{margin:18px 0 6px;display:flex;align-items:center;gap:10px}
    .kl-block h2{margin:0;margin-right:auto;font-size:15px;letter-spacing:.02em}
    .kl-q{border:2px solid var(--line);border-radius:14px;padding:10px 12px;margin-bottom:8px;background:var(--card)}
    .kl-q.miss{border-color:var(--bad)}
    .kl-q p{margin:0 0 8px;overflow-wrap:anywhere}
    .kl-yn{display:flex;gap:8px}
    .kl-yn button,.kl-greet button{flex:1;min-height:50px;border:2px solid var(--line);border-radius:12px;background:transparent;color:var(--ink);font:inherit;font-weight:800;font-size:16px}
    .kl-yn button.yes.on{background:var(--ok);border-color:var(--ok);color:#fff}
    .kl-yn button.no.on{background:var(--bad);border-color:var(--bad);color:#fff}
    .kl-greet{display:grid;gap:8px}
    .kl-greet button{text-align:left;padding:10px 14px}
    .kl-greet button.on{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}
    .kl-bar{position:sticky;bottom:0;z-index:6;margin:16px -4px 0;padding:10px 4px calc(10px + env(safe-area-inset-bottom));background:var(--bg);border-top:1px solid var(--line);display:flex;gap:10px;align-items:center}
    .kl-bar .sc{flex:1;font-weight:800}
    .kl-bar .sc small{display:block;font-weight:500;color:var(--mute)}
    .kl-msg{border-radius:14px;padding:12px 14px;margin-bottom:12px;background:var(--tint);border:1px solid var(--line)}
    .kl-msg.bad{border-color:var(--bad);color:var(--bad)}
    .kl-ask{border:2px solid var(--warn);border-radius:14px;padding:12px;margin-top:12px}
    .kl-ask .row{display:flex;gap:8px;margin-top:10px}.kl-ask .row .kl-btn{flex:1}
    .kl-ro{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--line)}
    .kl-ro span:first-child{overflow-wrap:anywhere}
    .kl-ro .y{color:var(--ok);font-weight:800}.kl-ro .n{color:var(--bad);font-weight:800}
    .kl-overlay{position:fixed;inset:0;z-index:40;background:rgba(0,0,0,.6);padding:16px;overflow:auto}
    .kl-dialog{max-width:460px;margin:8vh auto 0;background:var(--card);border-radius:20px;padding:18px}
    .kl-dialog label{display:block;font-weight:700;margin:12px 0 6px}
  `;
  document.head.appendChild(style);

  const isManager = () => !!(data && data.manager);
  const key = s => String(s || "").normalize("NFC").replace(/[’ʼ‘`´′]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
  const stars = n => { let s = ""; for (let i = 0; i < 5; i++) s += i < n ? "⭐" : "☆"; return s; };
  const dayText = d => { const p = String(d).split("-"); return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : d; };
  const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

  async function call(op, extra) {
    return api("klc", Object.assign({ op }, extra || {}));
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    const my = version;
    try {
      const r = await call("load");
      if (my !== version) return;
      if (r && r.error) throw new Error(r.error);
      data = r; failed = "";
    } catch (e) {
      if (my !== version) return;
      failed = e.message || "Немає зв’язку";
    } finally { loading = false; }
    if (my === version) render();
  }

  // ---------- Дані ----------

  function sessions() {
    const map = {};
    (data.records || []).forEach(r => {
      const k = r.day + "|" + key(r.operator);
      (map[k] = map[k] || { day: r.day, operator: r.operator, recs: {}, ts: 0 }).recs[r.client] = r;
      if (r.ts > map[k].ts) map[k].ts = r.ts;
    });
    return Object.keys(map).map(k => map[k]).sort((a, b) =>
      a.day < b.day ? 1 : a.day > b.day ? -1 : a.operator.localeCompare(b.operator, "uk"));
  }

  function findSession(op, day) {
    const hit = sessions().filter(s => s.day === day && key(s.operator) === key(op))[0];
    return hit || { day, operator: op, recs: {}, ts: 0 };
  }

  const regularCount = s => CLIENTS.slice(0, 5).filter(c => s.recs[c]).length;
  const isComplete = s => !!s.recs["Проміжний"] || regularCount(s) === 5;
  const recCount = s => CLIENTS.filter(c => s.recs[c]).length;
  function average(s) {
    const list = CLIENTS.filter(c => s.recs[c]).map(c => s.recs[c].score);
    return list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length * 10) / 10 : 0;
  }
  function reportState(s) {
    const rep = data.reports && data.reports[s.day + "|" + key(s.operator)];
    if (!rep || !rep.sent) return "none";
    return s.ts > rep.ts ? "changed" : "sent";
  }

  // ---------- Малювання ----------

  function render() {
    if (!tabEl) return;
    const msg = notice ? `<div class="kl-msg ${/^⚠/.test(notice) ? "bad" : ""}">${esc(notice)}</div>` : "";
    let html;
    if (!data) {
      html = failed
        ? `<div class="empty">${esc(failed)}<br><button class="kl-btn" data-act="retry" style="margin-top:12px">Повторити</button></div>`
        : `<div class="empty">Завантаження…</div>`;
    } else if (view.name === "form") html = renderForm();
    else if (view.name === "detail") html = renderDetail();
    else if (view.name === "session") html = renderSession();
    else html = renderList();
    tabEl.innerHTML = msg + html + (newDialog ? renderNew() : "");
  }

  function renderList() {
    const manager = isManager();
    let list = sessions();
    if (manager && filter) list = list.filter(s => key(s.operator) === key(filter));
    const head = `<div class="kl-head"><h1>Перевірка</h1>${manager ? '<button class="kl-btn main" data-act="new">+ Нова перевірка</button>' : ""}</div>`;
    const filt = manager && (data.workers || []).length
      ? `<select class="kl-select" data-act="filter" style="margin-bottom:12px"><option value="">Усі оператори</option>${data.workers.map(w =>
        `<option value="${esc(w)}"${key(w) === key(filter) ? " selected" : ""}>${esc(w)}</option>`).join("")}</select>` : "";
    if (!list.length) {
      return head + filt + `<div class="empty">${manager ? "Оцінювань ще немає. Натисніть «Нова перевірка»." : "Ваших оцінювань поки немає."}</div>`;
    }
    const cards = list.map(s => {
      const st = reportState(s);
      const count = s.recs["Проміжний"] && regularCount(s) === 0 ? "Проміжний" : `Оцінено ${recCount(s)} з 5`;
      const chip = !manager ? "" : st === "sent" ? '<span class="kl-chip ok">Звіт надіслано</span>'
        : st === "changed" ? '<span class="kl-chip warn">Є зміни після відправки</span>'
        : '<span class="kl-chip bad">Не надіслано</span>';
      const avg = average(s);
      return `<button class="kl-card ${isComplete(s) ? "ok" : "warn"}" data-act="open" data-op="${esc(s.operator)}" data-day="${esc(s.day)}">
        ${manager ? `<b>${esc(s.operator)}</b>` : ""}
        <b${manager ? ' style="font-size:15px;font-weight:600"' : ""}>${esc(dayText(s.day))}</b>
        <div class="kl-meta"><span>${esc(count)}</span><span>· середній бал ${avg} / ${MAX} ${stars(Math.round(avg / MAX * 5))}</span>${chip}</div>
      </button>`;
    }).join("");
    return head + filt + `<div class="kl-list">${cards}</div>`;
  }

  function renderSession() {
    const manager = isManager();
    const s = findSession(view.op, view.day);
    const tiles = CLIENTS.filter(c => manager || s.recs[c]).map(c => {
      const r = s.recs[c];
      return `<button class="kl-tile ${r ? "done" : ""}" data-act="${manager ? "client" : "detail"}" data-client="${esc(c)}">
        <b>${esc(c)}</b>
        <span class="mute">${r ? `${r.score} / ${MAX} ${stars(r.stars)}` : "Не оцінено"}</span></button>`;
    }).join("");
    let bottom = "";
    if (manager) {
      const st = reportState(s);
      bottom = `<button class="kl-btn main wide${busy ? " is-busy" : ""}" data-act="send" ${busy || !recCount(s) ? "disabled" : ""}>${busy ? "Надсилаю…" : st === "none" ? "Надіслати звіт" : "Надіслати звіт ще раз"}</button>`;
      if (st === "sent") bottom += `<p class="mute">Звіт уже надіслано.</p>`;
      if (st === "changed") bottom += `<p class="mute" style="color:var(--warn)">Після відправки були зміни — надішліть звіт ще раз, щоб у групі були свіжі дані.</p>`;
      if (confirmAsk) {
        bottom += `<div class="kl-ask"><b>${esc(confirmAsk)}</b><div class="row">
          <button class="kl-btn" data-act="send-no">Скасувати</button>
          <button class="kl-btn main" data-act="send-yes">Так, надіслати</button></div></div>`;
      }
    }
    return `<div class="kl-head"><button class="kl-btn" data-act="back">← Назад</button><h1 style="font-size:20px">${esc(s.operator)}</h1></div>
      <p class="mute" style="margin-top:-4px">${esc(dayText(s.day))}${recCount(s) ? ` · середній бал ${average(s)} / ${MAX}` : ""}</p>
      <div class="kl-tiles">${tiles}</div>${bottom}`;
  }

  function renderForm() {
    const d = draft;
    const sc = score(d);
    let i = 0;
    const blocks = BLOCKS.map(b => {
      const from = i;
      const qs = b[1].map(q => {
        const n = i++;
        const a = d.answers[n];
        return `<div class="kl-q ${d.showMiss && a == null ? "miss" : ""}" data-q="${n}"><p>${esc(q)}</p><div class="kl-yn">
          <button class="yes ${a === 1 ? "on" : ""}" data-act="ans" data-n="${n}" data-v="1" aria-pressed="${a === 1}">Так</button>
          <button class="no ${a === 0 ? "on" : ""}" data-act="ans" data-n="${n}" data-v="0" aria-pressed="${a === 0}">Ні</button></div></div>`;
      }).join("");
      return `<div class="kl-block"><h2>${esc(b[0])}</h2><button class="kl-btn" style="min-height:40px;padding:4px 12px" data-act="all" data-from="${from}" data-to="${i}">Усе «Так»</button></div>${qs}`;
    }).join("");
    return `<div class="kl-head"><button class="kl-btn" data-act="back">← Назад</button><h1 style="font-size:20px">${esc(draft.client)}</h1></div>
      <p class="mute" style="margin-top:-4px">${esc(draft.operator)} · ${esc(dayText(draft.day))}</p>
      <div class="kl-block"><h2>Блок 1: ПРИВІТАННЯ</h2></div>
      <div class="kl-q ${d.showMiss && d.greet == null ? "miss" : ""}" data-q="greet"><div class="kl-greet">
        <button class="${d.greet === 1 ? "on" : ""}" data-act="greet" data-v="1">${esc(GREET[0])}</button>
        <button class="${d.greet === 0 ? "on" : ""}" data-act="greet" data-v="0">${esc(GREET[1])}</button></div></div>
      ${blocks}
      <div class="kl-block"><h2>Примітка (необов’язково)</h2></div>
      <textarea class="kl-note" data-act="note" maxlength="1000">${esc(d.note)}</textarea>
      <div class="kl-bar"><div class="sc" id="klScore">${scoreText(d, sc)}</div>
        <button class="kl-btn main${busy ? " is-busy" : ""}" data-act="save" ${busy ? "disabled" : ""}>${busy ? "Зберігаю…" : "Зберегти"}</button></div>`;
  }

  function renderDetail() {
    const s = findSession(view.op, view.day);
    const r = s.recs[view.client];
    if (!r) return `<div class="empty">Немає даних</div>`;
    let i = 0;
    const rows = BLOCKS.map(b => `<div class="kl-block"><h2>${esc(b[0])}</h2></div>` + b[1].map(q => {
      const y = r.answers[i++] === 1;
      return `<div class="kl-ro"><span>${esc(q)}</span><span class="${y ? "y" : "n"}">${y ? "так" : "ні"}</span></div>`;
    }).join("")).join("");
    return `<div class="kl-head"><button class="kl-btn" data-act="back">← Назад</button><h1 style="font-size:20px">${esc(r.client)}</h1></div>
      <p class="mute" style="margin-top:-4px">${esc(r.operator)} · ${esc(dayText(r.day))} · ${esc(r.time)}</p>
      <div class="card"><b style="font-size:20px">${r.score} / ${MAX} ${stars(r.stars)}</b>
      <div class="kl-block"><h2>Блок 1: ПРИВІТАННЯ</h2></div>
      <div class="kl-ro"><span>${esc(GREET[r.greet ? 0 : 1])}</span><span class="${r.greet ? "y" : "n"}">${r.greet ? "так" : "ні"}</span></div>
      ${rows}${r.note ? `<div class="kl-block"><h2>Примітка</h2></div><p>${esc(r.note)}</p>` : ""}</div>`;
  }

  function renderNew() {
    const today = data.today;
    return `<div class="kl-overlay"><div class="kl-dialog">
      <h2 style="margin:0">Нова перевірка</h2>
      <label>Оператор</label>
      <select class="kl-select" id="klOp">${(data.workers || []).map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join("")}</select>
      <label>Дата</label>
      <input class="kl-date" id="klDay" type="date" value="${esc(today)}" max="${esc(today)}">
      <div class="kl-ask" style="border-color:var(--line);margin-top:14px"><div class="row" style="margin:0">
        <button class="kl-btn" data-act="new-no">Скасувати</button>
        <button class="kl-btn main" data-act="new-go">Почати</button></div></div></div></div>`;
  }

  // ---------- Форма ----------

  function score(d) {
    return (d.greet === 1 ? 1 : 0) + d.answers.reduce((s, a) => s + (a === 1 ? 1 : 0), 0);
  }
  function scoreText(d, sc) {
    const answered = (d.greet == null ? 0 : 1) + d.answers.filter(a => a != null).length;
    return `Бал: ${sc} / ${MAX} ${stars(Math.round(sc / MAX * 5))}<small>Заповнено ${answered} з ${MAX}</small>`;
  }
  function updateScore() {
    const el = tabEl && tabEl.querySelector("#klScore");
    if (el) el.innerHTML = scoreText(draft, score(draft));
  }

  function openForm(op, day, client) {
    const rec = findSession(op, day).recs[client];
    draft = {
      operator: op, day, client,
      greet: rec ? rec.greet : null,
      answers: rec ? rec.answers.slice() : Array(TOTAL).fill(null),
      note: rec ? rec.note : "", showMiss: false
    };
    view = { name: "form", op, day, client };
    notice = "";
    render();
    window.scrollTo(0, 0);
  }

  async function save() {
    if (busy) return;
    const d = draft;
    const firstMiss = d.greet == null ? "greet" : d.answers.findIndex(a => a == null);
    if (firstMiss === "greet" || firstMiss >= 0) {
      d.showMiss = true;
      notice = "⚠ Відповіді заповнені не повністю. Червоні пункти — без відповіді.";
      render();
      const el = tabEl.querySelector(`[data-q="${firstMiss}"]`);
      if (el) el.scrollIntoView({ block: "center" });
      return;
    }
    busy = true; notice = ""; render();
    const my = version;
    try {
      const r = await call("save", {
        operator: d.operator, day: d.day, client: d.client, greet: d.greet,
        answers: d.answers, note: d.note, rid: d.rid || (d.rid = rid())
      });
      if (my !== version) return;
      if (r && r.error) throw new Error(r.error);
      const rec = r.record;
      data.records = data.records.filter(x => !(x.day === rec.day && key(x.operator) === key(rec.operator) && x.client === rec.client));
      data.records.push(rec);
      draft = null;
      view = { name: "session", op: rec.operator, day: rec.day };
      notice = `Збережено: ${rec.client} — ${rec.score} / ${MAX}`;
      fxEvent(rec.score >= 27 ? "good" : "ok");
    } catch (e) {
      if (my !== version) return;
      notice = "⚠ Не збережено: " + e.message;
    } finally { busy = false; }
    if (my === version) { render(); window.scrollTo(0, 0); }
  }

  // ---------- Відправка звіту ----------

  function fxEvent(type) { try { window.dispatchEvent(new CustomEvent("hub:event", { detail: { type } })); } catch (e) {} }

  async function send(force) {
    if (busy) return;
    const s = findSession(view.op, view.day);
    busy = true; confirmAsk = ""; notice = ""; render();
    const my = version;
    const closeWait = typeof HubFx !== "undefined" && HubFx.overlay ? HubFx.overlay("Надсилаю звіт…") : null;
    try {
      const r = await call("send", { operator: s.operator, day: s.day, force: !!force });
      if (my !== version) return;
      if (r && r.error) throw new Error(r.error);
      if (r.already) {
        confirmAsk = "Звіт уже надсилався. Надіслати ще раз?";
        view.again = true;
      } else {
        const st = r.status || {};
        const parts = [
          st.telegram ? "Telegram ✓" : "Telegram ✗",
          st.pdf ? "PDF ✓" : "PDF ✗",
          st.email === "надіслано" ? "Пошта ✓" : st.email === "помилка" ? "Пошта ✗" : "Пошта: не налаштована"
        ];
        notice = (r.sent ? "Звіт надіслано. " : "⚠ Звіт НЕ надіслано. ") + parts.join(" · ")
          + (r.errors && r.errors.length ? " — " + r.errors.join("; ") : "");
        fxEvent(r.sent ? "ok" : "error");
        await reloadQuiet();
      }
    } catch (e) {
      if (my !== version) return;
      notice = "⚠ Не надіслано: " + e.message;
    } finally { busy = false; if (closeWait) closeWait(); }
    if (my === version) render();
  }

  async function reloadQuiet() {
    try { const r = await call("load"); if (r && !r.error) data = r; } catch (e) {}
  }

  function onSendClick() {
    const s = findSession(view.op, view.day);
    const st = reportState(s);
    if (st === "sent" || st === "changed") { confirmAsk = st === "sent" ? "Звіт уже надсилався. Надіслати ще раз?" : "Надіслати звіт ще раз з оновленими даними?"; view.again = true; render(); return; }
    if (!isComplete(s)) { confirmAsk = `Оцінено лише ${recCount(s)} з 5 клієнтів. Надіслати неповний звіт?`; view.again = false; render(); return; }
    send(false);
  }

  // ---------- Події ----------

  function onClick(e) {
    const t = e.target.closest("[data-act]");
    if (!t || t.tagName === "SELECT" || t.tagName === "TEXTAREA") return;
    const act = t.dataset.act;
    if (act === "retry") { failed = ""; refresh(); render(); }
    else if (act === "new") { newDialog = true; render(); }
    else if (act === "new-no") { newDialog = false; render(); }
    else if (act === "new-go") {
      const op = tabEl.querySelector("#klOp").value;
      let day = tabEl.querySelector("#klDay").value;
      if (!day || day > data.today) day = data.today;
      newDialog = false; notice = ""; confirmAsk = "";
      view = { name: "session", op, day };
      render();
    }
    else if (act === "open") { view = { name: "session", op: t.dataset.op, day: t.dataset.day }; notice = ""; confirmAsk = ""; render(); window.scrollTo(0, 0); }
    else if (act === "back") {
      notice = ""; confirmAsk = "";
      if (view.name === "form" || view.name === "detail") view = { name: "session", op: view.op, day: view.day };
      else view = { name: "list" };
      draft = null; render(); window.scrollTo(0, 0);
    }
    else if (act === "client") openForm(view.op, view.day, t.dataset.client);
    else if (act === "detail") { view = { name: "detail", op: view.op, day: view.day, client: t.dataset.client }; render(); window.scrollTo(0, 0); }
    else if (act === "greet") { draft.greet = +t.dataset.v; const y = scrollY; render(); window.scrollTo(0, y); }
    else if (act === "ans") {
      const n = +t.dataset.n;
      draft.answers[n] = +t.dataset.v;
      const q = t.closest(".kl-q");
      q.classList.remove("miss");
      q.querySelector(".yes").classList.toggle("on", draft.answers[n] === 1);
      q.querySelector(".no").classList.toggle("on", draft.answers[n] === 0);
      q.querySelector(".yes").setAttribute("aria-pressed", draft.answers[n] === 1);
      q.querySelector(".no").setAttribute("aria-pressed", draft.answers[n] === 0);
      updateScore();
    }
    else if (act === "all") {
      for (let n = +t.dataset.from; n < +t.dataset.to; n++) draft.answers[n] = 1;
      const y = scrollY; render(); window.scrollTo(0, y);
    }
    else if (act === "save") save();
    else if (act === "send") onSendClick();
    else if (act === "send-no") { confirmAsk = ""; render(); }
    else if (act === "send-yes") send(!!view.again);
  }

  function bind(el) {
    el.onclick = onClick;
    el.onchange = e => {
      if (e.target.dataset.act === "filter") { filter = e.target.value; e.target.blur(); render(); }
    };
    el.oninput = e => { if (e.target.dataset.act === "note" && draft) draft.note = e.target.value; };
  }

  return {
    _blocks: BLOCKS,
    mount(el) {
      tabEl = el; bind(el);
      if (view.name === "list") notice = "";
      render(); refresh();
    },
    reset() {
      version++;
      data = null; failed = ""; loading = false; view = { name: "list" }; draft = null;
      filter = ""; notice = ""; confirmAsk = ""; busy = false; newDialog = false;
      if (tabEl) tabEl.innerHTML = "";
      tabEl = null;
    }
  };
})();
