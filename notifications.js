
/* notifications.js — сповіщення Awogi HUB */
window.HubNotifications = (function () {
  "use strict";

  const API = window.HUB_API || "";
  const REFRESH_INTERVAL = 60000;

  let root = null;
  let mounted = false;
  let refreshTimer = null;
  let notifications = [];
  let unreadCount = 0;
  let loading = false;

  const $ = (selector, parent = document) =>
    parent.querySelector(selector);

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (char) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
      }[char];
    });
  }

  function getUser() {
    return (
      window.currentUser ||
      window.HUB_USER ||
      window.user ||
      {}
    );
  }

  function getToken() {
    const user = getUser();
    return user.token || user.sessionToken || "";
  }

  function getApiUrl() {
    return (
      window.API_URL ||
      window.SCRIPT_URL ||
      window.WEB_APP_URL ||
      API ||
      ""
    );
  }

  async function request(action, data = {}) {
    const url = getApiUrl();

    if (!url) {
      throw new Error("Не знайдено адресу API Google Apps Script.");
    }

    const payload = {
      action: action,
      ...data
    };

    const token = getToken();
    if (token) payload.token = token;

    const response = await fetch(url, {
      method: "POST",
      redirect: "follow",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error("Помилка з'єднання із сервером.");
    }

    const result = await response.json();

    if (result && result.success === false) {
      throw new Error(result.error || result.message || "Помилка API.");
    }

    return result;
  }

  function buttonHtml() {
    return `
      <button class="hn-bell" type="button" data-notif-open="1"
        aria-label="Сповіщення" title="Сповіщення">
        <span class="hn-bell-icon">🔔</span>
        <span class="hn-badge" id="notifBadge" style="display:none">0</span>
      </button>
    `;
  }

  function updateBadge() {
    const badge = $("#notifBadge");
    if (!badge) return;

    badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
    badge.style.display = unreadCount > 0 ? "flex" : "none";
  }

  async function refreshBadge() {
    try {
      const result = await request("notificationsList");

      notifications = Array.isArray(result.notifications)
        ? result.notifications
        : Array.isArray(result.items)
          ? result.items
          : [];

      unreadCount = Number(
        result.unreadCount ??
        result.unread ??
        notifications.filter(item => !item.read && !item.isRead).length
      );

      updateBadge();
      renderList();
    } catch (error) {
      console.error("HubNotifications:", error);
    }
  }

  function formatDate(value) {
    if (!value) return "";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleString("uk-UA", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function notificationHtml(item, index) {
    const id = item.id ?? item.notificationId ?? index;
    const title = item.title || item.subject || "Сповіщення";
    const message = item.message || item.text || item.body || "";
    const date = formatDate(item.createdAt || item.date || item.timestamp);
    const isRead = Boolean(item.read || item.isRead);

    return `
      <button class="hn-item ${isRead ? "is-read" : "is-unread"}"
        type="button" data-notif-item="${escapeHtml(id)}"
        data-notif-index="${index}">
        <span class="hn-item-dot"></span>
        <span class="hn-item-content">
          <strong>${escapeHtml(title)}</strong>
          <span>${escapeHtml(message)}</span>
          <small>${escapeHtml(date)}</small>
        </span>
      </button>
    `;
  }

  function renderList() {
    if (!root) return;

    const list = $("#hn-list", root);
    const count = $("#hn-count", root);
    const empty = $("#hn-empty", root);

    if (!list) return;

    if (count) {
      count.textContent = unreadCount
        ? `Непрочитаних: ${unreadCount}`
        : "Усі сповіщення прочитані";
    }

    if (!notifications.length) {
      list.innerHTML = "";
      if (empty) empty.style.display = "block";
      return;
    }

    if (empty) empty.style.display = "none";

    list.innerHTML = notifications
      .map(notificationHtml)
      .join("");
  }

  function openPanel() {
    if (!root) return;

    const panel = $("#hn-panel", root);
    if (!panel) return;

    panel.classList.add("hn-visible");
    panel.setAttribute("aria-hidden", "false");

    refreshBadge();
  }

  function closePanel() {
    if (!root) return;

    const panel = $("#hn-panel", root);
    if (!panel) return;

    panel.classList.remove("hn-visible");
    panel.setAttribute("aria-hidden", "true");
  }

  async function markRead(id) {
    try {
      await request("notificationRead", { id: id });
      await refreshBadge();
    } catch (error) {
      console.error("Не вдалося позначити сповіщення прочитаним:", error);
    }
  }

  async function markAllRead() {
    try {
      await request("notificationReadAll");
      await refreshBadge();
    } catch (error) {
      console.error("Не вдалося позначити всі сповіщення прочитаними:", error);
    }
  }

  function navigate(item) {
    closePanel();

    if (!item) return;

    const target = item.url || item.link || item.target || "";
    const tab = item.tab || item.section || "";

    if (target && /^https?:\/\//i.test(target)) {
      window.open(target, "_blank", "noopener");
      return;
    }

    if (tab) {
      const tabButton =
        document.querySelector(`[data-tab="${CSS.escape(tab)}"]`) ||
        document.getElementById("nav-" + tab);

      if (tabButton) {
        tabButton.click();
        return;
      }

      if (typeof window.show === "function") {
        window.show(tab);
      }
    }
  }

  async function handleItemClick(event) {
    const button = event.target.closest("[data-notif-item]");
    if (!button) return;

    const index = Number(button.dataset.notifIndex);
    const item = notifications[index];

    if (!item) return;

    const id = item.id ?? item.notificationId ?? index;
    const isRead = Boolean(item.read || item.isRead);

    if (!isRead) {
      await markRead(id);
    }

    navigate(item);
  }

  function handleClick(event) {
    if (event.target.closest("[data-notif-open]")) {
      openPanel();
      return;
    }

    if (event.target.closest("[data-notif-close]")) {
      closePanel();
      return;
    }

    if (event.target.closest("[data-notif-read-all]")) {
      markAllRead();
      return;
    }

    if (event.target.closest("[data-notif-item]")) {
      handleItemClick(event);
      return;
    }

    if (
      root &&
      !event.target.closest(".hn-panel") &&
      !event.target.closest("[data-notif-open]")
    ) {
      closePanel();
    }
  }

  function mount(container) {
    if (!container) return;

    root = container;

    if (!mounted) {
      root.innerHTML = `
        <div class="hn-panel" id="hn-panel" aria-hidden="true">
          <div class="hn-header">
            <div>
              <strong>Сповіщення</strong>
              <small id="hn-count">Завантаження...</small>
            </div>
            <button type="button" class="hn-close"
              data-notif-close="1" aria-label="Закрити">×</button>
          </div>

          <div class="hn-actions">
            <button type="button" data-notif-read-all="1">
              Позначити всі прочитаними
            </button>
          </div>

          <div class="hn-list" id="hn-list"></div>
          <div class="hn-empty" id="hn-empty" style="display:none">
            Наразі сповіщень немає
          </div>
        </div>
      `;

      document.addEventListener("click", handleClick);
      mounted = true;
    }

    refreshBadge();

    if (refreshTimer) clearInterval(refreshTimer);

    refreshTimer = setInterval(function () {
      if (document.visibilityState === "visible") {
        refreshBadge();
      }
    }, REFRESH_INTERVAL);
  }

  function reset() {
    notifications = [];
    unreadCount = 0;
    updateBadge();
    closePanel();

    if (refreshTimer) {
      clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }

  function handleDeepLink() {
    const params = new URLSearchParams(window.location.search);
    const notificationId = params.get("notification");

    if (!notificationId) return;

    openPanel();
  }

  return {
    mount,
    reset,
    buttonHtml,
    refreshBadge,
    handleDeepLink,
    navigate
  };
})();
