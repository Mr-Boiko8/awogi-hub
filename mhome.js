// mhome.js — головна менеджера: плитки (КЛС, HACCP, найближчі нагадування) і смужка «Зараз на зміні»
const HubMHome = (() => {
  let el = null;
  let klc = undefined;      // undefined — завантажується, null — немає даних, об’єкт — остання перевірка
  let haccp = undefined;    // остання перевірка HACCP
  let shift = undefined;    // undefined — завантажується, null — не вдалося, масив — хто зараз працює
  let rem = undefined;      // undefined — завантажується, null — не вдалося, масив — до 2 найближчих нагадувань
  let remToday = "";        // сьогоднішня дата за сервером (для підписів «Сьогодні/Завтра»)
  let photos = {};
  let version = 0;
  let loading = false;

  const style = document.createElement("style");
  style.textContent = `
    .mh-tiles{display:grid;gap:12px;grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:16px}
    .mh-tile{display:flex;flex-direction:column;align-items:flex-start;gap:10px;min-height:150px;padding:16px;border:1px solid var(--line);border-radius:22px;background:var(--card);color:var(--ink);font:inherit;text-align:left;box-shadow:var(--shadow);min-width:0;-webkit-tap-highlight-color:transparent}
    .mh-tile:active{background:var(--tint)}
    .mh-ic{width:56px;height:56px;border-radius:18px;display:grid;place-items:center;background:var(--tint);color:var(--brand);flex:none}
    .mh-ic svg{width:32px;height:32px}
    .mh-tile b{font-size:20px;letter-spacing:-.3px}
    .mh-tile b.soon{color:var(--brand)}
    .mh-tile small{display:block;color:var(--mute);font-size:13px;line-height:1.35;overflow-wrap:anywhere}
    .mh-tile small i{font-style:normal;font-weight:700;color:var(--ink)}
    .mh-tile small i.mh-clamp{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
    .mh-edit .mh-tile{animation:mh-wig .25s ease-in-out infinite alternate;cursor:grab}
    .mh-edit .mh-tile.drag{animation:none;opacity:.55;transform:scale(1.04);z-index:2}
    @keyframes mh-wig{from{transform:rotate(-1.4deg)}to{transform:rotate(1.4deg)}}
    .mh-done{display:none;width:100%;margin:-4px 0 14px;padding:12px;border:0;border-radius:14px;background:var(--brand);color:var(--brand-ink);font:inherit;font-weight:700}
    .mh-tiles.mh-edit~.mh-done{display:block}
    .mh-r{border-color:var(--brand)}
    .mh-r.soon{border-color:var(--warn)}
    .mh-r .mh-ric{background:var(--tint);color:var(--brand)}
    .mh-r .mh-ric svg{width:22px;height:22px}
    .mh-r .t b{font-size:14px}
    .mh-r .t small{max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .mh-now{margin-bottom:16px}
    .mh-now h2{font-size:17px;margin:0 0 10px;display:flex;justify-content:space-between;align-items:center;gap:8px}
    .mh-now h2 button{border:0;background:none;color:var(--brand);font:inherit;font-size:14px;font-weight:700;padding:4px}
    .mh-row{display:flex;gap:10px;overflow-x:auto;padding-bottom:4px;scrollbar-width:none}
    .mh-row::-webkit-scrollbar{display:none}
    .mh-p{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:6px 14px 6px 6px;border:2px solid var(--ok);border-radius:99px;background:var(--card);color:var(--ink);font:inherit;font-weight:600;font-size:14px}
    .mh-p .ava{width:40px;height:40px;font-size:14px}
    .mh-p span.t{display:flex;flex-direction:column;align-items:flex-start;line-height:1.2;text-align:left}
    .mh-p small{color:var(--mute);font-weight:500;font-size:12px}
  `;
  document.head.appendChild(style);

  // Порядок плиток (довге натискання → перетягування), зберігається на пристрої
  const ORDER_KEY = () => "awogi_mh_order_" + (window.ME && ME.name || "");
  let editing = false;
  const TILE_KEYS = ["klc", "haccp"];
  function order() {
    let o = [];
    try { o = JSON.parse(localStorage.getItem(ORDER_KEY())) || []; } catch (e) {}
    o = o.filter(k => TILE_KEYS.includes(k));
    TILE_KEYS.forEach(k => { if (!o.includes(k)) o.push(k); });
    return o;
  }
  function saveOrder(o) { try { localStorage.setItem(ORDER_KEY(), JSON.stringify(o)); } catch (e) {} }
  const tileHtml = k => k === "klc"
    ? `<button type="button" class="mh-tile" data-open="klc" data-k="klc"><span class="mh-ic">${icon("check")}</span><b>КЛС</b><small>${klcText()}</small></button>`
    : k === "haccp"
    ? `<button type="button" class="mh-tile" data-open="haccp" data-k="haccp"><span class="mh-ic">${icon("haccp")}</span><b>HACCP</b><small>${haccpText()}</small></button>`
    : "";

  const stars = n => { let s = ""; for (let i = 0; i < 5; i++) s += i < n ? "⭐" : "☆"; return s; };
  const dayText = d => { const p = String(d).split("-"); return p.length === 3 ? `${p[2]}.${p[1]}.${p[0]}` : d; };
  const short = name => String(name || "").split(/\s+/).slice(0, 2).join(" ");
  const initials = name => String(name || "").split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join("");

  function klcText() {
    if (klc === undefined) return '<span class="sk"></span><span class="sk s"></span>';
    if (!klc) return "Перевірок ще не було";
    return `Остання: <i>${esc(dayText(klc.day))}</i><br>${esc(short(klc.operator))}<br><i>${klc.avg} / 28</i> ${stars(Math.round(klc.avg / 28 * 5))}`;
  }

  function haccpText() {
    if (haccp === undefined) return '<span class="sk"></span><span class="sk s"></span>';
    if (!haccp) return "Перевірок ще не було";
    const color = haccp.percent >= haccp.good ? "var(--ok)" : haccp.percent >= haccp.warn ? "var(--warn)" : "var(--bad)";
    return `Остання: <i>${esc(dayText(haccp.day))}</i><br>${esc(short(haccp.by))}<br><i style="color:${color}">${String(haccp.percent).replace(".", ",")}%</i>`;
  }

  // ---------- нагадування ----------
  const REPEAT_LABEL = { daily: "Щодня", weekdays: "По буднях", weekly: "Щотижня", monthly: "Щомісяця" };
  const addDayStr = (s, n) => { const p = s.split("-").map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); };

  // «Через 25 хв» для близьких, інакше «Сьогодні · 15:00» / «Завтра · 08:00» / «23.12 · 09:00»
  function remWhen(r) {
    const diff = r.nextMs - Date.now();
    if (diff <= 0) return { text: "Зараз", soon: true };
    if (diff < 3600000) return { text: "Через " + Math.max(1, Math.round(diff / 60000)) + " хв", soon: true };
    const day = r.nextDate === remToday ? "Сьогодні"
      : r.nextDate === addDayStr(remToday, 1) ? "Завтра"
      : r.nextDate.slice(8, 10) + "." + r.nextDate.slice(5, 7);
    return { text: day + " · " + r.time, soon: false };
  }

  // Нагадування — компактна смужка, як «Зараз на зміні»
  function remHtml() {
    let body;
    if (rem === undefined) body = '<span class="sk"></span><span class="sk s"></span>';
    else if (rem === null) body = '<div class="mute">Не вдалося завантажити нагадування.</div>';
    else if (!rem.length) body = '<div class="mute">Немає запланованих нагадувань.</div>';
    else body = `<div class="mh-row">${rem.map(r => {
      const w = remWhen(r);
      return `<button type="button" class="mh-p mh-r${w.soon ? " soon" : ""}" data-go="remind"><span class="ava mh-ric">${icon("remind")}</span>
        <span class="t"><b>${esc(w.text)}</b><small>${esc(r.text)}</small></span></button>`;
    }).join("")}</div>`;
    return `<div class="card mh-now"><h2>Нагадування <button type="button" data-go="remind">Усі →</button></h2>${body}</div>`;
  }

  function avatar(p) {
    return photos[p.photoId]
      ? `<img class="ava" src="${esc(photos[p.photoId])}" alt="">`
      : `<span class="ava">${esc(initials(p.name))}</span>`;
  }

  function nowHtml() {
    let body;
    if (shift === undefined) body = '<span class="sk"></span><span class="sk s"></span>';
    else if (shift === null) body = '<div class="mute">Не вдалося завантажити графік.</div>';
    else if (!shift.length) body = '<div class="mute">Зараз на зміні нікого немає.</div>';
    else body = `<div class="mh-row">${shift.map(p => `<button type="button" class="mh-p" data-go="shift">${avatar(p)}
      <span class="t">${esc(short(p.name))}<small>${esc(p.hours)}</small></span></button>`).join("")}</div>`;
    return `<div class="card mh-now"><h2>Зараз на зміні <button type="button" data-go="shift">Усі →</button></h2>${body}</div>`;
  }

  function render() {
    if (!el) return;
    el.innerHTML = `<div class="mh-tiles${editing ? " mh-edit" : ""}">${order().map(tileHtml).join("")}</div>
      <button type="button" class="mh-done" data-done="1">Готово</button>${remHtml()}${nowHtml()}`;
  }

  async function loadKlc(my) {
    try {
      const r = await api("klc", { op: "load" });
      if (my !== version) return;
      if (!r || r.error) { klc = null; return; }
      const recs = r.records || [];
      if (!recs.length) { klc = null; return; }
      const last = recs.reduce((a, b) => (b.ts > a.ts ? b : a));
      const same = recs.filter(x => x.day === last.day && x.operator === last.operator);
      klc = { day: last.day, operator: last.operator,
        avg: Math.round(same.reduce((s, x) => s + x.score, 0) / same.length * 10) / 10 };
    } catch (e) { if (my === version) klc = null; }
  }

  async function loadHaccp(my) {
    try {
      const r = await api("haccp", { op: "load" });
      if (my !== version) return;
      const list = r && !r.error ? (r.audits || []) : [];
      haccp = list.length ? { day: list[0].day, by: list[0].by, percent: list[0].percent, good: r.good || 90, warn: r.warn || 70 } : null;
    } catch (e) { if (my === version) haccp = null; }
  }

  // Два найближчі активні нагадування (сервер віддає їх уже за часом)
  async function loadRem(my) {
    try {
      const r = await api("remind", { op: "list" });
      if (my !== version) return;
      if (!r || r.error) { rem = null; return; }
      remToday = r.today || "";
      rem = (r.reminders || []).filter(x => x.status === "active").slice(0, 2);
    } catch (e) { if (my === version) rem = null; }
  }

  async function loadShift(my) {
    try {
      const d = await api("team");
      if (my !== version) return;
      const hour = new Date().getHours();
      shift = [];
      if (d && !d.warning && d.today) {
        (d.people || []).forEach(p => {
          const s = (p.days || []).find(x => x.d === d.today);
          if (s && s.k === "shift" && hour >= s.s && hour < s.e) shift.push({ name: p.name, photoId: p.photoId, hours: s.h });
        });
        shift.sort((a, b) => a.name.localeCompare(b.name, "uk"));
      }
      render();
      try {
        const ph = await api("teamPhotos");
        if (my === version && ph) { photos = ph; render(); }
      } catch (e) {}
    } catch (e) { if (my === version) shift = null; }
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    const my = version;
    try { await Promise.all([loadKlc(my), loadHaccp(my), loadRem(my), loadShift(my)]); } finally { loading = false; }
    if (my === version) render();
  }

  let press = null, drag = null;
  function onDown(e) {
    const t = e.target.closest(".mh-tile");
    if (!t) return;
    if (editing) { drag = { k: t.dataset.k, id: e.pointerId }; t.classList.add("drag"); try { t.setPointerCapture(e.pointerId); } catch (x) {} return; }
    const k = t.dataset.k, id = e.pointerId;
    press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => {
      press = null; editing = true; drag = { k, id }; window.__mhLong = Date.now(); render();
      const nt = el && el.querySelector(`.mh-tile[data-k="${k}"]`);
      if (nt) { nt.classList.add("drag"); try { nt.setPointerCapture(id); } catch (x) {} }
      window.dispatchEvent(new CustomEvent("hub:event", { detail: { type: "ok" } }));
    }, 550) };
  }
  function onMove(e) {
    if (press && (Math.abs(e.clientX - press.x) > 10 || Math.abs(e.clientY - press.y) > 10)) { clearTimeout(press.timer); press = null; }
    if (!drag) return;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const tgt = under && under.closest && under.closest(".mh-tile");
    if (!tgt || tgt.dataset.k === drag.k) return;
    const o = order(), a = o.indexOf(drag.k), b = o.indexOf(tgt.dataset.k);
    o.splice(a, 1); o.splice(b, 0, drag.k);
    saveOrder(o); render();
    const nt = el.querySelector(`.mh-tile[data-k="${drag.k}"]`);
    if (nt) { nt.classList.add("drag"); try { nt.setPointerCapture(drag.id); } catch (x) {} }
  }
  function onUp() { if (press) { clearTimeout(press.timer); press = null; } if (drag) { drag = null; render(); } }

  function onClick(e) {
    if (e.target.closest("[data-done]")) { editing = false; render(); return; }
    if (editing || (window.__mhLong && Date.now() - window.__mhLong < 600)) { e.preventDefault(); return; }
    const o = e.target.closest("[data-open]");
    if (o) { openCheck(o.dataset.open, true, true); return; }
    const g = e.target.closest("[data-go]");
    if (g) openTab(g.dataset.go);
  }

  return {
    mount(box) {
      el = box; el.onclick = onClick; editing = false;
      el.onpointerdown = onDown; el.onpointermove = onMove; el.onpointerup = onUp; el.onpointercancel = onUp;
      el.addEventListener("touchmove", e => { if (editing && e.cancelable) e.preventDefault(); }, { passive: false });
      el.oncontextmenu = e => { if (e.target.closest(".mh-tile")) e.preventDefault(); };
      render(); refresh();
    },
    reset() { version++; klc = haccp = shift = rem = undefined; remToday = ""; photos = {}; loading = false; if (el) el.innerHTML = ""; el = null; }
  };
})();
