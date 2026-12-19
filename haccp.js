```javascript
/* haccp.js — «Перевірка» → HACCP. Залежить від глобальних api(), esc() з index.html */
window.HubHaccp = (function () {
  "use strict";
  const DRAFT_KEY = "awogi_haccp_draft";
  const PAGE = 10;
  const MAX_PHOTOS = 10;
  const MAX_PHOTOS_PER_ITEM = 3;
  const MAX_PHOTO_DATA_CHARS = 280000;

  let detailPhotos = [];

  let host = null, box = null, st = null;
  let view = "list", openId = null, onlyBad = false, notice = "";
  let draft = null, page = 0;
  const openC = new Set();

  // ---------- стилі ----------
  function ensureCss() {
    if (document.getElementById("hx-css")) return;
    const s = document.createElement("style");
    s.id = "hx-css";
    s.textContent = `
.hx-top{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:12px}
.hx-audit{display:flex;width:100%;text-align:left;align-items:center;justify-content:space-between;gap:12px;padding:16px;border:1px solid var(--line);border-radius:18px;background:var(--card);color:var(--ink);box-shadow:var(--shadow);margin-bottom:10px}
.hx-audit b{font-size:17px}
.hx-pct{font-size:28px;font-weight:800;letter-spacing:-1px;white-space:nowrap}
.hx-pct.ok,.hx-sc.ok{color:var(--ok)}.hx-pct.warn{color:var(--warn)}.hx-pct.bad,.hx-sc.bad{color:var(--bad)}
.hx-nav{display:flex;gap:6px;overflow-x:auto;padding:4px 0 12px;scrollbar-width:none}
.hx-nav button{flex:none;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:9px 14px;font-weight:600}
.hx-nav button.full{border-color:var(--ok);color:var(--ok)}
.hx-nav button.on{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
.hx-item{border:1px solid var(--line);border-left:6px solid var(--line);border-radius:16px;background:var(--card);padding:14px;margin-bottom:12px}
.hx-item.set{border-left-color:var(--ok)}.hx-item.bad{border-left-color:var(--bad)}
.hx-title{font-weight:600;overflow-wrap:anywhere}
.hx-item details,.hx-row details{margin-top:6px;color:var(--mute);font-size:14px}
.hx-item summary,.hx-row summary{cursor:pointer;color:var(--brand);font-weight:600}
.hx-ctl{display:flex;align-items:center;gap:12px;margin-top:12px}
.hx-range{flex:1;min-width:0;height:36px;accent-color:var(--brand);opacity:.4}
.hx-range.set{opacity:1}
.hx-val{min-width:70px;text-align:right;font-weight:800;font-size:18px}
.hx-max{flex:none;border:1px solid var(--line);background:transparent;color:var(--mute);border-radius:10px;padding:6px 10px;font-size:13px;font-weight:600}
.hx-seg{display:flex;gap:8px;margin-top:12px}
.hx-seg button{flex:1;padding:14px;border-radius:12px;border:2px solid var(--line);background:var(--card);color:var(--ink);font-size:18px;font-weight:700}
.hx-seg button.on{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
.hx-cmlink{margin-top:10px;border:0;background:transparent;color:var(--brand);font-weight:600;padding:6px 0}
.hx-text{width:100%;margin-top:10px;padding:12px;font:inherit;font-size:16px;border:2px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);resize:vertical;min-height:64px}
.hx-lbl{margin-top:10px;font-size:13px;color:var(--mute)}
.hx-chip{border:1px solid var(--bad);background:transparent;color:var(--bad);border-radius:10px;padding:6px 10px;margin:3px;font-weight:700}
.hx-row{padding:12px 0 12px 12px;border-top:1px solid var(--line);border-left:5px solid var(--ok);margin-left:0}
.hx-row.bad{border-left-color:var(--bad)}
.hx-rt{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.hx-sc{font-weight:800;white-space:nowrap}
.hx-cmt{margin-top:6px;padding:8px 10px;border-radius:10px;background:var(--tint);overflow-wrap:anywhere}
.hx-banner{padding:12px 14px;border-radius:14px;margin:12px 0;border:1px solid var(--line);background:var(--card)}
.hx-banner.warn{border-color:var(--warn);color:var(--warn)}.hx-banner.ok{border-color:var(--ok);color:var(--ok)}
.hx-day{padding:10px 12px;font-size:16px;width:auto}
.hx-photo-btn{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;margin-left:7px;border:1px solid var(--line);border-radius:9px;background:transparent;color:var(--brand);font-size:16px;cursor:pointer;vertical-align:middle}
.hx-photo-count{font-size:12px;color:var(--mute);margin-left:4px}
.hx-photos,.hx-detail-photos{display:flex;gap:8px;flex-wrap:wrap;margin-top:9px}
.hx-photo{position:relative;width:66px;height:66px;border-radius:9px;overflow:hidden;border:1px solid var(--line)}
.hx-photo img{width:100%;height:100%;object-fit:cover;display:block}
.hx-photo-del{position:absolute;top:2px;right:2px;width:21px;height:21px;border:0;border-radius:50%;background:#b91c1c;color:#fff;font-size:15px;line-height:20px;padding:0}
.hx-detail-photos a{display:block;width:88px;height:88px}
.hx-detail-photos img{width:100%;height:100%;object-fit:cover;border-radius:10px;border:1px solid var(--line)}
.hx-photo-input{display:none}
`;
    document.head.appendChild(s);
  }

  // ---------- дрібниці ----------
  const fmtDay = d => { const p = String(d).split("-"); return p.length === 3 ? p[2] + "." + p[1] + "." + p[0] : String(d); };
  const num = v => (Math.round(v * 100) / 100).toString().replace(".", ",");
  const cls = p => p >= st.good ? "ok" : p >= st.warn ? "warn" : "bad";
  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "r" + Date.now() + Math.random().toString(16).slice(2);

  async function call(op, data) {
    const r = await api("haccp", Object.assign({ op: op }, data || {}));
    if (r && r.error) throw new Error(r.error);
    return r;
  }

  // Перше речення — заголовок, решта ховається в «Докладніше»
  function splitText(t) {
    const i = t.indexOf(". ");
    if (i > 0 && i < 200 && t.length > i + 2) return [t.slice(0, i + 1), t.slice(i + 2)];
    return [t, ""];
  }
  function titleHtml(it) {
    const [a, b] = splitText(it.text);
    return `<div class="hx-title">${it.n}. ${esc(a)}</div>` +
      (b ? `<details><summary>Докладніше</summary>${esc(b)}</details>` : "");
  }

  // ---------- чернетка (зберігається на телефоні) ----------
  function readDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY));
      if (d && Array.isArray(d.scores) && d.scores.length === st.items.length && Array.isArray(d.comments)) {
        if (!Array.isArray(d.photos)) d.photos = [];
        return d;
      }
    } catch (e) {}
    return null;
  }
  function saveDraft() { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch (e) {} }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} draft = null; }
  function newDraft() {
    draft = { rid: uid(), day: st.today, scores: st.items.map(() => null), comments: st.items.map(() => ""), photos: [] };
    saveDraft();
  }
  const doneCount = () => draft.scores.filter(v => v !== null).length;
  function pageFull(p) {
    for (let i = p * PAGE; i < Math.min(st.items.length, (p + 1) * PAGE); i++) if (draft.scores[i] === null) return false;
    return true;
  }

  // ---------- життєвий цикл ----------
  function mount(el) {
    host = el;
    ensureCss();
    host.innerHTML = '<div class="hx"></div>';
    box = host.firstChild;
    box.addEventListener("click", onClick);
    box.addEventListener("input", onInput);
    box.addEventListener("change", onChange);
    box.addEventListener("pointerup", onPointerUp);
    view = "list"; openId = null; notice = ""; onlyBad = false;
    box.innerHTML = '<div class="empty">Завантаження…</div>';
    load();
  }

  async function load() {
    try { st = await call("load"); if (box) render(); }
    catch (e) {
      if (!box) return;
      box.innerHTML = `<div class="empty">${esc(e.message)}<br><br><button class="btn sm alt" data-act="retry">Спробувати ще</button></div>`;
    }
  }

  function reset() { host = null; box = null; st = null; draft = null; detailPhotos = []; view = "list"; openId = null; notice = ""; openC.clear(); }

  function render() {
    if (!box || !st) return;
    if (view === "form") renderForm();
    else if (view === "detail") renderDetail();
    else renderList();
    if (view !== "form") window.scrollTo(0, 0);
  }

  // ---------- список перевірок ----------
  function renderList() {
    let h = `<h1>HACCP</h1>`;
    if (st.canCreate) {
      const d = readDraft();
      if (d) {
        const done = d.scores.filter(v => v !== null).length;
        h += `<div class="card" style="margin-bottom:14px"><h2>Незавершена перевірка</h2>
          <p class="mute" style="margin-top:0">${fmtDay(d.day)} · заповнено ${done} з ${st.items.length}</p>
          <button class="btn" data-act="continue">Продовжити</button>
          <button class="btn alt" data-act="newdraft" style="margin-top:10px">Видалити чернетку й почати заново</button></div>`;
      } else {
        h += `<button class="btn" data-act="start" style="margin-bottom:16px">Нова перевірка</button>`;
      }
    }
    if (!st.audits.length) h += `<div class="empty">Перевірок поки немає</div>`;
    st.audits.forEach(a => {
      const bad = a.items.filter(it => it.s < it.m).length;
      h += `<button class="hx-audit" data-id="${esc(a.id)}">
        <span><b>${fmtDay(a.day)}</b><br><span class="mute">${esc(a.by)} · зауважень: ${bad}</span></span>
        <span class="hx-pct ${cls(a.percent)}">${num(a.percent)}%</span></button>`;
    });
    box.innerHTML = h;
  }

  // ---------- картка результату ----------
  function renderDetail() {
    const a = st.audits.find(x => x.id === openId);
    if (!a) { view = "list"; return renderList(); }
    const bad = a.items.filter(it => it.s < it.m).length;
    let h = `<button class="out" data-act="back" style="margin-bottom:12px;min-height:46px">← Усі перевірки</button>
      <div class="card"><div class="hx-top" style="margin-bottom:6px">
        <div><h2 style="margin:0">Аудит HACCP · ${fmtDay(a.day)}</h2>
        <div class="mute">${esc(a.station)} · аудитор ${esc(a.by)}</div></div>
        <div class="hx-pct ${cls(a.percent)}">${num(a.percent)}%</div></div>
        <div class="mute">${a.score} з ${a.max} балів · зауважень: ${bad}</div></div>`;
    if (notice) h += `<div class="hx-banner ${/^✅/.test(notice) ? "ok" : "warn"}">${esc(notice)}</div>`;
    if (st.canCreate && a.telegram !== "так") {
      h += `<div class="hx-banner warn">Звіт не надіслано в Telegram${a.errors ? ": " + esc(a.errors) : ""}
        <br><button class="btn sm" data-act="resend" style="margin-top:10px">Надіслати ще раз</button></div>`;
    }
    h += `<div class="seg" style="margin:14px 0 4px">
      <button class="btn alt sm ${onlyBad ? "" : "on"}" data-act="filter" data-v="all">Усі пункти</button>
      <button class="btn alt sm ${onlyBad ? "on" : ""}" data-act="filter" data-v="bad">Тільки зауваження</button></div>
      <div class="card" style="margin-top:10px;padding-top:6px">`;
    let shown = 0;
    a.items.forEach((it, i) => {
      const isBad = it.s < it.m;
      if (onlyBad && !isBad && !it.c) return;
      shown++;
      const cfg = st.items[i];
      const photos = detailPhotos.filter(p => p.itemIndex === i);
      h += `<div class="hx-row ${isBad ? "bad" : ""}"><div class="hx-rt"><div>${titleHtml(cfg)}</div>
        <b class="hx-sc ${isBad ? "bad" : "ok"}">${it.s} / ${it.m}</b></div>
        ${it.c ? `<div class="hx-cmt">${esc(it.c)}</div>` : ""}
        ${photos.length ? `<div class="hx-detail-photos">${photos.map(p => `<a href="${esc(p.data)}" target="_blank" rel="noopener"><img src="${esc(p.data)}" alt="Фото пункту ${i + 1}"></a>`).join("")}</div>` : ""}</div>`;
    });
    if (!shown) h += `<div class="mute" style="padding:12px 0">Зауважень немає</div>`;
    h += `</div>`;
    box.innerHTML = h;
  }

  // ---------- форма перевірки ----------
  function renderForm() {
    const n = st.items.length, pages = Math.ceil(n / PAGE);
    const done = doneCount();
    let h = `<div class="hx-top">
        <button class="out" data-act="exit" style="min-height:46px">← Чернетка збережена</button>
        <input class="hx-day" id="hx-day" type="date" value="${esc(draft.day)}" max="${esc(st.today)}" aria-label="Дата перевірки">
      </div>
      <div class="mute" style="display:flex;justify-content:space-between"><b id="hx-count" style="color:var(--ink)">${done} / ${n}</b><span>оцінено пунктів</span></div>
      <div class="bar"><i id="hx-bar" style="width:${Math.round(done / n * 100)}%"></i></div>
      <nav class="hx-nav" id="hx-nav" style="margin-top:6px">`;
    for (let p = 0; p < pages; p++) {
      h += `<button data-pg="${p}" class="${p === page ? "on" : ""} ${pageFull(p) ? "full" : ""}">${p * PAGE + 1}–${Math.min(n, (p + 1) * PAGE)}</button>`;
    }
    h += `<button data-pg="${pages}" class="${page === pages ? "on" : ""}">Підсумок</button></nav>`;

    if (page >= pages) h += summaryHtml();
    else {
      for (let i = page * PAGE; i < Math.min(n, (page + 1) * PAGE); i++) h += cardHtml(i);
      h += `<button class="btn" data-pg="${page + 1}">${page + 1 >= pages ? "До підсумку" : "Далі"}</button>`;
    }
    h += `<input class="hx-photo-input" id="hx-photo-input" type="file" accept="image/*" multiple>`;
    box.innerHTML = h;
  }

  function cardHtml(i) {
    const it = st.items[i], s = draft.scores[i], c = draft.comments[i];
    const set = s !== null, bad = set && s < it.max;
    const showC = it.kind === "text" || bad || openC.has(i) || c !== "";
    const photos = (draft.photos || []).filter(p => p.itemIndex === i);
    let ctl;
    if (it.max === 1) {
      ctl = `<div class="hx-seg"><button data-act="pick" data-v="0" class="${set && s === 0 ? "on" : ""}">0</button>
        <button data-act="pick" data-v="1" class="${set && s === 1 ? "on" : ""}">1</button></div>`;
    } else {
      ctl = `<div class="hx-ctl"><input class="hx-range ${set ? "set" : ""}" type="range" min="0" max="${it.max}" step="1" value="${set ? s : 0}" aria-label="Оцінка пункту ${it.n}">
        <span class="hx-val">${set ? s : "—"} / ${it.max}</span>
        <button class="hx-max" data-act="max">макс</button></div>`;
    }
    const photoHtml = photos.map(p => `<div class="hx-photo">
      <img src="${esc(p.data)}" alt="Фото пункту ${it.n}">
      <button class="hx-photo-del" data-act="remove-photo" data-photo="${esc(p.id)}" aria-label="Видалити фото">×</button>
    </div>`).join("");
    const photoLimit = photos.length >= MAX_PHOTOS_PER_ITEM || (draft.photos || []).length >= MAX_PHOTOS;
    return `<div class="hx-item ${set ? "set" : ""} ${bad ? "bad" : ""}" data-i="${i}">
      <div>${titleHtml(it)}<button class="hx-photo-btn" data-act="photo" title="Додати фото" aria-label="Додати фото" ${photoLimit ? "disabled" : ""}>📷</button>
      <span class="hx-photo-count">${photos.length ? photos.length + "/" + MAX_PHOTOS_PER_ITEM : ""}</span></div>
      ${photoHtml ? `<div class="hx-photos">${photoHtml}</div>` : ""}
      ${ctl}
      <button class="hx-cmlink ${showC ? "hidden" : ""}" data-act="cm">＋ Коментар</button>
      <div class="hx-cm ${showC ? "" : "hidden"}">
        ${it.kind === "text" ? `<div class="hx-lbl">Відповідь</div>` : `<div class="hx-lbl">Опис проблеми (необов’язково)</div>`}
        <textarea class="hx-text" rows="2" maxlength="600">${esc(c)}</textarea></div></div>`;
  }
  function totals() {
    let s = 0, m = 0, bad = 0;
    st.items.forEach((it, i) => {
      const v = draft.scores[i];
      if (v === null) return;
      s += v; m += it.max;
      if (v < it.max) bad++;
    });
    return { s, m, bad };
  }

  function summaryHtml() {
    const miss = [];
    draft.scores.forEach((v, i) => { if (v === null) miss.push(i); });
    const t = totals();
    const pct = t.m ? Math.round(t.s / t.m * 10000) / 100 : 0;
    let h = `<div class="card"><h2>Підсумок · ${fmtDay(draft.day)}</h2>`;
    if (miss.length) {
      h += `<p class="mute" style="margin-top:0">Ще не оцінено: ${miss.length}. Натисніть номер, щоб перейти.</p>
        <div>${miss.map(i => `<button class="hx-chip" data-act="jump" data-i="${i}">${i + 1}</button>`).join("")}</div>`;
    } else {
      h += `<div class="hx-pct ${cls(pct)}">${num(pct)}%</div>
        <div class="mute">${t.s} з ${t.m} балів · зауважень: ${t.bad}</div>`;
    }
    h += `<div class="err" id="hx-err" role="alert" style="margin-top:14px"></div>
      <button class="btn" data-act="submit" ${miss.length ? "disabled" : ""}>Надіслати перевірку</button></div>`;
    return h;
  }

  // ---------- точкове оновлення (щоб не збивати повзунок) ----------
  function setScore(i, v) {
    draft.scores[i] = v;
    saveDraft();
    syncCard(i);
    syncProgress();
  }

  function syncCard(i) {
    const card = box.querySelector(`.hx-item[data-i="${i}"]`);
    if (!card) return;
    const it = st.items[i], s = draft.scores[i];
    const set = s !== null, bad = set && s < it.max;
    card.classList.toggle("set", set);
    card.classList.toggle("bad", bad);
    const rg = card.querySelector(".hx-range");
    if (rg) { rg.classList.toggle("set", set); if (set) rg.value = s; }
    const val = card.querySelector(".hx-val");
    if (val) val.textContent = (set ? s : "—") + " / " + it.max;
    card.querySelectorAll(".hx-seg button").forEach(b => b.classList.toggle("on", set && Number(b.dataset.v) === s));
    const show = it.kind === "text" || bad || openC.has(i) || draft.comments[i] !== "";
    card.querySelector(".hx-cm").classList.toggle("hidden", !show);
    card.querySelector(".hx-cmlink").classList.toggle("hidden", show);
  }

  function syncProgress() {
    const n = st.items.length, done = doneCount();
    const c = box.querySelector("#hx-count"), b = box.querySelector("#hx-bar");
    if (c) c.textContent = done + " / " + n;
    if (b) b.style.width = Math.round(done / n * 100) + "%";
    box.querySelectorAll("#hx-nav button[data-pg]").forEach(btn => {
      const p = Number(btn.dataset.pg);
      if (p * PAGE < n) btn.classList.toggle("full", pageFull(p));
    });
  }

  // ---------- події ----------
  const itemIdx = el => { const c = el.closest("[data-i]"); return c ? Number(c.dataset.i) : -1; };

  function onInput(e) {
    const t = e.target;
    if (view !== "form" || !draft) return;
    const i = itemIdx(t);
    if (t.classList.contains("hx-range") && i >= 0) setScore(i, Number(t.value));
    else if (t.classList.contains("hx-text") && i >= 0) { draft.comments[i] = t.value; saveDraft(); }
  }

  // Торкання повзунка без руху (наприклад, лишити 0) теж рахується як оцінка
  function onPointerUp(e) {
    const t = e.target;
    if (view !== "form" || !draft || !t.classList || !t.classList.contains("hx-range")) return;
    const i = itemIdx(t);
    if (i >= 0) setScore(i, Number(t.value));
  }

  function onChange(e) {
    if (e.target.id === "hx-photo-input") {
      handlePhotoInput(e.target);
      return;
    }
    if (view === "form" && draft && e.target.id === "hx-day" && e.target.value) {
      draft.day = e.target.value;
      saveDraft();
    }
  }

  function compressPhoto(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Не вдалося прочитати фото"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Не вдалося відкрити фото. Спробуйте JPEG або PNG."));
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const maxSide = 1100;
          const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) return reject(new Error("Не вдалося обробити фото"));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          let data = canvas.toDataURL("image/jpeg", 0.68);
          if (data.length > MAX_PHOTO_DATA_CHARS) data = canvas.toDataURL("image/jpeg", 0.48);
          if (data.length > MAX_PHOTO_DATA_CHARS) {
            const smaller = document.createElement("canvas");
            smaller.width = Math.max(1, Math.round(canvas.width * 0.75));
            smaller.height = Math.max(1, Math.round(canvas.height * 0.75));
            smaller.getContext("2d").drawImage(canvas, 0, 0, smaller.width, smaller.height);
            data = smaller.toDataURL("image/jpeg", 0.45);
          }
          if (data.length > MAX_PHOTO_DATA_CHARS) return reject(new Error("Фото завелике після стиснення. Спробуйте менше фото."));
          resolve(data);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handlePhotoInput(input) {
    const i = Number(input.dataset.i);
    const files = Array.from(input.files || []);
    input.value = "";
    if (!Number.isInteger(i) || i < 0 || !files.length || !draft) return;
    const current = (draft.photos || []).filter(p => p.itemIndex === i).length;
    const total = (draft.photos || []).length;
    const allowed = Math.min(files.length, MAX_PHOTOS_PER_ITEM - current, MAX_PHOTOS - total);
    if (allowed <= 0) {
      alert(current >= MAX_PHOTOS_PER_ITEM ? "Для одного пункту можна додати не більше 3 фото." : "До перевірки можна додати не більше 10 фото.");
      return;
    }
    try {
      for (const file of files.slice(0, allowed)) {
        if (!file.type || !file.type.startsWith("image/")) continue;
        const data = await compressPhoto(file);
        draft.photos.push({ id: uid(), itemIndex: i, name: file.name || "photo.jpg", mimeType: "image/jpeg", data: data });
        saveDraft();
      }
      renderForm();
    } catch (e) {
      alert("Не вдалося додати фото: " + e.message);
    }
  }

  async function loadDetailPhotos(id) {
    try {
      const r = await call("photos", { id: id });
      if (openId !== id || view !== "detail") return;
      detailPhotos = r.photos || [];
      render();
    } catch (e) {
      if (openId === id && view === "detail") {
        notice = "Не вдалося завантажити фотографії: " + e.message;
        render();
      }
    }
  }

  async function onClick(e) {
    const t = e.target.closest("[data-act],[data-id],[data-pg]");
    if (!t || !box.contains(t)) return;

    if (t.dataset.id) {
      openId = t.dataset.id;
      view = "detail";
      onlyBad = false;
      detailPhotos = [];
      render();
      loadDetailPhotos(openId);
      return;
    }

    if (t.dataset.pg !== undefined && !t.dataset.act) {
      page = Number(t.dataset.pg); render(); window.scrollTo(0, 0); return;
    }

    const act = t.dataset.act;
    if (act === "photo") {
      const i = itemIdx(t);
      const input = box.querySelector("#hx-photo-input");
      if (i >= 0 && input) { input.dataset.i = String(i); input.click(); }
      return;
    }
    if (act === "remove-photo") {
      const id = t.dataset.photo;
      draft.photos = (draft.photos || []).filter(p => p.id !== id);
      saveDraft();
      renderForm();
      return;
    }
    if (act === "retry") { box.innerHTML = '<div class="empty">Завантаження…</div>'; load(); }
    else if (act === "back") { view = "list"; openId = null; notice = ""; render(); }
    else if (act === "filter") { onlyBad = t.dataset.v === "bad"; render(); }
    else if (act === "start" || act === "newdraft") { newDraft(); page = 0; openC.clear(); view = "form"; render(); }
    else if (act === "continue") { draft = readDraft() || (newDraft(), draft); page = 0; openC.clear(); view = "form"; render(); }
    else if (act === "exit") { draft = null; view = "list"; render(); }
    else if (act === "pick") { const i = itemIdx(t); if (i >= 0) setScore(i, Number(t.dataset.v)); }
    else if (act === "max") { const i = itemIdx(t); if (i >= 0) setScore(i, st.items[i].max); }
    else if (act === "cm") {
      const i = itemIdx(t);
      if (i >= 0) { openC.add(i); syncCard(i); const ta = box.querySelector(`.hx-item[data-i="${i}"] .hx-text`); if (ta) ta.focus(); }
    }
    else if (act === "jump") { page = Math.floor(Number(t.dataset.i) / PAGE); render(); window.scrollTo(0, 0); }
    else if (act === "submit") await submit(t);
    else if (act === "resend") await resend(t);
  }

  async function submit(btn) {
    const err = box.querySelector("#hx-err");
    err.textContent = "";
    btn.disabled = true; btn.textContent = "Надсилаю…";
    try {
      const r = await call("submit", { rid: draft.rid, day: draft.day, scores: draft.scores, comments: draft.comments, photos: draft.photos || [] });
      clearDraft();
      st = await call("load");
      openId = r.audit.id;
      detailPhotos = [];
      notice = r.status && r.status.telegram && r.status.pdf && r.status.photos !== false
        ? "✅ Перевірку збережено, звіт і фото надіслано в Telegram."
        : "Перевірку збережено, але не все вдалося надіслати в Telegram" + (r.errors && r.errors.length ? ": " + r.errors.join("; ") : "") + ".";
      view = "detail"; render();
      loadDetailPhotos(openId);
    } catch (e) {
      err.textContent = e.message;
      btn.disabled = false; btn.textContent = "Надіслати перевірку";
    }
  }

  async function resend(btn) {
    btn.disabled = true; btn.textContent = "Надсилаю…";
    try {
      const r = await call("resend", { id: openId });
      st = await call("load");
      notice = r.sent ? "✅ Звіт і фото надіслано в Telegram." : "Не вдалося надіслати все: " + (r.errors || []).join("; ");
    } catch (e) { notice = e.message; }
    render();
  }

  return { mount: mount, reset: reset };
})();
