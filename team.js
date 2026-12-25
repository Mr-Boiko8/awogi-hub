// team.js — вкладка «Команда», картка працівника та «Хто на зміні» на головній
const HubTeam = (() => {
  const VERSION = 4;
  const MONTHS = ["Січень","Лютий","Березень","Квітень","Травень","Червень","Липень","Серпень","Вересень","Жовтень","Листопад","Грудень"];
  const WEEK = ["Пн","Вт","Ср","Чт","Пт","Сб","Нд"];

  let data = null;
  let failed = "";
  let photos = {};     // малі фото: id файлу → картинка
  let big = {};        // великі фото: ПІБ → картинка
  let asked = {};      // малі фото, які вже запитували
  let version = 0;     // змінюється після виходу, щоб старі відповіді не показувались
  let tabEl = null;
  let homeEl = null;
  let view = "people"; // "people" або "month"
  let picked = 0;      // вибраний день у графіку
  let opened = null;   // відкрита картка працівника

  const style = document.createElement("style");
  style.textContent = `
    button.person{width:100%;text-align:left;color:var(--ink);font:inherit;cursor:pointer}
    .tm-switch{display:flex;gap:8px;margin-bottom:14px}
    .tm-switch button{flex:1;min-height:48px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);font-weight:700}
    .tm-switch button.on{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
    .tm-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}
    .tm-week{text-align:center;font-size:12px;font-weight:700;color:var(--mute)}
    .tm-day{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:58px;padding:4px 1px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit;line-height:1.2}
    .tm-day b{font-size:15px}
    .tm-day small{font-size:11px;white-space:nowrap}
    .tm-day.today{border:3px solid var(--brand)}
    button.tm-day.on{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
    .tm-shift{background:rgba(31,160,90,.16);border-color:var(--ok)}
    .tm-vacation{background:rgba(222,140,30,.18);border-color:var(--warn)}
    .tm-sick{background:rgba(210,60,45,.18);border-color:var(--bad)}
    .tm-off{color:var(--mute)}
    .tm-unknown{border-style:dashed;border-color:var(--warn)}
    .tm-legend{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;font-size:13px}
    .tm-legend span{border:1px solid var(--line);border-radius:8px;padding:3px 9px}
    .tm-title{margin:22px 0 10px;font-size:18px}
    .tm-away{margin-top:12px}
    .tm-sub{margin:16px 0 8px;font-size:15px}
    .tm-overlay{position:fixed;inset:0;z-index:40;background:rgba(0,0,0,.6);overflow:auto;-webkit-overflow-scrolling:touch;padding:16px;padding-top:max(16px,env(safe-area-inset-top))}
    .tm-sheet{max-width:640px;margin:0 auto;background:var(--bg);color:var(--ink);border-radius:20px;padding:16px}
    .tm-close{position:sticky;top:0;z-index:1;display:block;margin:0 0 10px auto;min-height:46px;padding:10px 18px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);font-weight:700}
    .tm-photo{display:block;margin:0 auto;max-width:100%;max-height:52vh;width:min(360px,100%);object-fit:contain;border-radius:18px}
    .tm-initials{width:180px;height:180px;margin:0 auto;border-radius:50%;display:grid;place-items:center;background:var(--line);font-size:58px;font-weight:800}
    .tm-name{text-align:center;font-size:24px;margin:14px 0}
    .tm-row{display:flex;justify-content:space-between;gap:14px;padding:10px 0;border-top:1px solid var(--line)}
    .tm-row:first-child{border-top:0}
    .tm-row b{text-align:right}
  `;
  document.head.appendChild(style);

  const pad = n => String(n).padStart(2, "0");
    // ---------- День народження ----------

  function birthdayInfo(value) {
    if (!value) return null;

    const match = String(value).match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (!match) return null;

    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (year < 1900 || year > today.getFullYear() ||
        month < 1 || month > 12 ||
        day < 1 || day > new Date(year, month, 0).getDate()) {
      return null;
    }

    let age = today.getFullYear() - year;
    const birthdayThisYear = new Date(today.getFullYear(), month - 1, day);

    if (today < birthdayThisYear) age--;

    let nextBirthday = new Date(today.getFullYear(), month - 1, day);
    if (nextBirthday < today) {
      nextBirthday = new Date(today.getFullYear() + 1, month - 1, day);
    }

    const daysLeft = Math.round((nextBirthday - today) / 86400000);

    return {
      date: value,
      age: age,
      daysLeft: daysLeft,
      isToday: daysLeft === 0
    };
  }
  const dayOf = (p, d) => p.days.find(x => x.d === d);
  const works = s => !!s && (s.k === "shift" || s.k === "unknown");
  const weekIndex = d => (new Date(data.year, data.month - 1, d).getDay() + 6) % 7;
  const daysInMonth = () => new Date(data.year, data.month, 0).getDate();

  function isNow(shift) {
    const hour = new Date().getHours();
    return !!shift && shift.k === "shift" && hour >= shift.s && hour < shift.e;
  }

  function describe(shift) {
    if (!shift) return "Немає в графіку";
    if (shift.k === "shift") return shift.h;
    if (shift.k === "vacation") return "Відпустка";
    if (shift.k === "sick") return "Лікарняний";
    if (shift.k === "off") return "Вихідний";
    return "Графік не розпізнано (" + shift.h + ")";
  }

  function initials(name) {
    return name.split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join("");
  }

  function avatar(p) {
    if (photos[p.photoId]) return `<img class="ava" src="${esc(photos[p.photoId])}" alt="">`;
    return `<span class="ava">${esc(initials(p.name))}</span>`;
  }

  // Картка у списку. day — за який день показувати зміну
  function card(p, day) {
    const shift = dayOf(p, day);
    const now = day === data.today && isNow(shift);
    return `<button type="button" class="person${now ? " now" : ""}" data-person="${data.people.indexOf(p)}">
      ${avatar(p)}
      <span class="info">
        <b>${esc(p.name)}</b>
        <span class="mute">${esc(p.position)}</span>
        ${day ? `<span class="hours">${esc(describe(shift))}</span>` : ""}
        ${now ? '<span class="badge">Зараз на зміні</span>' : ""}
      </span>
    </button>`;
  }

  function onShift(day) {
    const start = p => { const s = dayOf(p, day); return s.k === "shift" ? s.s : 99; };
    return data.people.filter(p => works(dayOf(p, day)))
      .sort((a, b) => start(a) - start(b) || a.name.localeCompare(b.name, "uk"));
  }

  function cards(list, day, emptyText) {
    return list.length
      ? `<div class="people">${list.map(p => card(p, day)).join("")}</div>`
      : `<div class="mute">${esc(emptyText)}</div>`;
  }

  function status() {
    if (!data) return `<div class="mute">${esc(failed || "Завантаження…")}</div>`;
    return failed ? `<div class="err">Не вдалося оновити: ${esc(failed)}</div>` : "";
  }

  // ---------- Головна: тільки ті, хто сьогодні на зміні ----------

  function homeHtml() {
    let body = status();
    if (data && data.warning) {
      body += `<div class="mute">${esc(data.warning)}</div>`;
    } else if (data) {
      const tomorrow = data.today + 1;
      body += `<h3 class="tm-sub">Сьогодні, ${pad(data.today)}.${pad(data.month)}</h3>`;
      body += cards(onShift(data.today), data.today, "На сьогодні змін у графіку немає.");
      body += '<h3 class="tm-sub">Завтра</h3>';
      body += tomorrow > daysInMonth()
        ? '<div class="mute">Завтра вже наступний місяць: його графіка в таблиці ще немає.</div>'
        : cards(onShift(tomorrow), tomorrow, "На завтра змін у графіку немає.");
    }
    return `<div class="card team-home"><h2>Хто на зміні</h2>${body}</div>`;
  }

  // ---------- Вкладка: графік місяця ----------

  function calendar(cell) {
    const blanks = "<span></span>".repeat(weekIndex(1));
    const days = Array.from({ length: daysInMonth() }, (_, i) => cell(i + 1)).join("");
    return `<div class="tm-cal">${WEEK.map(w => `<span class="tm-week">${w}</span>`).join("")}${blanks}${days}</div>`;
  }

  function monthHtml() {
    const grid = calendar(d => `<button type="button" data-day="${d}"
      class="tm-day${d === data.today ? " today" : ""}${d === picked ? " on" : ""}">
      <b>${d}</b><small>${onShift(d).length} ос.</small></button>`);

    const names = kind => data.people.filter(p => (dayOf(p, picked) || {}).k === kind).map(p => p.name);
    const away = [["Відпустка", names("vacation")], ["Лікарняний", names("sick")]]
      .filter(x => x[1].length)
      .map(x => `<div class="tm-away"><b>${x[0]}:</b> ${esc(x[1].join(", "))}</div>`).join("");

    return `<div class="card"><h2>${MONTHS[data.month - 1]} ${data.year}</h2>${grid}</div>
      <h2 class="tm-title">На зміні ${pad(picked)}.${pad(data.month)}, ${WEEK[weekIndex(picked)]}</h2>
      ${cards(onShift(picked), picked, "На цей день змін у графіку немає.")}${away}`;
  }

  // Усі працівники: спочатку ті, хто сьогодні на зміні
  function peopleHtml() {
    if (!data.today) return cards(data.people, 0, "В аркуші Team немає працівників.");
    const working = onShift(data.today);
    const others = data.people.filter(p => !working.includes(p));
    return `<h2 class="tm-title">Сьогодні на зміні (${working.length})</h2>
      ${cards(working, data.today, "На сьогодні змін у графіку немає.")}
      ${others.length ? `<h2 class="tm-title">Не на зміні (${others.length})</h2>${cards(others, data.today, "")}` : ""}`;
  }

  function tabHtml() {
    let body = status();
    if (data) {
      if (data.warning) body += `<div class="err">${esc(data.warning)}</div>`;
      const tab = (key, text) => `<button type="button" data-view="${key}" class="${view === key ? "on" : ""}">${text}</button>`;
      body += `<div class="tm-switch">${tab("people", `Працівники (${data.people.length})`)}${tab("month", "Графік на місяць")}</div>`;
      body += view === "month" ? monthHtml() : peopleHtml();
    }
    return `<div class="team-head">
        <div><h1>Команда</h1><p class="date">${esc(data ? data.date : "")} · версія ${VERSION}</p></div>
        <button class="btn alt sm" data-refresh>Оновити</button>
      </div><div class="team-tab">${body}</div>`;
  }

  function render() {
    if (homeEl) homeEl.innerHTML = homeHtml();
    if (tabEl) tabEl.innerHTML = tabHtml();
  }

  function onClick(event) {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-refresh")) refresh();
    else if (button.dataset.view) { view = button.dataset.view; render(); }
    else if (button.dataset.day) { picked = Number(button.dataset.day); render(); }
    else if (button.dataset.person) open(data.people[Number(button.dataset.person)]);
  }

  // ---------- Картка працівника ----------

  function photoHtml(p) {
    const src = big[p.name] || photos[p.photoId];
    return src
      ? `<img class="tm-photo" src="${esc(src)}" alt="${esc(p.name)}">`
      : `<div class="tm-initials">${esc(initials(p.name))}</div>`;
  }

  function personHtml(p) {
       const next = [p.nextDate, p.nextHours].filter(Boolean).join(", ");
    const birthday = birthdayInfo(p.birthDate);

    const birthdayText = birthday
      ? birthday.date + " · " + birthday.age + " років" +
        (birthday.isToday
          ? " 🎉 Сьогодні день народження!"
          : " · " + (birthday.daysLeft === 0
              ? "сьогодні"
              : "через " + birthday.daysLeft + " дн."))
      : "";

    const rows = [
      ["Посада", p.position],
      ["Статус", p.status],
      ["Дата народження", birthdayText],
      ["Сьогодні", data.today ? describe(dayOf(p, data.today)) : ""],
      ["Наступна зміна", next],
      ["Годин за місяць", p.monthHours]
    ].filter(r => r[1]).map(r => `<div class="tm-row"><span class="mute">${r[0]}</span><b>${esc(r[1])}</b></div>`).join("");
    const short = { vacation: "відп.", sick: "лік.", off: "вих.", unknown: "?" };
    const grid = calendar(d => {
      const s = dayOf(p, d);
      const text = !s ? "" : s.k === "shift" ? pad(s.s) + "–" + pad(s.e % 24) : short[s.k];
      return `<div class="tm-day${s ? " tm-" + s.k : ""}${d === data.today ? " today" : ""}"><b>${d}</b><small>${text}</small></div>`;
    });

    const count = kind => p.days.filter(s => s.k === kind).length;
    const legend = [["shift","Днів зі зміною"],["off","Вихідні"],["vacation","Відпустка"],["sick","Лікарняний"],["unknown","Не розпізнано"]]
      .filter(x => x[0] === "shift" || x[0] === "off" || count(x[0]))
      .map(x => `<span class="tm-${x[0]}">${x[1]}: ${count(x[0])}</span>`).join("");

    return `<div class="tm-sheet">
      <button type="button" class="tm-close">Закрити ✕</button>
      <div id="tmPhoto">${photoHtml(p)}</div>
      <h2 class="tm-name">${esc(p.name)}</h2>
      <div class="card">${rows || '<div class="mute">Інформації немає</div>'}</div>
      <h2 class="tm-title">Графік: ${MONTHS[data.month - 1]} ${data.year}</h2>
      <div class="card">${p.days.length ? grid + `<div class="tm-legend">${legend}</div>` : '<div class="mute">Працівника немає в графіку по днях.</div>'}</div>
    </div>`;
  }

  function close() {
    if (!opened) return;
    opened.el.remove();
    opened = null;
    document.body.style.overflow = "";
  }

  function open(p) {
    close();
    const el = document.createElement("div");
    el.className = "tm-overlay";
    el.setAttribute("role", "dialog");
    el.innerHTML = personHtml(p);
    el.onclick = e => { if (e.target === el || e.target.closest(".tm-close")) close(); };
    document.body.appendChild(el);
    document.body.style.overflow = "hidden";
    opened = { el: el, person: p };
    loadBig(p);
  }

  function showPhoto() {
    if (opened) opened.el.querySelector("#tmPhoto").innerHTML = photoHtml(opened.person);
  }

  // Спочатку видно мале фото, потім замінюємо на якісне
  async function loadBig(p) {
    if (!p.photoId || big[p.name]) return;
    const started = version;
    try {
      const src = await api("teamPhoto", { name: p.name });
      if (started !== version || !src) return;
      const test = new Image();
      test.onload = () => { if (started === version) { big[p.name] = src; showPhoto(); } };
      test.src = src;
    } catch (e) {
      // лишається мале фото
    }
  }

  // ---------- Дані ----------

  async function loadPhotos(started) {
    const missing = data.people.filter(p => p.photoId && !asked[p.photoId]);
    if (!missing.length) return;
    missing.forEach(p => { asked[p.photoId] = true; });
    try {
      const result = await api("teamPhotos");
      if (started !== version) return;
      Object.assign(photos, result);
      render();
      showPhoto();
    } catch (e) {
      if (started === version) missing.forEach(p => { delete asked[p.photoId]; });
    }
  }

  async function refresh() {
    const started = version;
    try {
      const result = await api("team");
      if (started !== version) return;
      if (!result.people.every(p => Array.isArray(p.days))) {
        throw new Error("в Apps Script ще стара версія Team. Зробіть «Нова версія» розгортання");
      }
      // новий день або місяць — знову вибираємо сьогодні
      if (!data || data.date !== result.date || data.month !== result.month) picked = result.today || 1;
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
    mount(el) {
      tabEl = el; el.onclick = onClick;
      view = "people";
      if (data) picked = data.today || 1;
      render(); refresh();
    },
    home(el) { homeEl = el; el.onclick = onClick; render(); refresh(); },
    async openPerson(name) {
      if (!data) await refresh();
      const person = data && data.people.find(p => String(p.name).trim() === String(name).trim());
      if (person) open(person);
    },
    reset() {
      version++;
      close();
      data = null; failed = ""; photos = {}; big = {}; asked = {}; view = "people"; picked = 0;
      if (tabEl) tabEl.innerHTML = "";
      if (homeEl) homeEl.innerHTML = "";
      tabEl = homeEl = null;
    }
  };
})();
