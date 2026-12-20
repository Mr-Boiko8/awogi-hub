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

  function remTiles() {
    const open = '<button type="button" class="mh-tile" data-go="remind">';
    const ic = `<span class="mh-ic">${icon("remind")}</span>`;
    if (rem === undefined) return `${open}${ic}<b>Нагадування</b><small><span class="sk"></span><span class="sk s"></span></small></button>`;
    if (rem === null) return `${open}${ic}<b>Нагадування</b><small>Не вдалося завантажити.<br>Торкніться, щоб відкрити</small></button>`;
    if (!rem.length) return `${open}${ic}<b>Нагадування</b><small>Немає запланованих.<br>Торкніться, щоб створити</small></button>`;
    return rem.map(r => {
      const w = remWhen(r);
      const sub = [REPEAT_LABEL[r.repeat], r.label !== "Мені" ? "Кому: " + r.label : ""].filter(Boolean).join(" · ");
      return `${open}${ic}<b class="${w.soon ? "soon" : ""}">${esc(w.text)}</b>
        <small><i class="mh-clamp">${esc(r.text)}</i>${sub ? "<br>" + esc(sub) : ""}</small></button>`;
    }).join("");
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
    el.innerHTML = `<div class="mh-tiles">
        <button type="button" class="mh-tile" data-open="klc"><span class="mh-ic">${icon("check")}</span><b>КЛС</b><small>${klcText()}</small></button>
        <button type="button" class="mh-tile" data-open="haccp"><span class="mh-ic">${icon("haccp")}</span><b>HACCP</b><small>${haccpText()}</small></button>
        ${remTiles()}
      </div>${nowHtml()}`;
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

  function onClick(e) {
    const o = e.target.closest("[data-open]");
    if (o) { openCheck(o.dataset.open, true, true); return; }
    const g = e.target.closest("[data-go]");
    if (g) openTab(g.dataset.go);
  }

  return {
    mount(box) { el = box; el.onclick = onClick; render(); refresh(); },
    reset() { version++; klc = haccp = shift = rem = undefined; remToday = ""; photos = {}; loading = false; if (el) el.innerHTML = ""; el = null; }
  };
})();
