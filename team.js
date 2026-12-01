// team.js — вкладка «Команда» та блок «Хто на зміні» на головній
const HubTeam = (() => {
  let data = null;
  let failed = "";
  let photos = {};
  let asked = {};      // фото, які вже запитували
  let version = 0;     // змінюється після виходу, щоб старі відповіді не показувались
  let tabEl = null;
  let homeEl = null;

  function isNow(p) {
    const hour = new Date().getHours();
    return p.start !== null && hour >= p.start && hour < p.end;
  }

  function avatar(p) {
    if (photos[p.photoId]) return `<img class="ava" src="${esc(photos[p.photoId])}" alt="">`;
    const initials = p.name.split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join("");
    return `<span class="ava">${esc(initials)}</span>`;
  }

  function person(p) {
    return `<div class="person${isNow(p) ? " now" : ""}">
      ${avatar(p)}
      <div class="info">
        <b>${esc(p.name)}</b>
        <span class="mute">${esc(p.position)}</span>
        <span class="hours">${esc(p.hours)}</span>
        ${isNow(p) ? '<span class="badge">Зараз на зміні</span>' : ""}
      </div>
    </div>`;
  }

  function body() {
    if (!data) return `<div class="mute">${esc(failed || "Завантаження…")}</div>`;
    const note = failed ? `<div class="err">Не вдалося оновити: ${esc(failed)}</div>` : "";
    if (data.warning) return note + `<div class="mute">${esc(data.warning)}</div>`;
    if (!data.people.length) return note + '<div class="mute">На сьогодні змін у графіку немає.</div>';
    return note + `<div class="people">${data.people.map(person).join("")}</div>`;
  }

  function render() {
    const date = data ? data.date : "";
    if (homeEl) {
      homeEl.innerHTML = `<div class="card team-home"><h2>Хто на зміні <span class="mute">${esc(date)}</span></h2>${body()}</div>`;
    }
    if (tabEl) {
      tabEl.innerHTML = `<div class="team-head">
          <div><h1>Команда</h1><p class="date">Сьогодні на зміні ${esc(date)}</p></div>
          <button class="btn alt sm" id="teamRefresh">Оновити</button>
        </div><div class="team-tab">${body()}</div>`;
      tabEl.querySelector("#teamRefresh").onclick = refresh;
    }
  }

  async function loadPhotos(started) {
    const missing = data.people.filter(p => p.photoId && !asked[p.photoId]);
    if (!missing.length) return;
    missing.forEach(p => { asked[p.photoId] = true; });
    try {
      const result = await api("teamPhotos");
      if (started !== version) return;
      Object.assign(photos, result);
      render();
    } catch (e) {
      if (started === version) missing.forEach(p => { delete asked[p.photoId]; });
    }
  }

  async function refresh() {
    const started = version;
    try {
      const result = await api("team");
      if (started !== version) return;
      data = result;
      failed = "";
    } catch (e) {
      if (started !== version) return;
      failed = e.name === "TypeError" ? "немає зв’язку із сервером" : e.message;
    }
    render();
    if (data) loadPhotos(started);
  }

  // Планшет увімкнений постійно: оновлюємо кожні 5 хвилин і після повернення
  function auto() {
    const visible = el => el && el.offsetParent !== null;
    if (!document.hidden && (visible(homeEl) || visible(tabEl))) refresh();
  }
  setInterval(auto, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", auto);

  return {
    mount(el) { tabEl = el; render(); refresh(); },
    home(el) { homeEl = el; render(); refresh(); },
    reset() {
      version++;
      data = null; failed = ""; photos = {}; asked = {};
      if (tabEl) tabEl.innerHTML = "";
      if (homeEl) homeEl.innerHTML = "";
      tabEl = homeEl = null;
    }
  };
})();
