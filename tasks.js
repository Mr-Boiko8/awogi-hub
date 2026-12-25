// tasks.js: вкладка "Завдання" + блок на головній.
// Менеджер АЗС: створює (одному, кільком або всім), перевіряє, повертає, скасовує. Решта бачать і виконують свої.
window.HubTasks = (function () {
  const OWNER = "менеджер азс";
  const PR = { "звичайна": 0, "важлива": 1, "термінова": 2 };
  const ACTIVE = ["Нове", "На доопрацюванні"];
  const SCLS = { "Нове": "n", "На перевірці": "r", "Прийнято": "o", "На доопрацюванні": "b" };
  let root = null, list = [], users = null, view = "manage", filter = null, who = "", open = null;
  let formPhotos = [], donePhotos = [], busy = false;
  const cache = {};
  const q = id => root.querySelector("#" + id);
  const isMgr = () => window.ME && ME.role === OWNER;

  function css() {
    if (document.getElementById("tkCss")) return;
    const s = document.createElement("style"); s.id = "tkCss";
    s.textContent = `
.tk{background:var(--card);border:1px solid var(--line);border-radius:18px;margin-bottom:12px;box-shadow:var(--shadow);overflow:hidden}
.tk-top{padding:14px 16px;cursor:pointer}
.tk-title{font-weight:700;font-size:17px;overflow-wrap:anywhere}
.tk-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;font-size:13px;color:var(--mute)}
.tk-b{border-radius:99px;padding:2px 10px;font-size:12px;font-weight:700;border:1px solid var(--line);color:var(--mute)}
.tk-b.p1{color:var(--warn);border-color:var(--warn)}.tk-b.p2{color:var(--bad);border-color:var(--bad)}
.tk-b.sn{color:var(--brand);border-color:var(--brand)}.tk-b.sr{color:var(--warn);border-color:var(--warn)}
.tk-b.so{color:var(--ok);border-color:var(--ok)}.tk-b.sb{color:var(--bad);border-color:var(--bad)}
.tk-late{color:var(--bad);font-weight:700}
.tk-det{padding:0 16px 16px;border-top:1px solid var(--line)}
.tk-det h3{font-size:13px;color:var(--mute);margin:14px 0 4px;font-weight:600}
.tk-det p{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}
.tk-ph{display:flex;gap:8px;flex-wrap:wrap}
.tk-ph img{width:84px;height:84px;object-fit:cover;border-radius:12px;border:1px solid var(--line);background:var(--line);cursor:pointer}
.tk textarea,#tkBody textarea{width:100%;min-height:84px;padding:12px;font-size:16px;border:2px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font-family:inherit}
.tk-chips{display:flex;gap:8px;overflow-x:auto;margin-bottom:12px;scrollbar-width:none}
.tk-chip{flex:none;border:1px solid var(--line);background:var(--card);color:var(--mute);border-radius:99px;padding:9px 14px;font-weight:600}
.tk-chip.on{background:var(--tint);color:var(--brand);border-color:var(--brand)}
.tk-row{display:flex;gap:8px;margin-top:12px}
.tk-row .btn{flex:1}
.tk-view{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.92);display:flex;align-items:center;justify-content:center;padding:12px}
.tk-view img{max-width:100%;max-height:100%}
.tk-people label{display:flex;align-items:center;gap:10px;margin:0;padding:10px 0;border-top:1px solid var(--line);font-weight:500}
.tk-people input{width:22px;height:22px;flex:none;padding:0}
.tk-th{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.tk-th span{position:relative}
.tk-th img{width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid var(--line)}
.tk-th b{position:absolute;top:-6px;right:-6px;background:var(--bad);color:#fff;border-radius:50%;width:22px;height:22px;display:grid;place-items:center;font-size:13px;cursor:pointer}`;
    document.head.appendChild(s);
  }

  const fmt = s => { if (!s) return ""; const p = s.split("T"), d = p[0].split("-"); return d[2] + "." + d[1] + " " + p[1]; };
  const late = t => t.deadline && ACTIVE.indexOf(t.status) !== -1 && new Date(t.deadline) < new Date();
  const rank = t => ACTIVE.indexOf(t.status) !== -1 ? 0 : t.status === "На перевірці" ? 1 : 2;
  const sorter = (a, b) => rank(a) - rank(b) || PR[b.prio] - PR[a.prio] ||
    (a.deadline || "9").localeCompare(b.deadline || "9") || b.created.localeCompare(a.created);

  function flash(text, bad) { const m = q("tkMsg"); if (m) { m.textContent = text; m.style.color = bad ? "var(--warn)" : "var(--ok)"; } }

  function toJpeg(file) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Не вдалося прочитати фото")); };
      img.src = url;
    });
  }

  async function addFiles(files, arr, thumbsEl) {
    for (const f of Array.from(files)) {
      if (arr.length >= 3) { flash("Не більше 3 фото", true); break; }
      try { arr.push(await toJpeg(f)); } catch (e) { flash(e.message, true); }
    }
    thumbs(arr, thumbsEl);
  }
  function thumbs(arr, el) {
    el.innerHTML = arr.map((d, i) => `<span><img src="${d}"><b data-rm="${i}">×</b></span>`).join("");
  }

  /* ---------- каркас ---------- */
  function shell() {
    css();
    root.innerHTML = `<div id="tkBar"></div><div id="tkBody"></div><div class="err" id="tkMsg" role="status"></div>
      <div class="tk-view hidden" id="tkView"><img alt=""></div>`;
    root.addEventListener("click", onClick);
    root.addEventListener("change", onChange);
  }

  async function load() {
    try { list = await api("taskList"); } catch (e) { q("tkBody").innerHTML = '<div class="empty">' + esc(e.message) + "</div>"; return; }
    if (!filter) filter = isMgr() && list.some(t => t.status === "На перевірці") ? "review" : "active";
    render();
  }

  function render() {
    const bar = q("tkBar");
    bar.innerHTML = isMgr()
      ? `<div class="seg" style="margin-bottom:14px"><button class="btn sm alt${view === "manage" ? " on" : ""}" data-view="manage">Керування</button><button class="btn sm alt${view === "create" ? " on" : ""}" data-view="create">Нове завдання</button></div>`
      : "<h1>Мої завдання</h1>";
    if (isMgr() && view === "create") return renderCreate();
    renderList();
  }

  /* ---------- список ---------- */
  function renderList() {
    const cnt = f => list.filter(f).length;
    const F = {
      active: t => ACTIVE.indexOf(t.status) !== -1, review: t => t.status === "На перевірці",
      done: t => t.status === "Прийнято", all: () => true };
    const chips = [["active", "Активні"], ["review", "На перевірці"], ["done", "Прийняті"], ["all", "Усі"]]
      .map(([k, n]) => `<button class="tk-chip${filter === k ? " on" : ""}" data-filter="${k}">${n} (${cnt(F[k])})</button>`).join("");
    let sel = "";
    if (isMgr()) {
      const names = Array.from(new Set(list.map(t => t.who))).sort();
      sel = `<select id="tkWho" style="margin-bottom:12px"><option value="">Усі працівники</option>${names.map(n => `<option${n === who ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>`;
    }
    const shown = list.filter(F[filter]).filter(t => !who || t.who === who).sort(sorter);
    q("tkBody").innerHTML = `<div class="tk-chips">${chips}</div>${sel}` +
      (shown.length ? shown.map(card).join("") : '<div class="empty">Тут поки порожньо</div>');
    loadPhotos();
  }

  function card(t) {
    const p = t.prio === "звичайна" ? "" : `<span class="tk-b p${PR[t.prio]}">${esc(t.prio)}</span>`;
    return `<div class="tk" data-id="${esc(t.id)}"><div class="tk-top" data-open="${esc(t.id)}">
      <div class="tk-title">${esc(t.title)}</div>
      <div class="tk-meta">${p}<span class="tk-b s${SCLS[t.status] || ""}">${esc(t.status)}</span>
        ${t.deadline ? `<span class="${late(t) ? "tk-late" : ""}">до ${fmt(t.deadline)}${late(t) ? " · прострочено" : ""}</span>` : ""}
        ${isMgr() ? `<span>${esc(t.who)}</span>` : ""}</div></div>${open === t.id ? details(t) : ""}</div>`;
  }

  const phBox = (ids, tid) => ids.length ? `<div class="tk-ph">${ids.map(i => `<img data-pid="${esc(i)}" data-tid="${esc(tid)}" alt="">`).join("")}</div>` : "";

  function details(t) {
    let h = '<div class="tk-det">';
    if (t.desc) h += `<h3>Опис</h3><p>${esc(t.desc)}</p>`;
    if (t.taskPhotos.length) h += `<h3>Фото завдання</h3>${phBox(t.taskPhotos, t.id)}`;
    if (t.managerNote) h += `<h3>Коментар керівника${t.returned ? " (повернуто разів: " + t.returned + ")" : ""}</h3><p>${esc(t.managerNote)}</p>`;
    if (t.workerNote) h += `<h3>Коментар виконавця${t.doneAt ? " · " + fmt(t.doneAt) : ""}</h3><p>${esc(t.workerNote)}</p>`;
    if (t.resultPhotos.length) h += `<h3>Фото виконання</h3>${phBox(t.resultPhotos, t.id)}`;
    if (!isMgr() && ACTIVE.indexOf(t.status) !== -1) {
      h += `<h3>Виконання</h3><textarea id="tkNote" placeholder="Коментар (необов’язково)"></textarea>
        <input type="file" id="tkFiles" accept="image/*" multiple class="hidden"><div class="tk-th" id="tkDoneTh"></div>
        <div class="tk-row"><button class="btn sm alt" data-act="pick" style="flex:1">Додати фото</button>
        <button class="btn sm" data-act="done" style="flex:1">Виконано</button></div>`;
    }
    if (isMgr()) {
      if (t.status === "На перевірці") {
        h += `<h3>Перевірка</h3><textarea id="tkMNote" placeholder="Коментар (обов’язковий, якщо повертаєте)"></textarea>
          <div class="tk-row"><button class="btn sm alt" data-act="return">Повернути</button><button class="btn sm" data-act="accept">Прийняти</button></div>`;
      }
      if (t.status !== "Прийнято") h += '<div class="tk-row"><button class="btn sm alt" data-act="cancel" style="color:var(--bad)">Скасувати завдання</button></div>';
    }
    return h + "</div>";
  }

  async function loadPhotos() {
    for (const img of Array.from(root.querySelectorAll("img[data-pid]"))) {
      const pid = img.dataset.pid;
      if (!cache[pid]) { try { cache[pid] = (await api("taskPhoto", { id: img.dataset.tid, photo: pid })).data; } catch (e) { continue; } }
      img.src = cache[pid];
    }
  }

  /* ---------- створення ---------- */
  async function renderCreate() {
    if (!users) { try { users = await api("taskUsers"); } catch (e) { q("tkBody").innerHTML = '<div class="empty">' + esc(e.message) + "</div>"; return; } }
    formPhotos = [];
    q("tkBody").innerHTML = `<div class="card">
      <h2>Нове завдання</h2>
      <label for="tkT">Назва</label><input id="tkT" maxlength="200" autocomplete="off">
      <label for="tkD">Опис</label><textarea id="tkD" placeholder="Що потрібно зробити"></textarea>
      <label>Важливість</label>
      <div class="seg" id="tkPrio"><button class="btn sm alt on" data-prio="звичайна">Звичайна</button><button class="btn sm alt" data-prio="важлива">Важлива</button><button class="btn sm alt" data-prio="термінова">Термінова</button></div>
      <label for="tkDl">Дедлайн (необов’язково)</label><input id="tkDl" type="datetime-local">
      <div class="tk-chips" style="margin:8px 0 0"><button class="tk-chip" data-dl="0">Сьогодні 20:00</button><button class="tk-chip" data-dl="1">Завтра 20:00</button><button class="tk-chip" data-dl="x">Без дедлайну</button></div>
      <label>Кому</label>
      <div class="seg" id="tkMode"><button class="btn sm alt on" data-mode="all">Усім</button><button class="btn sm alt" data-mode="pick">Обрати</button></div>
      <div class="tk-people hidden" id="tkPeople" style="margin-top:8px">${users.map((u, i) => `<label><input type="checkbox" data-u="${i}">${esc(u.name)} <span class="mute">${esc(({ "оператор": "оператор", "адмін": "адмін" })[u.role] || u.role)}</span></label>`).join("")}</div>
      <label>Фото (до 3)</label>
      <input type="file" id="tkFiles" accept="image/*" multiple class="hidden"><div class="tk-th" id="tkFormTh"></div>
      <button class="btn sm alt" data-act="pickForm" style="margin-top:8px">Додати фото</button>
      <button class="btn" data-act="create" style="margin-top:20px">Створити завдання</button></div>`;
  }

  async function create() {
    const g = id => q(id).value.trim(), all = q("tkMode").querySelector(".on").dataset.mode === "all";
    const assignees = Array.from(root.querySelectorAll("[data-u]:checked")).map(c => users[c.dataset.u].name);
    if (!g("tkT")) return flash("Вкажіть назву завдання", true);
    if (!all && !assignees.length) return flash("Оберіть, кому призначити", true);
    await run(async () => {
      const r = await api("taskCreate", { title: g("tkT"), desc: g("tkD"), prio: q("tkPrio").querySelector(".on").dataset.prio,
        deadline: q("tkDl").value, all: all, assignees: assignees, photos: formPhotos });
      view = "manage"; filter = "active"; who = "";
      return "Завдання створено для: " + r.count;
    });
  }

  /* ---------- дії ---------- */
  async function run(job) {
    if (busy) return; busy = true;
    try { const text = await job(); await load(); flash(text, false); }
    catch (e) { flash(e.message, true); }
    busy = false;
  }

  function onClick(e) {
    const t = e.target;
    if (t.closest("#tkView")) { q("tkView").classList.add("hidden"); return; }
    if (t.matches(".tk-ph img") && t.src) { const v = q("tkView"); v.querySelector("img").src = t.src; v.classList.remove("hidden"); return; }
    if (t.dataset.rm !== undefined) { const th = t.closest(".tk-th"); (th.id === "tkFormTh" ? formPhotos : donePhotos).splice(Number(t.dataset.rm), 1); thumbs(th.id === "tkFormTh" ? formPhotos : donePhotos, th); return; }
    const b = t.closest("button, [data-open]"); if (!b) return;
    const d = b.dataset;
    if (d.view) { view = d.view; return render(); }
    if (d.filter) { filter = d.filter; return renderList(); }
    if (d.open) { open = open === d.open ? null : d.open; donePhotos = []; return renderList(); }
    if (d.prio) { b.parentNode.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); return; }
    if (d.mode) { b.parentNode.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); q("tkPeople").classList.toggle("hidden", d.mode === "all"); return; }
    if (d.dl !== undefined) {
      if (d.dl === "x") q("tkDl").value = "";
      else { const x = new Date(); x.setDate(x.getDate() + Number(d.dl)); const p = n => String(n).padStart(2, "0"); q("tkDl").value = x.getFullYear() + "-" + p(x.getMonth() + 1) + "-" + p(x.getDate()) + "T20:00"; }
      return;
    }
    const id = open;
    switch (d.act) {
      case "pick": case "pickForm": q("tkFiles").click(); break;
      case "create": create(); break;
      case "done": run(async () => { await api("taskDone", { id, note: q("tkNote").value, photos: donePhotos }); donePhotos = []; open = null; return "Завдання здано на перевірку"; }); break;
      case "accept": run(async () => { await api("taskReview", { id, decision: "accept", note: q("tkMNote").value }); open = null; return "Завдання прийнято"; }); break;
      case "return": run(async () => { await api("taskReview", { id, decision: "return", note: q("tkMNote").value }); open = null; return "Повернуто на доопрацювання"; }); break;
      case "cancel": if (confirm("Скасувати це завдання?")) run(async () => { await api("taskCancel", { id }); open = null; return "Завдання скасовано"; }); break;
    }
  }

  function onChange(e) {
    const t = e.target;
    if (t.id === "tkWho") { who = t.value; renderList(); }
    if (t.id === "tkFiles") {
      const th = q("tkFormTh") || q("tkDoneTh");
      addFiles(t.files, th.id === "tkFormTh" ? formPhotos : donePhotos, th); t.value = "";
    }
  }

  /* ---------- головна ---------- */
  async function home(el) {
    if (!el) return;
    css();
    const h2 = el.parentElement && el.parentElement.querySelector("h2");
    try {
      const l = await api("taskList"), mg = isMgr();
      const rows = (mg ? l.filter(t => t.status === "На перевірці") : l.filter(t => ACTIVE.indexOf(t.status) !== -1)).sort(sorter);
      if (h2) h2.textContent = mg ? "Завдання на перевірці" : "Мої завдання";
      el.innerHTML = (rows.length ? rows.slice(0, 5).map(t => `<div class="task" data-go style="cursor:pointer;flex-wrap:wrap">
          <span style="flex:1;min-width:0;overflow-wrap:anywhere">${esc(t.title)}</span>
          ${t.prio !== "звичайна" ? `<span class="tk-b p${PR[t.prio]}">${esc(t.prio)}</span>` : ""}
          ${mg ? `<span class="mute">${esc(t.who)}</span>` : t.deadline ? `<span class="mute${late(t) ? " tk-late" : ""}">до ${fmt(t.deadline)}</span>` : ""}</div>`).join("")
        : `<div class="mute">${mg ? "Немає завдань на перевірці" : "Активних завдань немає"}</div>`) +
        (rows.length > 5 ? `<div class="mute" style="margin-top:8px">і ще ${rows.length - 5}</div>` : "");
      el.querySelectorAll("[data-go]").forEach(n => { n.onclick = () => openTab("tasks"); });
    } catch (e) { el.innerHTML = '<div class="mute">' + esc(e.message) + "</div>"; }
  }

  return {
    mount(el) { if (root !== el) { root = el; shell(); view = "manage"; filter = null; who = ""; open = null; } load(); },
    reset() { root = null; list = []; users = null; filter = null; who = ""; open = null; for (const k in cache) delete cache[k]; },
    home: home,
    async openTask(id) {
      if (!root) return;
      view = "manage";
      filter = "all";
      who = "";
      open = String(id);
      await load();
      if (!list.some(t => String(t.id) === String(id))) { open = null; renderList(); }
    }
  };
})();
