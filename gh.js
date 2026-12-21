// gh.js — вкладка «ГХ»: друк стікера та розрахунок дати придатності (без принтера)
const HubGH = (() => {
  const FILTERS = ["Усі", "Страва", "Інгредієнт"];
  const REFRESH_MS = 15000;

  let root = null;
  let view = "menu";        // menu | calc
  let products = null;
  let failed = "";
  let filter = "Усі";
  let selected = null;
  let manual = false;       // час початку введено вручну
  let loading = false;
  let timer = 0;
  let version = 0;
  let eventsRoot = null;

  const style = document.createElement("style");
  style.textContent = `
    .gh-menu{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))}
    .gh-big{display:flex;align-items:center;gap:16px;width:100%;text-align:left;padding:20px;min-height:96px;border:1px solid var(--line);border-radius:22px;background:var(--card);color:var(--ink);font:inherit;box-shadow:var(--shadow)}
    .gh-big b{display:block;font-size:19px}
    .gh-big span.t{display:block;color:var(--mute);font-size:14px;margin-top:2px}
    .gh-ic{flex:none;width:56px;height:56px;border-radius:18px;display:grid;place-items:center;font-size:28px;background:var(--tint)}
    .gh-back{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:12px;padding:10px 16px;font-weight:700;margin-bottom:12px;min-height:46px}
    .gh-card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:16px;box-shadow:var(--shadow);margin-bottom:14px}
    .gh-card h2{font-size:18px;margin:0 0 12px;overflow-wrap:anywhere}
    .gh-card input[type=text],.gh-card input[type=datetime-local]{display:block;width:100%;min-height:52px;padding:12px 14px;font-size:17px;border:2px solid var(--line);border-radius:14px;background:var(--bg);color:var(--ink)}
    .gh-seg{display:flex;gap:8px;margin:12px 0}
    .gh-seg button{flex:1;min-height:46px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--mute);font-weight:700;padding:8px 4px}
    .gh-seg button.on{background:var(--tint);color:var(--brand);border-color:var(--brand)}
    .gh-list{max-height:min(46vh,420px);overflow:auto;-webkit-overflow-scrolling:touch;border:1px solid var(--line);border-radius:14px}
    .gh-item{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);background:transparent;color:var(--ink);font:inherit;padding:14px;min-height:60px}
    .gh-item:last-child{border-bottom:0}
    .gh-item.on{background:var(--tint)}
    .gh-item b{display:block;font-size:16px;overflow-wrap:anywhere}
    .gh-item small{display:block;color:var(--mute);margin-top:2px}
    .gh-term{flex:none;font-weight:800;color:var(--brand);font-size:15px;white-space:nowrap}
    .gh-pill{display:inline-block;border-radius:99px;padding:2px 10px;font-size:12px;font-weight:700;background:var(--tint);color:var(--brand);margin-right:6px}
    .gh-row{display:flex;gap:10px;align-items:stretch}
    .gh-row>input{flex:1;min-width:0}
    .gh-now{flex:none;min-width:92px;border:0;border-radius:14px;background:var(--tint);color:var(--brand);font-weight:800;font-size:16px}
    .gh-lbl{display:block;font-weight:700;margin:14px 0 6px;font-size:14px;color:var(--mute)}
    .gh-res{margin-top:16px;padding:18px;border-radius:18px;background:var(--brand);color:var(--brand-ink);text-align:center}
    .gh-res small{display:block;opacity:.85;font-size:14px;font-weight:600}
    .gh-res .big{font-size:34px;font-weight:800;letter-spacing:-.5px;line-height:1.15;margin:4px 0}
    .gh-left{margin-top:12px;text-align:center;font-weight:700}
    .gh-left.bad{color:var(--bad)}
    .gh-left.ok{color:var(--ok)}
    .gh-meta{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
    .gh-meta div{padding:10px 12px;border-radius:12px;background:var(--bg);font-size:14px}
    .gh-meta b{display:block;font-size:16px;margin-top:2px}
    .gh-empty{padding:26px 14px;text-align:center;color:var(--mute)}
    .gh-err{color:var(--bad);font-weight:600;padding:14px}
  `;
  document.head.appendChild(style);

  const pad = n => String(n).padStart(2, "0");
  const fmtDate = d => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
  const fmtTime = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const inputValue = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dateOnly = p => p.unit === "місяці" || p.unit === "роки";
  const stamp = (p, d) => dateOnly(p) ? fmtDate(d) : `${fmtDate(d)} ${fmtTime(d)}`;
  const $in = sel => root && root.querySelector(sel);

  // Скільки лишилось до кінця терміну (від поточного моменту)
  function remaining(ms) {
    if (ms <= 0) return null;
    const minutes = Math.floor(ms / 60000);
    const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), mins = minutes % 60;
    if (days >= 60) return `${days} дн.`;
    if (days > 0) return `${days} дн. ${hours} год`;
    if (hours > 0) return `${hours} год ${mins} хв`;
    return `${mins} хв`;
  }

  // ---------- Меню ----------

function menuHtml() {
  return `<h1>ГХ</h1>
<div class="gh-menu">
  <button type="button" class="gh-big" data-act="calc">
    <span class="gh-ic">🧮</span>
    <span>
      <b>Розрахунок дати ГХ</b>
      <span class="t">Дата й час кінця терміну придатності, без друку</span>
    </span>
  </button>

  <button type="button" class="gh-big" data-act="techcards">
    <span class="gh-ic">📋</span>
    <span>
      <b>Технологічні картки</b>
      <span class="t">Каталог документів і перегляд PDF</span>
    </span>
  </button>

  <button type="button" class="gh-big" data-act="print">
    <span class="gh-ic">🖨</span>
    <span>
      <b>Друкувати стікер</b>
      <span class="t">Вибрати продукт і надрукувати етикетку</span>
    </span>
  </button>
</div>`;
}


  // ---------- Розрахунок ----------
  function calcHtml() {
    return `<button type="button" class="gh-back" data-act="menu">← ГХ</button>
      <h1 style="margin-bottom:12px">Розрахунок дати ГХ</h1>
      <div class="gh-card">
        <input type="text" data-search placeholder="Пошук продукту…" autocomplete="off" autocapitalize="off">
        <div class="gh-seg">${FILTERS.map(f => `<button type="button" data-filter="${f}" class="${f === filter ? "on" : ""}">${f}</button>`).join("")}</div>
        <div class="gh-list" data-list></div>
      </div>
      <div class="gh-card" data-result hidden></div>`;
  }

  function renderList() {
    const box = $in("[data-list]");
    if (!box) return;
    if (failed) { box.innerHTML = `<div class="gh-err">${esc(failed)}</div>`; return; }
    if (!products) { box.innerHTML = `<div class="gh-empty">Завантаження продуктів…</div>`; return; }
    const q = (($in("[data-search]") || {}).value || "").trim().toLocaleLowerCase("uk");
    const list = products.filter(p => (filter === "Усі" || p.type === filter) && p.name.toLocaleLowerCase("uk").includes(q));
    box.innerHTML = list.length ? list.map(p => `<button type="button" class="gh-item ${selected && selected.row === p.row ? "on" : ""}" data-row="${esc(p.row)}">
        <span><b>${esc(p.name)}</b><small>${esc(p.type)}</small></span><span class="gh-term">${esc(p.term)} ${esc(p.unit)}</span></button>`).join("")
      : `<div class="gh-empty">Нічого не знайдено</div>`;
  }

  function renderResult(rebuild) {
    const card = $in("[data-result]");
    if (!card) return;
    if (!selected) { card.hidden = true; return; }
    card.hidden = false;

    if (rebuild || !card.querySelector("[data-start]")) {
      card.innerHTML = `<h2>${esc(selected.name)}</h2>
        <div><span class="gh-pill">${esc(selected.type)}</span>Термін: <b>${esc(selected.term)} ${esc(selected.unit)}</b></div>
        <label class="gh-lbl" for="gh-start">Дата та час виготовлення</label>
        <div class="gh-row"><input type="datetime-local" id="gh-start" data-start><button type="button" class="gh-now" data-act="now">Зараз</button></div>
        <div class="gh-res"><small>Вжити до</small><div class="big" data-end></div></div>
        <div class="gh-left" data-left></div>
        <div class="gh-meta"><div>Виготовлено<b data-made></b></div><div>Термін<b>${esc(selected.term)} ${esc(selected.unit)}</b></div></div>`;
      $in("[data-start]").value = inputValue(new Date());
    }
    update();
  }

  function update() {
    const input = $in("[data-start]");
    if (!selected || !input) return;
    if (!manual && document.activeElement !== input) input.value = inputValue(new Date());
    const start = new Date(input.value);
    if (!input.value || isNaN(start)) { $in("[data-end]").textContent = "—"; $in("[data-left]").textContent = "Вкажіть дату виготовлення"; return; }

    const end = HubPrint.expiry(selected, start);
    $in("[data-end]").textContent = stamp(selected, end);
    $in("[data-made]").textContent = stamp(selected, start);
    const left = remaining(end.getTime() - Date.now());
    const el = $in("[data-left]");
    el.className = "gh-left " + (left ? "ok" : "bad");
    el.textContent = left ? `Залишилось: ${left}` : "Термін минув";
  }

  async function load() {
    if (products || loading) return;
    loading = true;
    const v = version;
    try {
      const list = await api("products");
      if (v !== version) return;
      products = list || [];
      failed = "";
    } catch (e) {
      if (v !== version) return;
      failed = e.name === "TypeError" ? "Немає зв’язку із сервером" : e.message;
    } finally { loading = false; }
    renderList();
  }

  // ---------- Події ----------
  function render() {
    if (!root) return;
    root.innerHTML = view === "calc" ? calcHtml() : menuHtml();
    if (view === "calc") { renderList(); renderResult(true); load(); }
  }

  function onClick(e) {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.act === "print") openTab("print");
    else if (d.act === "techcards") {
  HubTechCards.mount(root, () => {
    root.onclick = onClick;
    root.oninput = onInput;
    view = "menu";
    render();
    window.scrollTo(0, 0);
  });
}
    else if (d.act === "calc") { view = "calc"; render(); window.scrollTo(0, 0); }
    else if (d.act === "menu") { view = "menu"; render(); window.scrollTo(0, 0); }
    else if (d.act === "now") { manual = false; $in("[data-start]").value = inputValue(new Date()); update(); }
    else if (d.filter) { filter = d.filter; root.querySelectorAll("[data-filter]").forEach(x => x.classList.toggle("on", x.dataset.filter === filter)); renderList(); }
    else if (d.row !== undefined) {
      selected = (products || []).find(p => String(p.row) === d.row) || null;
      manual = false;
      renderList(); renderResult(true);
      const card = $in("[data-result]");
      if (card && !card.hidden) setTimeout(() => card.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }
  }

 function onInput(e) {
  if (view !== "calc") return;

  if (e.target.matches("[data-search]")) renderList();
  else if (e.target.matches("[data-start]")) {
    manual = true;
    update();
  }
}

  setInterval(() => { if (root && view === "calc" && selected && !document.hidden) update(); }, REFRESH_MS);
  document.addEventListener("visibilitychange", () => { if (root && view === "calc" && selected && !document.hidden) update(); });

return {
  mount(el) {
    if (eventsRoot !== el) {
      if (eventsRoot) {
        eventsRoot.removeEventListener("click", onClick);
        eventsRoot.removeEventListener("input", onInput);
      }

      el.addEventListener("click", onClick);
      el.addEventListener("input", onInput);

      eventsRoot = el;
    }

    root = el;
    view = "menu";
    render();
  },

  reset() {
    version++;
    products = null;
    failed = "";
    filter = "Усі";
    selected = null;
    manual = false;
    view = "menu";
    loading = false;

    if (eventsRoot) {
      eventsRoot.removeEventListener("click", onClick);
      eventsRoot.removeEventListener("input", onInput);
      eventsRoot = null;
    }

    if (root) root.innerHTML = "";

    root = null;
  }
};
})();
