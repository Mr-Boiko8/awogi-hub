
// version.js — інформація про версію Awogi HUB
const HubVersion = (() => {
  // ==========================================
  // НАЛАШТУВАННЯ ЗАСТОСУНКУ
  // ==========================================
  const CONFIG = {
    developer: "Роман Бойко",

    // Технічна адреса проєкту для автоматичного визначення версії
    owner: "mr-boiko8",
    repository: "awogi-hub",

    // Параметри відображення
    timezone: "Europe/Kyiv",
    versionLength: 7,
    title: "Інформація про застосунок"
  };

  let lastInfo = null;
  let loading = false;

  function formatDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "Дата недоступна";
    }

    return new Intl.DateTimeFormat("uk-UA", {
      timeZone: CONFIG.timezone,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(date).replace(",", " о");
  }

  function render(root, info, status) {
    if (!root) return;

    const version = info
      ? "v" + info.sha.slice(0, CONFIG.versionLength)
      : "Недоступна";

    const updated = info
      ? formatDate(info.date)
      : "Не вдалося отримати дані";
    // Оновлюємо версію у верхній панелі
const headerVersion = document.querySelector("#appVer");
if (headerVersion) {
  headerVersion.textContent = info ? version : "";
}

// Оновлюємо дату на головній сторінці
document.querySelectorAll("#tab-home .date").forEach(el => {
  el.textContent = info ? "Оновлено " + updated : "";
});

    root.innerHTML = `
      <div class="card" style="margin-top:14px">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
          <div style="
            width:38px;height:38px;border-radius:12px;
            display:grid;place-items:center;
            background:var(--tint);color:var(--brand);
            font-size:20px">ⓘ</div>
          <div>
            <div style="font-weight:750">${CONFIG.title}</div>
            <div class="mute">Awogi HUB</div>
          </div>
        </div>

        <div style="
          display:flex;justify-content:space-between;gap:12px;
          padding:10px 0;border-top:1px solid var(--line)">
          <span class="mute">Версія застосунку</span>
          <b>${version}</b>
        </div>

        <div style="
          display:flex;justify-content:space-between;gap:12px;
          padding:10px 0;border-top:1px solid var(--line)">
          <span class="mute">Останнє оновлення</span>
          <b style="text-align:right">${updated}</b>
        </div>

        <div style="
          display:flex;justify-content:space-between;gap:12px;
          padding:10px 0;border-top:1px solid var(--line)">
          <span class="mute">Розробник</span>
          <b>${CONFIG.developer}</b>
        </div>

        <div class="mute" style="
          padding-top:10px;border-top:1px solid var(--line);
          font-size:12px">
          ${status || "Інформацію оновлено автоматично"}
        </div>
      </div>
    `;
  }

  async function load() {
    const url =
      `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repository}/commits?per_page=1`;

    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: {
        "Accept": "application/vnd.github+json"
      }
    });

    if (!response.ok) {
      throw new Error("Не вдалося отримати інформацію про версію");
    }

    const commits = await response.json();

    if (!Array.isArray(commits) || !commits.length) {
      throw new Error("Інформація про оновлення відсутня");
    }

    const commit = commits[0];
    const sha = commit.sha;
    const date =
      commit.commit?.committer?.date ||
      commit.commit?.author?.date;

    if (!sha || !date) {
      throw new Error("Некоректні дані версії");
    }

    return { sha, date };
  }

  async function mount(root) {
    if (!root) return;

    if (loading) {
      render(root, lastInfo, "Отримання інформації…");
      return;
    }

    loading = true;
    render(root, lastInfo, "Перевіряємо актуальну версію…");

    try {
      lastInfo = await load();
      render(root, lastInfo);
    } catch (error) {
      console.error("Awogi HUB version:", error);

      render(
        root,
        lastInfo,
        lastInfo
          ? "Не вдалося перевірити оновлення. Показано останні отримані дані."
          : "Інформація тимчасово недоступна. Перевірте з'єднання."
      );
    } finally {
      loading = false;
    }
  }

  return { mount };
})();
