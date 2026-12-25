/* notifications.js — центр сповіщень Awogi HUB. Залежить від api(), esc(), openTab(). */
window.HubNotifications = (function () {
  "use strict";
  let root = null, items = [], unread = 0, opened = false, busy = false, timer = null;
  const q = s => root && root.querySelector(s);
  const icon = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10 20h4"/></svg>';

  function badge() {
    const b = document.getElementById("notifBadge");
    if (!b) return;
    b.textContent = unread > 99 ? "99+" : String(unread);
    b.style.display = unread ? "inline-flex" : "none";
  }

  async function refreshBadge() {
    try {
      const r = await api("notificationsList");
      unread = Number(r && r.unread) || 0;
      badge();
      return r;
    } catch (e) { return null; }
  }

  function formatItem(n) {
    return `<button type="button" class="hn-item${n.unread ? " unread" : ""}" data-notif-id="${esc(n.id)}">
      <span class="hn-dot"></span><span class="hn-copy"><b>${esc(n.title)}</b><span>${esc(n.body)}</span><small>${esc(n.created)}</small></span>
    </button>`;
  }

  function render() {
    if (!root || !opened) return;
    root.innerHTML = `<div class="hn-backdrop" data-hn-close="1"></div>
      <section class="hn-panel" role="dialog" aria-modal="true" aria-label="Сповіщення">
        <header class="hn-head"><div><h2>Сповіщення</h2><small>Історія за останні 30 днів</small></div>
          <button type="button" class="hn-close" data-hn-close="1" aria-label="Закрити">×</button></header>
        <div class="hn-actions"><span>${unread ? unread + " непрочитаних" : "Усе переглянуто"}</span>
          ${unread ? '<button type="button" data-hn-readall="1">Позначити всі прочитаними</button>' : ""}</div>
        <div class="hn-list">${busy ? '<div class="hn-empty">Завантаження…</div>' : items.length ? items.map(formatItem).join("") : '<div class="hn-empty">Поки немає сповіщень</div>'}</div>
      </section>`;
  }

  async function load() {
    busy = true; render();
    try {
      const r = await api("notificationsList");
      items = Array.isArray(r.items) ? r.items : [];
      unread = Number(r.unread) || 0;
    } catch (e) { items = []; }
    busy = false; badge(); render();
  }

  async function open() {
    if (!root) return;
    opened = true; render(); await load();
    document.body.style.overflow = "hidden";
  }

  function close() {
    opened = false;
    if (root) root.innerHTML = "";
    document.body.style.overflow = "";
  }

  function navigate(target) {
    target = target || { module: "home" };
    const mod = target.module || "home";
    if (mod === "st") {
      openTab("st");
      setTimeout(() => {
        if (target.view === "today" && window.HubST) HubST.openToday();
        else if (target.view === "discount" && window.HubST) HubST.openDiscounts();
      }, 80);
    } else if (mod === "tasks") {
      openTab("tasks");
      setTimeout(() => { if (window.HubTasks && target.id) HubTasks.openTask(target.id); }, 100);
    } else if (mod === "team") {
      openTab("team");
      setTimeout(() => { if (window.HubTeam && target.name) HubTeam.openPerson(target.name); }, 150);
    } else if (mod === "home") openTab("home");
    else openTab(mod);
  }

  async function select(id) {
    const item = items.find(x => String(x.id) === String(id));
    if (!item) return;
    try { if (item.unread) await api("notificationRead", { id: id }); } catch (e) {}
    close();
    await refreshBadge();
    navigate(item.target);
  }

  async function readAll() {
    if (busy || !unread) return;
    busy = true; render();
    try { await api("notificationReadAll"); } catch (e) {}
    items = items.map(x => Object.assign({}, x, { unread: false }));
    unread = 0; busy = false; badge(); render();
  }

  function handleClick(e) {
    const openBtn = e.target.closest("[data-notif-open]");
    if (openBtn) { e.preventDefault(); open(); return; }
    if (!root || !opened) return;
    if (e.target.closest("[data-hn-close]")) { close(); return; }
    const all = e.target.closest("[data-hn-readall]");
    if (all) { readAll(); return; }
    const item = e.target.closest("[data-notif-id]");
    if (item) select(item.dataset.notifId);
  }

  function handleDeepLink() {
    let raw = "";
    try { raw = new URLSearchParams(location.search).get("hubOpen") || ""; } catch (e) {}
    if (!raw) return;
    try {
      const target = JSON.parse(raw);
      const clean = location.pathname + location.hash;
      history.replaceState(null, "", clean);
      navigate(target);
    } catch (e) { console.warn("Некоректне посилання сповіщення", e); }
  }

  function onVisibility() { if (!document.hidden) refreshBadge(); }

  function mount(el) {
    root = el || document.getElementById("notification-root");
    if (!root) return;
    document.removeEventListener("click", handleClick);
    document.addEventListener("click", handleClick);
    refreshBadge();
    if (timer) clearInterval(timer);
    timer = setInterval(() => { if (!document.hidden) refreshBadge(); }, 60000);
    document.removeEventListener("visibilitychange", onVisibility);
    document.addEventListener("visibilitychange", onVisibility);
  }

  function reset() {
    close(); root = null; items = []; unread = 0; busy = false;
    if (timer) clearInterval(timer); timer = null; badge();
    document.removeEventListener("click", handleClick);
    document.removeEventListener("visibilitychange", onVisibility);
  }

  function buttonHtml() {
    return `<button type="button" class="hn-bell" data-notif-open="1" aria-label="Сповіщення" title="Сповіщення">${icon}<span id="notifBadge" class="hn-badge" style="display:none"></span></button>`;
  }

  return { mount, reset, buttonHtml, refreshBadge, handleDeepLink, navigate };
})();
