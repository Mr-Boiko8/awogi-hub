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
  let sel = null;      // вибрана зміна { date, shift }; null — поточна
  let subState = null; // стан кнопки звіту: { kind: "ask"|"ok"|"warn", text }
  let submitting = false;

  const style = document.createElement("style");
  style.textContent = `
    #home-fact{margin-bottom:14px}
    .fc-row{padding:9px 0 10px;border-top:1px solid var(--line)}
    .fc-top{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
    .fc-name{font-weight:700;min-width:0;white-space:nowrap}
    .fc-pct{font-weight:800;font-size:13px;color:var(--warn);margin-left:4px}
    .fc-nums{display:flex;align-items:baseline;gap:8px;flex:none;font-size:14px;color:var(--mute)}
    .fc-plan::before{content:"план ";font-size:12px}
    .fc-fact{font-size:20px;color:var(--ink)}
    .fc-fact::before{content:"факт ";font-size:12px;font-weight:500;color:var(--mute)}
    .fc-fact.fc-saving::after{content:"";display:inline-block;width:7px;height:7px;margin-left:5px;border-radius:50%;background:var(--brand);vertical-align:middle;animation:fc-pulse .8s ease-in-out infinite alternate}
    @keyframes fc-pulse{from{opacity:.25;transform:scale(.7)}to{opacity:1;transform:scale(1)}}
    .fc-left{font-weight:700;color:var(--ink)}
    .fc-left small{display:none}
    .fc-left:not(.fc-ok)::before{content:"ще ";font-size:12px;font-weight:500;color:var(--mute)}
    .fc-bar{display:block;height:6px;margin:6px 0 8px;border-radius:6px;background:var(--line);overflow:hidden}
    .fc-bar i{display:block;height:100%;width:0;background:var(--brand);transition:width .2s}
    .fc-error:empty{display:none}
    .fc-ctl{display:flex;gap:6px}
    .fc-ctl button{position:relative;flex:none;width:44px;height:44px;padding:0;border:0;border-radius:11px;font-size:0;-webkit-appearance:none;appearance:none;background:var(--brand);color:var(--brand-ink);touch-action:manipulation}
    .fc-ctl button::before,.fc-ctl button[data-sign="1"]::after{content:"";position:absolute;left:50%;top:50%;width:18px;height:3px;margin:-1.5px 0 0 -9px;border-radius:2px;background:currentColor}
    .fc-ctl button[data-sign="1"]::after{transform:rotate(90deg)}
    .fc-ctl button.minus{background:var(--line);color:var(--ink)}
    .fc-ctl button.rec{width:auto;padding:0 12px;font-size:14px;font-weight:700;background:var(--tint);color:var(--brand)}
    .fc-ctl button.rec::before{display:none}
    .fc-ctl input{flex:1;width:0;min-width:0;height:44px;padding:4px 8px;text-align:center;font-size:17px;border-radius:11px}
    .fc-cashnote,.fc-tob{margin-top:4px;font-size:12px;color:var(--mute)}
    .fc-done .fc-pct,.fc-done .fc-left{color:var(--ok)}
    .fc-done .fc-bar i{background:var(--ok)}
    .fc-pick{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0 4px}
    .fc-pick button{padding:9px 4px;border:2px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);font-weight:700;font-size:14px;line-height:1.2}
    .fc-pick button small{display:block;font-weight:500;font-size:12px;color:var(--mute)}
    .fc-pick button.on{background:var(--brand);border-color:var(--brand);color:var(--brand-ink)}
    .fc-pick button.on small{color:inherit;opacity:.85}
    .fc-send{margin-top:16px}
    .fc-send .btn{font-size:17px;padding:16px}
    .fc-sub-msg{margin-top:12px;padding:10px 12px;border-radius:12px;background:var(--tint);border:1px solid var(--line);font-size:14px}
    .fc-sub-msg.warn{border-color:var(--warn);color:var(--warn)}
    .fc-sub-msg .row{display:flex;gap:8px;margin-top:10px}
    .fc-sub-msg .row .btn{flex:1}
    .fc-rem{position:fixed;inset:0;z-index:55;background:rgba(0,0,0,.55);display:grid;place-items:center;padding:20px}
    .fc-rem>div{max-width:380px;width:100%;background:var(--card);border-radius:20px;padding:20px;box-shadow:var(--shadow)}
    .fc-rem h3{margin:0 0 8px}
    .fc-rem .row{display:flex;gap:8px;margin-top:16px}
    .fc-rem .row .btn{flex:1}
  `;
  document.head.appendChild(style);

  const num = value => {
    const match = String(value == null ? "" : value).replace(/\s/g, "").replace(",", ".").match(/^\d+(\.\d+)?/);
    return match ? Number(match[0]) : NaN;
  };
  const round = n => Math.round(n * 100) / 100;
  const show = n => round(n).toLocaleString("uk-UA", { maximumFractionDigits: 2 });
  // СТбезТТ = СТ − тютюн: оператор вносить тютюн, тому для цього показника «сума» — це тютюн
  const isTob = it => it.key === "ctnott";
  const total = it => Math.max(0, round((isTob(it) ? it.tob : it.fact) + it.sending + it.pending));
  // Факт, який показуємо й рахуємо у відсотках
  const shown = it => isTob(it) && items.ct ? Math.max(0, round(total(items.ct) - total(it))) : total(it);
  // купони й 3+1 вносяться як є (те, що особисто продали), без суми з початку доби
  const NO_CASH = ["coupons", "promo31"];
  const apiKey = key => key === "ctnott" ? "tobacco" : key;

  function signature() {
    return JSON.stringify([data.date, data.shift, data.error, data.items.map(i => [i.key, i.label, i.plan]), (data.shifts || []).map(x => x.date + x.shift)]);
  }

  function build() {
    if (!data) {
      el.innerHTML = `<div class="card"><h2>План на зміну</h2><div class="mute">${esc(failed || "Завантаження…")}</div></div>`;
      built = "";
      return;
    }
    const rows = data.items.map(i => {
      const cashRow = !NO_CASH.includes(i.key); // поле «каса» для всіх змін: перезаписує факт (для 08-00 віднімає нічну частину)
      const tob = i.key === "ctnott";
      const label = cashRow ? (tob ? "тютюн: каса" : "каса") : (tob ? "тютюн" : "1");
      return `<div class="fc-row${cashRow ? " fc-cashrow" : ""}" data-key="${esc(i.key)}">
        <div class="fc-top">
          <div class="fc-name">${esc(i.label)} <span class="fc-pct"></span></div>
          <div class="fc-nums"><span class="fc-plan">${esc(i.plan === "" || i.plan == null ? "—" : i.plan)}</span><b class="fc-fact"></b><span class="fc-left"></span></div>
        </div>
        <span class="fc-bar"><i></i></span>
        ${tob ? `<div class="fc-tob mute"></div>` : ""}
        <div class="fc-ctl">
          <button type="button" class="minus" data-sign="-1" aria-label="Відняти">−</button>
          <input inputmode="decimal" ${cashRow ? "data-cash" : ""} placeholder="${label}" aria-label="${cashRow ? (tob ? "Тютюн з початку доби" : "З каси з початку доби") : (tob ? "Скільки тютюну" : "Скільки")}: ${esc(i.label)}" autocomplete="off">
          ${cashRow ? `<button type="button" class="rec" data-cashgo>Записати</button>` : ""}
          <button type="button" data-sign="1" aria-label="Додати">+</button>
        </div>
        ${cashRow ? `<div class="fc-cashnote"></div>` : ""}
      </div>`;
    }).join("");

    el.innerHTML = `<div class="card">
      <h2>План на зміну ${esc(data.shift)}</h2>
      <div class="fc-pick">${(data.shifts || []).map(x => `<button type="button" data-pick="${x.role}" data-date="${esc(x.date)}" data-shift="${esc(x.shift)}">${({ prev: "Попередня", cur: "Поточна", next: "Наступна" })[x.role]}<small>${esc(x.shift)} · ${esc(x.date.slice(0, 5))}</small></button>`).join("")}</div>
      <div class="mute">${esc(data.date)} <span class="fc-state"></span></div>
      <div class="err fc-error" role="alert"></div>
      ${data.error ? `<div class="mute">${esc(data.error)}</div>` : `
        ${rows}
        <div class="fc-send"><div class="mute fc-sentinfo" style="margin-bottom:8px"></div>
          <button type="button" class="btn" data-submit>Надіслати звіт у групу й записати в базу</button>
          <div class="fc-subbox"></div></div>`}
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
      const fact = shown(it);
      const percent = plan > 0 ? Math.floor(fact * 100 / plan + 1e-9) : null;
      const left = plan > 0 ? round(plan - fact) : null;
      if (it.sending || it.pending) saving = true;

      const tobEl = row.querySelector(".fc-tob");
      if (tobEl) {
        const tob = total(it), ct = items.ct ? total(items.ct) : 0;
        tobEl.textContent = "Тютюн: " + show(tob) + " · СТбезТТ = СТ − тютюн" + (tob > ct ? " · тютюн більший за СТ" : "");
        tobEl.style.color = tob > ct ? "var(--warn)" : "";
      }
      row.classList.toggle("fc-done", left !== null && left <= 0);
      row.querySelector(".fc-pct").textContent = percent === null ? "—" : percent + "%";
      row.querySelector(".fc-bar i").style.width = Math.min(100, percent || 0) + "%";
      row.querySelector(".fc-fact").textContent = show(fact);
      row.querySelector(".fc-fact").classList.toggle("fc-saving", !!(it.sending || it.pending));
      row.querySelector(".fc-left").innerHTML = left === null ? "—"
        : left > 0 ? `${show(left)}<small>залишилось</small>`
        : `✓<small>${left < 0 ? "понад план " + show(-left) : "виконано"}</small>`;
      row.querySelector(".fc-left").classList.toggle("fc-ok", left === null || left <= 0);
    });
    el.querySelectorAll(".fc-pick button").forEach(b => b.classList.toggle("on", b.dataset.date === data.date && b.dataset.shift === data.shift));
    {
      el.querySelectorAll(".fc-row[data-key]").forEach(row => {
        const note = row.querySelector(".fc-cashnote");
        const baseVal = data.base ? (row.dataset.key === "ctnott" ? data.base.tobacco : data.base[row.dataset.key]) : 0;
        const itx = items[row.dataset.key];
        if (note && itx) note.textContent = data.base
          ? "каса зараз: " + show(round(total(itx) + (baseVal || 0))) + " · ніч: " + show(baseVal || 0)
          : "записано: " + show(total(itx));
      });
    }
    const info = el.querySelector(".fc-sentinfo");
    if (info) info.textContent = data.sent ? `Записано в базу ${data.sent.at} · ${data.sent.by} (за зміну ${data.shift})` : "Звіт за цю зміну ще не надсилався.";
    const btn = el.querySelector("[data-submit]");
    if (btn) { btn.disabled = submitting; btn.classList.toggle("is-busy", submitting); btn.textContent = submitting ? "Надсилаю…" : data.sent ? "Надіслати звіт ще раз" : "Надіслати звіт у групу й записати в базу"; }
    const box = el.querySelector(".fc-subbox");
    if (box) {
      box.innerHTML = !subState ? "" : subState.kind === "ask"
        ? `<div class="fc-sub-msg warn">${esc(subState.text)}<div class="row"><button type="button" class="btn alt sm" data-no>Скасувати</button><button type="button" class="btn sm" data-yes>Так, перезаписати</button></div></div>`
        : `<div class="fc-sub-msg ${subState.kind === "warn" ? "warn" : ""}">${esc(subState.text)}</div>`;
    }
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
      const result = await api("factGet", sel ? { date: sel.date, shift: sel.shift } : {});
      if (started !== version) return;

      const sameShift = data && data.date === result.date && data.shift === result.shift;
      const next = {};
      result.items.forEach(i => {
        const old = sameShift ? items[i.key] : null;
        if (!old) { next[i.key] = { key: i.key, fact: i.fact, tob: i.tobacco || 0, plan: i.plan, label: i.label, pending: 0, sending: 0, timer: null, saved: 0 }; return; }
        old.plan = i.plan;
        // відповідь могла застаріти, поки ми зберігали
        if (!old.sending && old.saved <= savesBefore) { old.fact = i.fact; if (i.tobacco !== undefined) old.tob = i.tobacco; }
        next[i.key] = old;
      });
      if (!sameShift) saveError = "";
      items = next;
      data = result;
      failed = "";
      updated = new Date().toLocaleTimeString("uk-UA");
      if (sel && result.isCurrent) sel = null;
    } catch (e) {
      if (started !== version) return;
      failed = e.name === "TypeError" ? "немає зв’язку із сервером" : e.message;
    }
    render();
    remind();
  }

  // ---------- нагадування: внести й надіслати факт за зміну, що закінчилась ----------
  const SNOOZE_KEY = "awogi_fact_snooze";
  function remind() {
    if (!data || !data.prev || !el || el.offsetParent === null || document.querySelector(".fc-rem")) return;
    if (!data.prev.hasPlan || data.prev.sent || data.sinceStart < 10) return;
    try { if (Number(localStorage.getItem(SNOOZE_KEY)) > Date.now()) return; } catch (e) {}
    const box = document.createElement("div");
    box.className = "fc-rem"; box.setAttribute("role", "dialog");
    box.innerHTML = `<div><h3>Факт за зміну ${esc(data.prev.shift)}</h3>
      <div>Зміна ${esc(data.prev.shift)} (${esc(data.prev.date)}) закінчилась. Внесіть факт і надішліть звіт у групу.</div>
      <div class="row"><button type="button" class="btn alt sm" data-later>Пізніше</button><button type="button" class="btn sm" data-open>Внести</button></div></div>`;
    document.body.appendChild(box);
    box.onclick = ev => {
      const t = ev.target.closest("button"); if (!t) return;
      if (t.dataset.later !== undefined) { try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + 30 * 60000)); } catch (e) {} }
      else if (t.dataset.open !== undefined) { try { localStorage.setItem(SNOOZE_KEY, String(Date.now() + 30 * 60000)); } catch (e) {} pick(data.prev.date, data.prev.shift); }
      box.remove();
    };
  }

  // ---------- вибір зміни ----------
  async function pick(date, shift) {
    await flush();
    sel = (data && data.shifts && data.shifts.some(x => x.role === "cur" && x.date === date && x.shift === shift)) ? null : { date, shift };
    Object.values(items).forEach(it => clearTimeout(it.timer));
    data = null; items = {}; built = ""; subState = null; saveError = "";
    render();
    refresh();
  }

  // Дочекатися, поки всі зміни підуть на сервер
  async function flush() {
    Object.keys(items).forEach(k => { clearTimeout(items[k].timer); send(k); });
    for (let i = 0; i < 50; i++) {
      if (!Object.values(items).some(it => it.pending || it.sending)) return;
      await new Promise(r => setTimeout(r, 100));
    }
  }

  const FX = () => (typeof HubFx !== "undefined" && HubFx.busy ? HubFx : null);

  // ---------- «З каси» (08-00): факт зміни = сума з початку доби − факт 00-08 ----------
  async function cash(row) {
    const key = row.dataset.key, it = items[key], input = row.querySelector("[data-cash]");
    const typed = num(input.value);
    if (!(typed >= 0)) { saveError = "Введіть число з каси."; return update(); }
    const base = (data.base && data.base[isTob(it) ? "tobacco" : key]) || 0;
    const target = round(typed - base);
    if (target < 0) { saveError = `«${isTob(it) ? "Тютюн" : it.label}»: сума з каси менша за факт 00-08 (${show(base)}).`; return update(); }
    saveError = ""; clearTimeout(it.timer); it.pending = 0;
    const my = version, shift = { date: data.date, shift: data.shift };
    const btn = row.querySelector("[data-cashgo]"), fx = FX();
    if (fx) fx.busy(btn, true);
    let good = false;
    try {
      const r = await api("factAdd", { date: shift.date, shift: shift.shift, key: apiKey(key), set: target });
      if (my !== version) return;
      if (r.stale) { saveError = "Ця зміна вже недоступна."; return update(); }
      if (isTob(it)) it.tob = r.fact; else it.fact = r.fact; it.saved = ++saves; input.value = "";
      good = true;
      update();
    } catch (e) { if (my === version) { saveError = e.message; update(); } }
    finally { if (fx) { fx.busy(btn, false); fx.flash(btn, good); } }
  }

  // ---------- Надіслати звіт ----------
  async function submit(replace) {
    if (submitting || !data) return;
    submitting = true; subState = null; update();
    const my = version, fx = FX();
    const closeWait = fx ? fx.overlay("Надсилаю звіт…") : null;
    const sbtn = el.querySelector("[data-submit]");
    if (fx) fx.busy(sbtn, true);
    try {
      await flush();
      const r = await api("factSubmit", { date: data.date, shift: data.shift, replace: replace === true });
      if (my !== version) return;
      if (r.empty || r.noRow) { subState = { kind: "warn", text: r.message }; fxEvent("error"); }
      else if (r.alreadyExists) {
        subState = { kind: "ask", text: "Дані за цю зміну вже внесені" + (r.sent ? ` (${r.sent.at}, ${r.sent.by})` : r.operator ? " (оператор: " + r.operator + ")" : "") + ". Бажаєте перезаписати?" };
      } else if (r.ok) {
        subState = r.telegram === "ok"
          ? { kind: "ok", text: `Дані записано в базу ${r.at} за зміну ${data.shift}. Звіт надіслано в групу.` }
          : { kind: "warn", text: `Дані записано в базу ${r.at} за зміну ${data.shift}, але в групу не надіслано: ${r.telegram}` };
        fxEvent(r.telegram === "ok" ? "ok" : "error");
      }
    } catch (e) {
      if (my !== version) return;
      subState = { kind: "warn", text: "Не вдалося надіслати: " + e.message };
      fxEvent("error");
    } finally { submitting = false; if (closeWait) closeWait(); }
    update();
    refresh();
  }
  function fxEvent(type) { try { window.dispatchEvent(new CustomEvent("hub:event", { detail: { type } })); } catch (e) {} }

  async function send(key) {
    const it = items[key];
    if (!it || it.sending || !it.pending) return;
    const started = version;
    const shift = { date: data.date, shift: data.shift };
    it.sending = it.pending;
    it.pending = 0;
    update();

    try {
      const result = await api("factAdd", { date: shift.date, shift: shift.shift, key: apiKey(key), delta: it.sending });
      if (started !== version) return;
      if (result.stale) {
        it.sending = 0; it.pending = 0;
        await refresh();
        if (started !== version) return;
        saveError = "Почалася нова зміна: останнє число не записано.";
        return update();
      }
      if (isTob(it)) it.tob = result.fact; else it.fact = result.fact;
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
    const input = row.querySelector(".fc-ctl input");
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
    const t = event.target;
    const button = t.closest("button[data-sign]");
    if (button) return change(button.closest(".fc-row"), Number(button.dataset.sign));
    const p = t.closest("button[data-pick]");
    if (p) return pick(p.dataset.date, p.dataset.shift);
    const c = t.closest("button[data-cashgo]");
    if (c) return cash(c.closest(".fc-row"));
    if (t.closest("button[data-submit]")) return submit(false);
    if (t.closest("button[data-yes]")) return submit(true);
    if (t.closest("button[data-no]")) { subState = null; update(); }
  }

  function onKey(event) {
    if (event.key === "Enter" && event.target.hasAttribute("data-cash")) { cash(event.target.closest(".fc-row")); event.target.blur(); return; }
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
      data = null; items = {}; built = ""; failed = ""; saveError = ""; updated = ""; sel = null; subState = null; submitting = false;
      const rem = document.querySelector(".fc-rem"); if (rem) rem.remove();
      if (el) el.innerHTML = "";
      el = null;
    }
  };
})();
