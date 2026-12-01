// reports.js: вкладка "Звіти". Дата, зміна, поля фактів у форматі повідомлення, "Надіслати".
window.HubReports = (function () {
  let root = null, st = null, shift = null, seq = 0, busy = false, notice = null;
  const q = id => root.querySelector("#" + id);
  const pad = n => String(n).padStart(2, "0");
  const todayISO = () => { const d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const defShift = () => new Date().getHours() >= 8 ? "08-00" : "00-08";

  function shell() {
    shift = defShift();
    root.innerHTML = `<div class="card"><h2>Звіт зміни</h2>
      <label for="rDate">Дата</label><input id="rDate" type="date" value="${todayISO()}">
      <label>Зміна</label>
      <div class="seg" id="rShift"><button class="btn sm alt" data-s="00-08">00-08</button><button class="btn sm alt" data-s="08-00">08-00</button></div>
      <div id="rBody" style="margin-top:16px"></div></div>`;
    q("rDate").addEventListener("change", load);
    q("rShift").addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return;
      shift = b.dataset.s; markShift(); load();
    });
    q("rBody").addEventListener("input", e => {
      const i = e.target;
      if (i.dataset.k) i.value = i.value.replace(i.dataset.dec ? /[^\d.,]/g : /\D/g, "");
    });
    q("rBody").addEventListener("click", e => { if (e.target.id === "rSend") send(false); });
    markShift();
  }

  function markShift() { root.querySelectorAll("#rShift button").forEach(b => b.classList.toggle("on", b.dataset.s === shift)); }

  function flash(text, bad) { const m = q("rMsg"); if (m) { m.textContent = text; m.style.color = bad ? "var(--warn)" : "var(--ok)"; } }

  async function load() {
    const my = ++seq, body = q("rBody");
    body.innerHTML = '<p class="mute">Завантаження…</p>';
    try {
      const r = await api("reportGet", { date: q("rDate").value, shift: shift });
      if (my !== seq) return;
      st = r; render();
    } catch (e) { if (my === seq) body.innerHTML = '<div class="empty">' + esc(e.message) + "</div>"; }
  }

  function row(label, key, value, dec) {
    return `<div class="frow"><span>${label}</span><input data-k="${key}"${dec ? ' data-dec="1"' : ""} inputmode="${dec ? "decimal" : "numeric"}" autocomplete="off" placeholder="0" value="${esc(value)}"></div>`;
  }

  function render() {
    const ex = st.existing, v = k => ex && ex.values[k] !== undefined ? ex.values[k] : "";
    let h = "";
    if (!st.rowFound) h += '<p class="err">У таблиці звітів немає рядка з цією датою й зміною. Зверніться до менеджера.</p>';
    if (st.plansError) h += '<p class="err">План недоступний: ' + esc(st.plansError) + "</p>";
    else if (!st.plansFound) h += '<p class="mute">Плану на цю дату в таблиці немає.</p>';
    if (ex) h += `<p class="mute">Звіт уже внесено (${esc(ex.operator)}). Можна виправити й надіслати знову.</p>`;
    h += st.fields.map(f => row(`${esc(f.label)} - план ${f.plan === null ? "—" : esc(f.plan)} / факт`, f.key, v(f.key))).join("");
    h += st.fuel.map(f => row(esc(f.label), f.key, "")).join("");
    h += st.extras.map(f => row(esc(f.label), f.key, v(f.key), true)).join("");
    h += `<div class="err" id="rMsg" role="status"></div><button class="btn" id="rSend"${st.rowFound ? "" : " disabled"}>Надіслати звіт</button>`;
    q("rBody").innerHTML = h;
    if (notice) { flash(notice.text, notice.bad); notice = null; }
  }

  async function send(confirmed) {
    if (busy) return;
    const facts = {}; let bad = false;
    root.querySelectorAll("[data-k]").forEach(i => {
      const v = i.value.trim().replace(",", ".");
      const ok = v !== "" && isFinite(Number(v));
      i.style.borderColor = ok ? "" : "var(--warn)";
      if (ok) facts[i.dataset.k] = v; else bad = true;
    });
    if (bad) return flash("Заповніть усі поля числами. Якщо немає, введіть 0", true);
    if (st.existing && !confirmed && !confirm("Звіт за цю зміну вже внесено (" + st.existing.operator + "). Замінити?")) return;

    busy = true; const btn = q("rSend"); btn.disabled = true; btn.textContent = "Надсилаю…";
    try {
      const r = await api("reportSave", { date: q("rDate").value, shift: shift, facts: facts, replace: !!st.existing || confirmed });
      if (r.alreadyExists) {
        busy = false;
        if (confirm("Звіт за цю зміну щойно внесено (" + r.operator + "). Замінити?")) return send(true);
        btn.disabled = false; btn.textContent = "Надіслати звіт"; return;
      }
      notice = { bad: false, text: "Звіт внесено в таблицю" + (r.telegram === "ok" ? " і надіслано в групу" : r.telegram === "skipped" ? "" : ". У групу не надіслано: " + r.telegram) };
      busy = false; await load(); return;
    } catch (e) { flash(e.message, true); }
    busy = false; btn.disabled = false; btn.textContent = "Надіслати звіт";
  }

  return {
    mount(el) { if (root !== el) { root = el; shell(); } load(); },
    reset() { root = null; st = null; seq++; }
  };
})();
