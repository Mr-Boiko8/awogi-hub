// factview.js: план і факт зміни для Менеджера АЗС. Лише перегляд: без внесення, компактно.
// Дані ті самі, що й у fact.js (дія factGet), оновлюється сам кожні 20 секунд.
const HubFactView = (() => {
  const REFRESH_MS = 20000;
  let el = null, data = null, failed = "", updated = "", version = 0;

  const style = document.createElement("style");
  style.textContent = `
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

  const round = n => Math.round(n * 100) / 100;
  const show = n => round(n).toLocaleString("uk-UA", { maximumFractionDigits: 2 });
  const signed = n => n > 0 ? "+" + show(n) : n < 0 ? "−" + show(-n) : "0";
  const plain = v => { const n = Number(String(v == null ? "" : v).replace(/\s/g, "").replace(",", ".")); return isFinite(n) ? n : NaN; };

  function render() {
    if (!el) return;
    if (!data) {
      el.innerHTML = `<div class="card"><h2>План на зміну</h2><div class="mute">${esc(failed || "Завантаження…")}</div></div>`;
      return;
    }
    const head = `<h2 style="margin-bottom:4px">План на зміну ${esc(data.shift)}</h2>
      <div class="mute" style="margin-bottom:8px">${esc(data.date)}${updated ? " · оновлено " + updated : ""}</div>
      ${failed ? `<div class="err" style="margin:6px 0;min-height:0">Не вдалося оновити: ${esc(failed)}</div>` : ""}`;
    if (data.error) { el.innerHTML = `<div class="card">${head}<div class="mute">${esc(data.error)}</div></div>`; return; }

    const rows = data.items.map(i => {
      const plan = plain(i.plan), fact = plain(i.fact) || 0;
      const has = plan > 0;
      const pct = has ? Math.floor(fact * 100 / plan + 1e-9) : null;
      const diff = has ? round(fact - plan) : null;
      const left = has ? Math.max(0, round(plan - fact)) : null;
      return `<div class="fv-row${has && left === 0 ? " fv-ok" : ""}">
        <div class="fv-name">${esc(i.label)}<span class="fv-bar"><i style="width:${Math.min(100, pct || 0)}%"></i></span></div>
        <div class="fv-c" data-l="План">${has ? show(plan) : "—"}</div>
        <div class="fv-c" data-l="Факт">${show(fact)}</div>
        <div class="fv-c ${diff === null ? "" : diff < 0 ? "fv-neg" : "fv-pos"}" data-l="Різниця">${diff === null ? "—" : signed(diff)}</div>
        <div class="fv-c fv-pct${pct !== null && pct < 100 ? " fv-neg" : ""}" data-l="Виконано">${pct === null ? "—" : pct + "%"}</div>
        <div class="fv-c" data-l="Ще треба">${left === null ? "—" : left === 0 ? "✓" : show(left)}</div>
      </div>`;
    }).join("");

    el.innerHTML = `<div class="card">${head}
      <div class="fv-head"><span>Показник</span><span>План</span><span>Факт</span><span>Різниця</span><span>%</span><span>Ще треба</span></div>${rows}</div>`;
  }

  async function refresh() {
    const started = version;
    try {
      const r = await api("factGet");
      if (started !== version) return;
      data = r; failed = ""; updated = new Date().toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      if (started !== version) return;
      failed = e.name === "TypeError" ? "немає зв’язку із сервером" : e.message;
    }
    render();
  }

  function auto() { if (!document.hidden && el && el.offsetParent !== null) refresh(); }
  setInterval(auto, REFRESH_MS);
  document.addEventListener("visibilitychange", auto);

  return {
    home(target) { el = target; render(); refresh(); },
    reset() { version++; data = null; failed = ""; updated = ""; if (el) el.innerHTML = ""; el = null; }
  };
})();
