// users.js: вкладка "Працівники" (лише для власника).
window.HubUsers = (function () {
  const ROLES = [["оператор", "Оператор"], ["адмін", "Адмін"], ["менеджер азс", "Менеджер АЗС"]];
  let root = null, list = [], notice = null;
  const q = id => root.querySelector("#" + id);

  async function load() {
    try { list = await api("usersList"); render(); }
    catch (e) { root.innerHTML = '<div class="empty">' + esc(e.message) + "</div>"; }
  }

  function roleSelect(cur, attrs) {
    return `<select ${attrs}>` + ROLES.map(r => `<option value="${r[0]}"${r[0] === cur ? " selected" : ""}>${r[1]}</option>`).join("") + "</select>";
  }

  function render() {
    const me = $("#uName").textContent;
    root.innerHTML = `
      <div class="card"><h2>Додати працівника</h2>
        <label for="nFio">ПІБ</label><input id="nFio" autocapitalize="words" placeholder="Прізвище Ім’я По батькові">
        <label for="nRole">Роль</label>${roleSelect("оператор", 'id="nRole"')}
        <label for="nPw">Пароль (від 6 символів)</label><input id="nPw" type="text" autocomplete="off">
        <button class="btn" id="nAdd" style="margin-top:16px">Додати</button>
      </div>
      <div id="uMsg" class="err" role="status"></div>
      <div class="grid">` + list.map((u, i) => `
        <div class="card" style="${u.active ? "" : "opacity:.6"}">
          <h2>${esc(u.name)}${u.name === me ? ' <span class="mute">(це ви)</span>' : ""}</h2>
          <label>Роль</label>${roleSelect(u.role, `data-role="${i}"${u.name === me ? " disabled" : ""}`)}
          <label>Новий пароль</label>
          <div style="display:flex;gap:8px"><input data-pw="${i}" type="text" autocomplete="off" placeholder="від 6 символів">
          <button class="btn sm" data-setpw="${i}">Змінити</button></div>
          ${u.name === me ? "" : `<button class="btn sm alt" data-tog="${i}" style="margin-top:14px">${u.active ? "Вимкнути доступ" : "Увімкнути доступ"}</button>`}
        </div>`).join("") + "</div>";
    if (notice) { flash(notice.text, notice.bad); notice = null; }
  }

  function flash(text, bad) {
    const m = q("uMsg"); m.textContent = text; m.style.color = bad ? "var(--warn)" : "var(--ok)";
  }

  async function run(job, okText) {
    try { await job(); notice = { text: okText, bad: false }; }
    catch (e) { notice = { text: e.message, bad: true }; }
    await load();
  }

  function onClick(e) {
    const b = e.target.closest("button"); if (!b) return;
    if (b.id === "nAdd") return run(() => api("userAdd", { fio: q("nFio").value, role: q("nRole").value, password: q("nPw").value }), "Працівника додано");
    if (b.dataset.setpw !== undefined) {
      const u = list[b.dataset.setpw];
      return run(() => api("userPass", { fio: u.name, password: q("uMsg").parentNode.querySelector(`[data-pw="${b.dataset.setpw}"]`).value }), "Пароль змінено, працівник вийде з акаунта на всіх пристроях");
    }
    if (b.dataset.tog !== undefined) {
      const u = list[b.dataset.tog];
      return run(() => api("userUpdate", { fio: u.name, active: !u.active }), u.active ? "Доступ вимкнено" : "Доступ увімкнено");
    }
  }

  function onChange(e) {
    const s = e.target;
    if (s.dataset && s.dataset.role !== undefined) {
      const u = list[s.dataset.role];
      run(() => api("userUpdate", { fio: u.name, role: s.value }), "Роль змінено");
    }
  }

  return {
    mount(el) {
      if (root !== el) { root = el; root.addEventListener("click", onClick); root.addEventListener("change", onChange); }
      load();
    },
    reset() { if (root) root.innerHTML = ""; list = []; }
  };
})();
