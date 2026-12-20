/* remind.js — вкладка «Нагадування». Залежить від глобальних api(), esc(), openTab() з index.html */
const HubRemind = (function () {
  "use strict";

  let el = null, box = null, data = null;
  let homeEl = null, homeList = null, homeToday = "";
  let view = "list", form = null, msg = "", confirmDel = null, busy = false;

  const REPEAT = [["once", "Один раз"], ["daily", "Щодня"], ["weekdays", "По буднях (пн–пт)"], ["weekly", "Щотижня"], ["monthly", "Щомісяця"]];
  const REPEAT_LABEL = { once: "", daily: "Щодня", weekdays: "По буднях", weekly: "Щотижня", monthly: "Щомісяця" };

  // ---------- стилі ----------
  function ensureCss() {
    if (document.getElementById("rm-css")) return;
    const s = document.createElement("style");
    s.id = "rm-css";
    s.textContent = `
.rm-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.rm-top h1{margin:0}
.rm-add{flex:none;border:0;border-radius:14px;padding:12px 18px;font-size:16px;font-weight:800;background:var(--brand);color:var(--brand-ink)}
.rm-banner{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px 14px;margin-bottom:14px;border:1px solid var(--warn);border-radius:16px;color:var(--warn);background:var(--card)}
.rm-banner button{flex:none;border:1px solid var(--warn);background:transparent;color:var(--warn);border-radius:10px;padding:8px 12px;font-weight:700}
.rm-sec{font-size:13px;font-weight:700;color:var(--mute);text-transform:uppercase;letter-spacing:.04em;margin:20px 0 8px}
.rm-item{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:14px;margin-bottom:10px;border:1px solid var(--line);border-left:5px solid var(--brand);border-radius:16px;background:var(--card);box-shadow:var(--shadow)}
.rm-item.past{border-left-color:var(--line);opacity:.8}
.rm-item.miss{border-left-color:var(--warn)}
.rm-main{min-width:0;flex:1}
.rm-text{font-weight:600;overflow-wrap:anywhere}
.rm-when{font-weight:800;margin-bottom:2px}
.rm-res{margin-top:4px}
.rm-acts{display:flex;flex-direction:column;gap:6px;flex:none}
.rm-acts button{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:10px;padding:8px 12px;font-size:14px;font-weight:600}
.rm-acts button.danger{color:var(--bad);border-color:var(--bad)}
.rm-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.rm-form textarea{width:100%;padding:14px;font:inherit;font-size:17px;border:2px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);resize:vertical;min-height:84px}
.rm-form input,.rm-form select{font-size:17px;padding:14px}
.rm-form label{font-size:14px;margin:14px 0 6px}
.rm-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.rm-chips button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:9px 14px;font-weight:600;font-size:14px}
.rm-chips button:active{background:var(--tint)}
.rmt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-top:16px}
.rmt{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:16px;min-width:0;text-align:left;border:1px solid var(--line);border-radius:20px;background:var(--card);color:var(--ink);box-shadow:var(--shadow);-webkit-tap-highlight-color:transparent}
.rmt:active{background:var(--bg)}
.rmt-ic{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:var(--tint);color:var(--brand)}
.rmt-ic svg{display:block}
.rmt-when{font-size:18px;line-height:1.2}
.rmt.soon .rmt-when{color:var(--brand)}
.rmt-text{font-weight:600;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.rmt small{color:var(--mute);font-size:13px;line-height:1.35}
`;
    document.head.appendChild(s);
  }

  // ---------- дата й час ----------
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const hm = d => pad(d.getHours()) + ":" + pad(d.getMinutes());
  const dm = s => { const p = String(s).split("-"); return p.length === 3 ? p[2] + "." + p[1] : String(s); };
  function addDay(s, n) {
    const p = s.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
  }
  function whenLabel(r) {
    const t = data.today;
    const day = r.nextDate === t ? "Сьогодні" : r.nextDate === addDay(t, 1) ? "Завтра" : dm(r.nextDate);
    return day + " · " + r.time;
  }

  // Швидкі підстановки: +15 хв, +1 година, завтра 08:00
  function quick(kind) {
    const d = new Date();
    if (kind === "15") d.setMinutes(d.getMinutes() + 15);
    else if (kind === "60") d.setHours(d.getHours() + 1);
    else { d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); }
    return { date: ymd(d), time: hm(d) };
  }

  async function call(op, d) {
    const r = await api("remind", Object.assign({ op: op }, d || {}));
    if (r && r.error) throw new Error(r.error);
    return r;
  }


  // ---------- плитки на головній (менеджер): 1–2 найближчі нагадування ----------
  const BELL = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>';

  // «Через 25 хв» для близьких, інакше «Сьогодні · 15:00» / «Завтра · 08:00» / «23.12 · 09:00»
  function homeWhen(r) {
    const diff = r.nextMs - Date.now();
    if (diff <= 0) return { text: "Зараз", soon: true };
    if (diff < 3600000) return { text: "Через " + Math.max(1, Math.round(diff / 60000)) + " хв", soon: true };
    const day = r.nextDate === homeToday ? "Сьогодні" : r.nextDate === addDay(homeToday, 1) ? "Завтра" : dm(r.nextDate);
    return { text: day + " · " + r.time, soon: false };
  }

  function paintHome() {
    if (!homeEl || homeList === null) return;
    let h = '<div class="rmt-grid">';
    if (!homeList.length) {
      h += `<button type="button" class="rmt"><span class="rmt-ic">${BELL}</span><b class="rmt-when">Нагадування</b>
        <small>Немає запланованих. Торкніться, щоб створити.</small></button>`;
    } else {
      homeList.forEach(r => {
        const w = homeWhen(r);
        const sub = [REPEAT_LABEL[r.repeat], r.label !== "Мені" ? "Кому: " + r.label : ""].filter(Boolean).join(" · ");
        h += `<button type="button" class="rmt ${w.soon ? "soon" : ""}"><span class="rmt-ic">${BELL}</span>
          <b class="rmt-when">${esc(w.text)}</b><span class="rmt-text">${esc(r.text)}</span>${sub ? `<small>${esc(sub)}</small>` : ""}</button>`;
      });
    }
    homeEl.innerHTML = h + "</div>";
  }

  async function home(root) {
    homeEl = root;
    if (!root) return;
    ensureCss();
    root.onclick = () => openTab("remind");
    paintHome(); // одразу з попередніх даних, щоб не мигало
    try {
      const d = await call("list");
      if (homeEl !== root) return;
      homeToday = d.today;
      homeList = d.reminders.filter(r => r.status === "active").slice(0, 2);
      paintHome();
    } catch (e) { /* лишаємо попередній стан */ }
  }

  // ---------- життєвий цикл ----------
  function mount(root) {
    el = root;
    if (!el) return;
    ensureCss();
    el.innerHTML = '<div class="rm"></div>';
    box = el.firstChild;
    box.addEventListener("click", onClick);
    box.addEventListener("input", onInput);
    box.addEventListener("change", onInput);
    view = "list"; form = null; msg = ""; confirmDel = null; busy = false;
    box.innerHTML = '<div class="empty">Завантаження…</div>';
    load();
  }

  function reset() { homeEl = null; homeList = null; el = null; box = null; data = null; form = null; view = "list"; msg = ""; confirmDel = null; busy = false; }

  async function load() {
    try { data = await call("list"); if (box) render(); }
    catch (e) {
      if (box) box.innerHTML = `<div class="empty">${esc(e.message)}<br><br><button class="btn sm alt" data-a="retry">Спробувати ще</button></div>`;
    }
  }

  function render() {
    if (!box || !data) return;
    if (view === "form") renderForm(); else renderList();
  }

  // ---------- список ----------
  const pushOn = () => "Notification" in window && Notification.permission === "granted";

  function itemHtml(r, past) {
    const missed = r.status === "missed";
    const rep = REPEAT_LABEL[r.repeat];
    const who = [];
    if (r.label !== "Мені") who.push("Кому: " + esc(r.label));
    if (!r.mine) who.push("від " + esc(String(r.by).split(" ")[0]));
    const sub = [rep, who.join(" · ")].filter(Boolean).join(" · ");
    const status = past ? (missed ? "Пропущено" : "Виконано") : "";
    const acts = r.canEdit
      ? `<div class="rm-acts"><button data-a="edit" data-id="${esc(r.id)}">Змінити</button>
         <button class="danger" data-a="del" data-id="${esc(r.id)}">${confirmDel === r.id ? "Точно?" : "Видалити"}</button></div>` : "";
    return `<div class="rm-item ${past ? "past" : ""} ${missed ? "miss" : ""}">
      <div class="rm-main">
        <div class="rm-when">${esc(whenLabel(r))}${status ? ` <span class="mute">· ${status}</span>` : ""}</div>
        <div class="rm-text">${esc(r.text)}</div>
        ${sub ? `<div class="mute">${sub}</div>` : ""}
        ${r.result && (past || r.mine) ? `<div class="mute rm-res">${esc(r.result)}</div>` : ""}
      </div>${acts}</div>`;
  }

  function renderList() {
    const act = data.reminders.filter(r => r.status === "active");
    const past = data.reminders.filter(r => r.status !== "active");
    let h = `<div class="rm-top"><h1>Нагадування</h1><button class="rm-add" data-a="new">＋ Нове</button></div>`;
    if (!pushOn()) {
      h += `<div class="rm-banner"><span>Щоб отримувати нагадування на цьому пристрої, увімкніть сповіщення.</span>
        <button data-a="settings">Налаштування</button></div>`;
    }
    if (msg) h += `<div class="mute" style="margin-bottom:10px" role="status">${esc(msg)}</div>`;
    if (!act.length && !past.length) {
      h += `<div class="empty">Нагадувань поки немає.<br>Натисніть «＋ Нове», вкажіть текст, дату й час.</div>`;
    }
    if (act.length) h += `<div class="rm-sec">Заплановані</div>` + act.map(r => itemHtml(r, false)).join("");
    if (past.length) h += `<div class="rm-sec">Минулі</div>` + past.map(r => itemHtml(r, true)).join("");
    box.innerHTML = h;
  }

  // ---------- форма ----------
  function newForm(r) {
    if (r) {
      const t = r.target || {};
      const type = r.label === "Мені" ? "self" : t.type === "role" ? "role:" + t.value : t.type === "all" ? "all" : "name";
      return { id: r.id, text: r.text, date: r.nextDate, time: r.time, repeat: r.repeat, target: type, person: t.type === "name" ? t.value : "" };
    }
    const q = quick("15");
    return { id: "", text: "", date: q.date, time: q.time, repeat: "once", target: "self", person: "" };
  }

  function renderForm() {
    const f = form;
    const opts = (list, cur) => list.map(([v, n]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(n)}</option>`).join("");
    let who = "";
    if (data.manager) {
      const targets = [["self", "Мені"], ["all", "Усім"], ["role:оператор", "Операторам"], ["name", "Конкретній людині"]];
      who = `<label for="rm-target">Кому</label><select id="rm-target" data-f="target">${opts(targets, f.target)}</select>
        <div id="rm-person-wrap" class="${f.target === "name" ? "" : "hidden"}">
          <label for="rm-person">Людина</label>
          <select id="rm-person" data-f="person"><option value="">Оберіть…</option>${opts(data.people.map(p => [p.name, p.name]), f.person)}</select>
        </div>`;
    }
    box.innerHTML = `<div class="rm-form">
      <div class="rm-top"><h1>${f.id ? "Змінити" : "Нове нагадування"}</h1></div>
      <div class="card">
        <label for="rm-text" style="margin-top:0">Що нагадати</label>
        <textarea id="rm-text" data-f="text" maxlength="300" placeholder="Наприклад: перевірити терміни на кавовій станції">${esc(f.text)}</textarea>
        <div class="rm-chips" aria-label="Швидкий вибір часу">
          <button type="button" data-a="q" data-k="15">Через 15 хв</button>
          <button type="button" data-a="q" data-k="60">Через годину</button>
          <button type="button" data-a="q" data-k="tm">Завтра 08:00</button>
        </div>
        <div class="rm-row">
          <div><label for="rm-date">Дата</label><input id="rm-date" type="date" data-f="date" value="${esc(f.date)}" min="${esc(data.today)}"></div>
          <div><label for="rm-time">Час</label><input id="rm-time" type="time" data-f="time" value="${esc(f.time)}"></div>
        </div>
        <label for="rm-repeat">Повторювати</label>
        <select id="rm-repeat" data-f="repeat">${opts(REPEAT, f.repeat)}</select>
        ${who}
        <div class="err" id="rm-err" role="alert"></div>
        <button class="btn" data-a="save">${busy ? "Зберігаю…" : "Зберегти"}</button>
        <button class="btn alt" data-a="cancel" style="margin-top:10px">Скасувати</button>
      </div></div>`;
  }

  // ---------- події ----------
  function onInput(e) {
    const t = e.target;
    if (view !== "form" || !form || !t.dataset || !t.dataset.f) return;
    form[t.dataset.f] = t.value;
    if (t.dataset.f === "target") {
      const w = box.querySelector("#rm-person-wrap");
      if (w) w.classList.toggle("hidden", t.value !== "name");
    }
  }

  async function onClick(e) {
    const b = e.target.closest("[data-a]");
    if (!b || !box.contains(b) || busy) return;
    const a = b.dataset.a, id = b.dataset.id;

    if (a === "retry") { box.innerHTML = '<div class="empty">Завантаження…</div>'; load(); }
    else if (a === "settings") { openTab("settings"); }
    else if (a === "new") { form = newForm(null); view = "form"; msg = ""; render(); window.scrollTo(0, 0); }
    else if (a === "edit") {
      const r = data.reminders.find(x => x.id === id);
      if (r) { form = newForm(r); if (r.status !== "active" || r.nextMs < Date.now()) { const q = quick("15"); form.date = q.date; form.time = q.time; } view = "form"; msg = ""; render(); window.scrollTo(0, 0); }
    }
    else if (a === "cancel") { view = "list"; form = null; render(); }
    else if (a === "q") {
      const q = quick(b.dataset.k);
      form.date = q.date; form.time = q.time;
      const d = box.querySelector("#rm-date"), t = box.querySelector("#rm-time");
      if (d) d.value = q.date; if (t) t.value = q.time;
    }
    else if (a === "del") {
      if (confirmDel !== id) { confirmDel = id; render(); return; }
      busy = true;
      try { await call("delete", { id: id }); msg = "Видалено."; data = await call("list"); }
      catch (err) { msg = err.message; }
      busy = false; confirmDel = null; if (box) render();
    }
    else if (a === "save") await save(b);
  }

  async function save(btn) {
    const f = form, err = box.querySelector("#rm-err");
    err.textContent = "";
    if (!f.text.trim()) { err.textContent = "Введіть, що нагадати."; return; }
    if (!f.date || !f.time) { err.textContent = "Вкажіть дату й час."; return; }
    let target = { type: "self" };
    if (f.target === "all") target = { type: "all" };
    else if (f.target.indexOf("role:") === 0) target = { type: "role", value: f.target.slice(5) };
    else if (f.target === "name") {
      if (!f.person) { err.textContent = "Оберіть людину."; return; }
      target = { type: "name", value: f.person };
    }
    busy = true; btn.disabled = true; btn.textContent = "Зберігаю…";
    try {
      await call("save", { id: f.id || undefined, text: f.text.trim(), date: f.date, time: f.time, repeat: f.repeat, target: target });
      data = await call("list");
      view = "list"; form = null; msg = "Збережено ✓";
      busy = false; render();
    } catch (e) {
      busy = false; btn.disabled = false; btn.textContent = "Зберегти";
      err.textContent = e.message;
    }
  }

  return { mount: mount, home: home, reset: reset };
})();
