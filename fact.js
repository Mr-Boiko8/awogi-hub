// fact.js — план і факт зміни на головній
const HubFact = (() => {
  const REFRESH_MS = 20000; // як часто підтягувати зміни з інших пристроїв
  const SEND_MS = 600;      // кілька швидких натискань надсилаються разом

  let el = null;
  let data = null;
  let items = {};      // стан кожного показника
  let built = "";      // для якого плану намальована таблиця
  let failed = "";
  let saveError = "";
  let updated = "";
  let version = 0;     // змінюється після виходу
  let saves = 0;       // лічильник успішних збережень

  const style = document.createElement("style");
  style.textContent = `
    #home-fact{margin-bottom:14px}
    .fc-row{display:grid;grid-template-columns:minmax(0,1fr) 54px 62px 62px 196px 96px;gap:8px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}
    .fc-head{border-top:0;padding:4px 0;font-size:12px;font-weight:700;color:var(--mute)}
    .fc-row>span,.fc-row>b{text-align:center}
    .fc-row .fc-name{text-align:left;overflow-wrap:anywhere}
    .fc-name{font-weight:600}
    .fc-bar{display:block;height:7px;margin-top:6px;border-radius:6px;background:var(--line);overflow:hidden}
    .fc-bar i{display:block;height:100%;width:0;background:var(--brand);transition:width .2s}
    .fc-error:empty{display:none}
    .fc-pct{font-weight:800;color:var(--warn)}
    .fc-num{font-size:20px}
    .fc-ctl{display:flex;gap:6px}
    .fc-ctl button{position:relative;flex:none;width:52px;height:52px;padding:0;border:0;border-radius:12px;font-size:0;-webkit-appearance:none;appearance:none;background:var(--brand);color:var(--brand-ink);touch-action:manipulation}
    .fc-ctl button::before,.fc-ctl button[data-sign="1"]::after{content:"";position:absolute;left:50%;top:50%;width:22px;height:4px;margin:-2px 0 0 -11px;border-radius:2px;background:currentColor}
    .fc-ctl button[data-sign="1"]::after{transform:rotate(90deg)}
    .fc-ctl button.minus{background:var(--line);color:var(--ink)}
    .fc-ctl input{flex:1;width:0;min-width:0;height:52px;padding:4px;text-align:center;font-size:20px}
    .fc-left{font-size:22px;font-weight:800}
    .fc-left small{display:block;font-size:11px;font-weight:600;color:var(--mute)}
    .fc-done .fc-pct,.fc-done .fc-left{color:var(--ok)}
    .fc-done .fc-bar i{background:var(--ok)}
    @media (max-width:640px){
      .fc-head{display:none}
      .fc-row{grid-template-columns:repeat(3,minmax(0,1fr));row-gap:8px}
      .fc-row .fc-name{grid-column:1/-1}
      .fc-ctl{grid-column:1/3;grid-row:3}
      .fc-left{grid-column:3;grid-row:3}
      .fc-row>.fc-plan::before{content:"План ";font-size:12px;color:var(--mute)}
      .fc-row>.fc-fact::before{content:"Факт ";font-size:12px;color:var(--mute)}
    }
  `;
  document.head.appendChild(style);

  const num = value => {
    const match = String(value == null ? "" : value).replace(/\s/g, "").replace(",", ".").match(/^\d+(\.\d+)?/);
    return match ? Number(match[0]) : NaN;
  };
  const round = n => Math.round(n * 100) / 100;
  const show = n => round(n).toLocaleString("uk-UA", { maximumFractionDigits: 2 });
  const total = it => Math.max(0, round(it.fact + it.sending + it.pending));

  function signature() {
    return JSON.stringify([data.date, data.shift, data.error, data.items.map(i => [i.key, i.label, i.plan])]);
  }

  function build() {
    if (!data) {
      el.innerHTML = `<div class="card"><h2>План на зміну</h2><div class="mute">${esc(failed || "Завантаження…")}</div></div>`;
      built = "";
      return;
    }
    const rows = data.items.map(i => `<div class="fc-row" data-key="${esc(i.key)}">
        <div class="fc-name">${esc(i.label)}<span class="fc-bar"><i></i></span></div>
        <span class="fc-pct"></span>
        <span class="fc-num fc-plan">${esc(i.plan === "" || i.plan == null ? "—" : i.plan)}</span>
        <b class="fc-num fc-fact"></b>
        <div class="fc-ctl">
          <button type="button" class="minus" data-sign="-1" aria-label="Відняти">−</button>
          <input inputmode="decimal" placeholder="1" aria-label="Скільки: ${esc(i.label)}" autocomplete="off">
          <button type="button" data-sign="1" aria-label="Додати">+</button>
        </div>
        <span class="fc-left"></span>
      </div>`).join("");

    el.innerHTML = `<div class="card">
      <h2>План на зміну ${esc(data.shift)}</h2>
      <div class="mute">${esc(data.date)} <span class="fc-state"></span></div>
      <div class="err fc-error" role="alert"></div>
      ${data.error ? `<div class="mute">${esc(data.error)}</div>` : `
        <div class="fc-row fc-head"><span class="fc-name">Показник</span><span>%</span><span>План</span><span>Факт</span><span>Додати / відняти</span><span>Залишилось</span></div>
        ${rows}`}
    </div>`;
    built = signature();
  }

  // Оновлюємо тільки числа, щоб не стерти те, що зараз вводять
  function update() {
    if (!el || !data) return;
    let saving = false;
    el.querySelectorAll(".fc-row[data-key]").forEach(row => {
      const it = items[row.dataset.key];
      const plan = num(it.plan);
      const fact = total(it);
      const percent = plan > 0 ? Math.floor(fact * 100 / plan + 1e-9) : null;
      const left = plan > 0 ? round(plan - fact) : null;
      if (it.sending || it.pending) saving = true;

      row.classList.toggle("fc-done", left !== null && left <= 0);
      row.querySelector(".fc-pct").textContent = percent === null ? "—" : percent + "%";
      row.querySelector(".fc-bar i").style.width = Math.min(100, percent || 0) + "%";
      row.querySelector(".fc-fact").textContent = show(fact);
      row.querySelector(".fc-left").innerHTML = left === null ? "—"
        : left > 0 ? `${show(left)}<small>залишилось</small>`
        : `✓<small>${left < 0 ? "понад план " + show(-left) : "виконано"}</small>`;
    });
    el.querySelector(".fc-state") && (el.querySelector(".fc-state").textContent =
      saving ? "· зберігаю…" : updated ? "· оновлено " + updated : "");
    el.querySelector(".fc-error") && (el.querySelector(".fc-error").textContent =
      saveError || (failed ? "Не вдалося оновити: " + failed : ""));
  }

  function render() {
    if (!el) return;
    if (!data || built !== signature() || !el.firstElementChild) build();
    update();
  }

  async function refresh() {
    const started = version;
    const savesBefore = saves;
    try {
      const result = await api("factGet");
      if (started !== version) return;

      const sameShift = data && data.date === result.date && data.shift === result.shift;
      const next = {};
      result.items.forEach(i => {
        const old = sameShift ? items[i.key] : null;
        if (!old) { next[i.key] = { fact: i.fact, plan: i.plan, label: i.label, pending: 0, sending: 0, timer: null, saved: 0 }; return; }
        old.plan = i.plan;
        // відповідь могла застаріти, поки ми зберігали
        if (!old.sending && old.saved <= savesBefore) old.fact = i.fact;
        next[i.key] = old;
      });
      if (!sameShift) saveError = "";
      items = next;
      data = result;
      failed = "";
      updated = new Date().toLocaleTimeString("uk-UA");
    } catch (e) {
      if (started !== version) return;
      failed = e.name === "TypeError" ? "немає зв’язку із сервером" : e.message;
    }
    render();
  }

  async function send(key) {
    const it = items[key];
    if (!it || it.sending || !it.pending) return;
    const started = version;
    const shift = { date: data.date, shift: data.shift };
    it.sending = it.pending;
    it.pending = 0;
    update();

    try {
      const result = await api("factAdd", { date: shift.date, shift: shift.shift, key: key, delta: it.sending });
      if (started !== version) return;
      if (result.stale) {
        it.sending = 0; it.pending = 0;
        await refresh();
        if (started !== version) return;
        saveError = "Почалася нова зміна: останнє число не записано.";
        return update();
      }
      it.fact = result.fact;
      it.saved = ++saves;
      it.sending = 0;
      update();
      send(key);
    } catch (e) {
      if (started !== version) return;
      // Не повторюємо самі, щоб не порахувати двічі
      const lost = round(it.sending + it.pending);
      saveError = `«${it.label}»: ${lost > 0 ? "+" : ""}${show(lost)} могло не зберегтися. Перевірте факт і за потреби додайте ще раз.`;
      it.sending = 0; it.pending = 0;
      update();
      refresh();
    }
  }

  function change(row, sign) {
    const key = row.dataset.key;
    const it = items[key];
    const input = row.querySelector("input");
    const text = input.value.replace(/\s/g, "").replace(",", ".");
    const amount = text === "" ? 1 : Number(text);

    if (!(amount > 0 && amount <= 10000000)) {
      saveError = "Введіть число більше нуля.";
      return update();
    }
    const delta = sign > 0 ? amount : -Math.min(amount, total(it)); // факт не буває меншим за нуль
    input.value = "";
    saveError = "";
    if (delta) {
      it.pending = round(it.pending + delta);
      clearTimeout(it.timer);
      it.timer = setTimeout(() => send(key), SEND_MS);
    }
    update();
  }

  function onClick(event) {
    const button = event.target.closest("button[data-sign]");
    if (button) change(button.closest(".fc-row"), Number(button.dataset.sign));
  }

  function onKey(event) {
    if (event.key === "Enter" && event.target.tagName === "INPUT") {
      change(event.target.closest(".fc-row"), 1);
      event.target.blur();
    }
  }

  function auto() {
    if (!document.hidden && el && el.offsetParent !== null) refresh();
  }
  setInterval(auto, REFRESH_MS);
  document.addEventListener("visibilitychange", auto);

  return {
    home(target) {
      el = target;
      el.onclick = onClick;
      el.onkeydown = onKey;
      render();
      refresh();
    },
    reset() {
      version++;
      Object.values(items).forEach(it => clearTimeout(it.timer));
      data = null; items = {}; built = ""; failed = ""; saveError = ""; updated = "";
      if (el) el.innerHTML = "";
      el = null;
    }
  };
})();
