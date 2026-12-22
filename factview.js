// factview.js: план і факт зміни для Менеджера АЗС. Лише перегляд, компактно.
// За замовчуванням показує поточну зміну, але можна вибрати будь-яку дату й зміну.
// Дані: дія factGet (для іншої дати й зміни їй передаються { date: "дд.мм.рррр", shift: "08-00" }).
const HubFactView = (() => {
  const REFRESH_MS = 20000;
  let el = null, data = null, failed = "", updated = "", version = 0, seq = 0, sel = null, ready = false;

  const style = document.createElement("style");
  style.textContent = `
    .fv-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
    .fv-top h2{margin:0}
    .fv-pick{display:flex;gap:8px;align-items:center;margin:10px 0 6px;flex-wrap:wrap}
    .fv-pick input{width:auto;flex:1;min-width:150px;padding:10px 12px;font-size:16px}
    .fv-pick .seg{flex:none}
    .fv-pick .seg button{padding:10px 14px}
    .fv-head,.fv-row{display:grid;grid-template-columns:minmax(0,1.7fr) repeat(5,minmax(0,1fr));gap:6px;align-items:center}
    .fv-head{padding:2px 0 6px;font-size:12px;font-weight:700;color:var(--mute)}
    .fv-head span+span,.fv-c{text-align:right}
    .fv-row{padding:7px 0;border-top:1px solid var(--line);font-size:15px}
    .fv-name{font-weight:600;overflow-wrap:anywhere}
    .fv-bar{display:block;height:4px;margin-top:5px;border-radius:4px;background:var(--line);overflow:hidden}
    .fv-bar i{display:block;height:100%;background:var(--brand)}
    .fv-neg{color:var(--warn)}
    .fv-pos,.fv-ok .fv-pct{color:var(--ok)}
    .fv-pct{font-weight:800}
    .fv-ok .fv-bar i{background:var(--ok)}
    @media (max-width:640px){
      .fv-head{display:none}
      .fv-row{grid-template-columns:repeat(5,minmax(0,1fr));row-gap:4px}
      .fv-name{grid-column:1/-1}
      .fv-c{text-align:left;font-size:14px}
      .fv-c::before{content:attr(data-l);display:block;font-size:10px;font-weight:600;color:var(--mute)}
    }`;
  document.head.appendChild(style);

  const q = id => el.querySelector("#" + id);
  const round = n => Math.round(n * 100) / 100;
  const show = n => round(n).toLocaleString("uk-UA", { maximumFractionDigits: 2 });
  const signed = n => n > 0 ? "+" + show(n) : n < 0 ? "−" + show(-n) : "0";
  const plain = v => { const n = Number(String(v == null ? "" : v).replace(/\s/g, "").replace(",", ".")); return isFinite(n) ? n : NaN; };
  const toDmy = iso => iso.split("-").reverse().join(".");
  const toIso = dmy => dmy.split(".").reverse().join("-");
  const pad = n => String(n).padStart(2, "0");
  const todayIso = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };

  function build() {
    el.innerHTML = `<div class="card">
      <div class="fv-top"><h2 id="fvTitle">План на зміну</h2><button class="btn sm alt hidden" id="fvNow">Зараз</button></div>
      <div class="fv-pick">
        <input type="date" id="fvDate">
        <div class="seg" id="fvShift"><button class="btn sm alt" data-s="00-08">00-08</button><button class="btn sm alt" data-s="08-00">08-00</button></div>
      </div>
      <div class="mute" id="fvSub" style="margin-bottom:6px"></div>
      <div id="fvBody"></div></div>`;
    q("fvDate").addEventListener("change", e => {
      if (!e.target.value) return;
      sel = { iso: e.target.value, shift: sel ? sel.shift : (data ? data.shift : "08-00") };
      reload();
    });
    q("fvShift").addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      sel = { iso: sel ? sel.iso : (data ? toIso(data.date) : todayIso()), shift: b.dataset.s };
      reload();
    });
    q("fvNow").addEventListener("click", () => { sel = null; reload(); });
    ready = true;
  }

  function reload() { data = null; failed = ""; render(); refresh(); }

  function render() {
    if (!el) return;
    if (!ready) build();

    // Показуємо вибрану (або поточну) зміну
    const shown = sel ? { d: toDmy(sel.iso), s: sel.shift } : data ? { d: data.date, s: data.shift } : null;
    q("fvTitle").textContent = "План на зміну" + (shown ? " " + shown.s : "");
    q("fvNow").classList.toggle("hidden", !sel);
    if (shown && document.activeElement !== q("fvDate")) q("fvDate").value = toIso(shown.d);
    q("fvShift").querySelectorAll("button").forEach(b => b.classList.toggle("on", !!shown && b.dataset.s === shown.s));
    q("fvSub").textContent = (sel ? "" : "Поточна зміна · ") + (updated && data ? "оновлено " + updated : "")
      + (data && !data.error ? (data.sent ? " · звіт надіслано " + data.sent.at + " (" + data.sent.by + ")" : " · звіт не надсилався") : "");

    const body = q("fvBody");
    if (!data) { body.innerHTML = `<div class="mute">${esc(failed || "Завантаження…")}</div>`; return; }
    const warn = failed ? `<div class="err" style="margin:6px 0;min-height:0">Не вдалося оновити: ${esc(failed)}</div>` : "";
    // Сервер міг віддати іншу зміну, ніж запитали
    if (sel && (data.date !== toDmy(sel.iso) || data.shift !== sel.shift)) {
      body.innerHTML = `${warn}<div class="mute">Для ${esc(toDmy(sel.iso))}, зміна ${esc(sel.shift)} даних немає (сервер віддав ${esc(data.date)}, ${esc(data.shift)}).</div>`;
      return;
    }
    if (data.error) { body.innerHTML = `${warn}<div class="mute">${esc(data.error)}</div>`; return; }

    const rows = data.items.map(i => {
      const plan = plain(i.plan), fact = plain(i.fact) || 0, has = plan > 0;
      const pct = has ? Math.floor(fact * 100 / plan + 1e-9) : null;
      const diff = has ? round(fact - plan) : null;
      const left = has ? Math.max(0, round(plan - fact)) : null;
      return `<div class="fv-row${has && left === 0 ? " fv-ok" : ""}">
        <div class="fv-name">${esc(i.label)}${i.tobacco !== undefined ? ` <small class="mute" style="font-weight:500">· з них тютюн: ${show(plain(i.tobacco) || 0)}</small>` : ""}<span class="fv-bar"><i style="width:${Math.min(100, pct || 0)}%"></i></span></div>
        <div class="fv-c" data-l="План">${has ? show(plan) : "—"}</div>
        <div class="fv-c" data-l="Факт">${show(fact)}</div>
        <div class="fv-c ${diff === null ? "" : diff < 0 ? "fv-neg" : "fv-pos"}" data-l="Різниця">${diff === null ? "—" : signed(diff)}</div>
        <div class="fv-c fv-pct${pct !== null && pct < 100 ? " fv-neg" : ""}" data-l="Виконано">${pct === null ? "—" : pct + "%"}</div>
        <div class="fv-c" data-l="Ще треба">${left === null ? "—" : left === 0 ? "✓" : show(left)}</div>
      </div>`;
    }).join("");
    body.innerHTML = `${warn}<div class="fv-head"><span>Показник</span><span>План</span><span>Факт</span><span>Різниця</span><span>%</span><span>Ще треба</span></div>${rows}`;
  }

  async function refresh() {
    const started = version, my = ++seq;
    try {
      const r = await api("factGet", sel ? { date: toDmy(sel.iso), shift: sel.shift } : {});
      if (started !== version || my !== seq) return;
      data = r; failed = "";
      updated = new Date().toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      if (started !== version || my !== seq) return;
      failed = e.name === "TypeError" ? "немає зв’язку із сервером" : e.message;
    }
    render();
  }

  function auto() { if (!document.hidden && el && el.offsetParent !== null) refresh(); }
  setInterval(auto, REFRESH_MS);
  document.addEventListener("visibilitychange", auto);

  return {
    home(target) { if (el !== target) { el = target; ready = false; } render(); refresh(); },
    reset() { version++; data = null; failed = ""; updated = ""; sel = null; ready = false; if (el) el.innerHTML = ""; el = null; }
  };
})();
