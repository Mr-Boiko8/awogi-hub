/* push.js — сповіщення в застосунку. Залежить від глобальних api(), esc() з index.html */
const HubPush = (function () {
  "use strict";

  let el = null, key = "", sub = null, busy = false, msg = "";

  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const standalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function deviceLabel() {
    if (/iPad/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "iPad";
    if (/iPhone/.test(ua)) return "iPhone";
    if (/Android/.test(ua)) return "Android";
    if (/Windows/.test(ua)) return "Windows";
    if (/Mac/.test(ua)) return "Mac";
    return "Пристрій";
  }

  const unb64u = s => {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    return Uint8Array.from(atob(s), c => c.charCodeAt(0));
  };

  async function call(op, data) {
    const r = await api("push", Object.assign({ op: op }, data || {}));
    if (r && r.error) throw new Error(r.error);
    return r;
  }

  async function currentSub() {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      return reg ? await reg.pushManager.getSubscription() : null;
    } catch (e) { return null; }
  }

  const plain = s => { const j = s.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; };

  // Тихо підв'язує цей пристрій до поточного користувача (потрібно, коли на одному пристрої входять різні люди)
  async function sync() {
    if (!supported || Notification.permission !== "granted") return;
    try {
      const s = await currentSub();
      if (!s) return;
      sub = s;
      await call("subscribe", { sub: plain(s), device: deviceLabel() });
    } catch (e) {}
  }

  // При виході: цей пристрій більше не отримує сповіщень попереднього користувача
  async function detach() {
    if (!supported) return;
    try {
      const s = sub || await currentSub();
      if (s) await call("unsubscribe", { endpoint: s.endpoint });
    } catch (e) {}
  }

  async function mount(root) {
    el = root;
    if (!el) return;
    msg = "";
    render("Перевіряю…");
    if (supported) {
      try { key = (await call("status")).key || ""; } catch (e) { key = ""; }
      sub = await currentSub();
    }
    if (el) render();
  }

  function reset() { el = null; sub = null; key = ""; busy = false; msg = ""; }

  async function enable() {
    busy = true; msg = ""; render();
    try {
      const reg = await navigator.serviceWorker.register("sw.js");
      await navigator.serviceWorker.ready;
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        msg = "Дозвіл не надано. Якщо ви випадково натиснули «Не дозволяти», дозвіл змінюється в налаштуваннях телефона.";
      } else {
        sub = (await reg.pushManager.getSubscription()) ||
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(key) }));
        await call("subscribe", { sub: plain(sub), device: deviceLabel() });
        msg = "Сповіщення увімкнено ✓";
      }
    } catch (e) { msg = "Не вдалося увімкнути: " + e.message; }
    busy = false; if (el) render();
  }

  async function disable() {
    busy = true; msg = ""; render();
    try {
      if (sub) { await call("unsubscribe", { endpoint: sub.endpoint }); await sub.unsubscribe(); }
      sub = null; msg = "Сповіщення вимкнено на цьому пристрої.";
    } catch (e) { msg = "Помилка: " + e.message; }
    busy = false; if (el) render();
  }

  async function test() {
    busy = true; msg = ""; render();
    try {
      const r = await call("test");
      msg = r.sent ? "Тест надіслано. Сповіщення з'явиться за кілька секунд (згорніть застосунок)." : "Не вдалося надіслати" + (r.errors && r.errors.length ? ": " + r.errors[0] : ".");
    } catch (e) { msg = e.message; }
    busy = false; if (el) render();
  }

  function render(loading) {
    if (!el) return;
    let text = "", buttons = "";
    const perm = supported ? Notification.permission : "";
    if (loading) text = loading;
    else if (!supported) {
      text = isIOS && !standalone()
        ? "Щоб отримувати сповіщення, відкрийте застосунок з іконки на головному екрані (не з браузера). Якщо іконки ще немає: «Поділитися» → «На початковий екран»."
        : "Цей браузер не підтримує сповіщення.";
    } else if (!key) {
      text = "Сповіщення ще не налаштовані на сервері.";
    } else if (perm === "denied") {
      text = "Сповіщення заборонені для цього застосунку. На iPhone: Налаштування → Сповіщення → знайдіть Awogi HUB. Якщо такого пункту немає, видаліть іконку й додайте її знову.";
    } else if (sub && perm === "granted") {
      text = "Сповіщення на цьому пристрої увімкнено ✓";
      buttons = `<button class="btn alt" data-p="test" ${busy ? "disabled" : ""}>Надіслати тестове</button>
                 <button class="btn alt" data-p="off" style="margin-top:10px" ${busy ? "disabled" : ""}>Вимкнути</button>`;
    } else {
      text = "Отримуйте важливі повідомлення навіть коли застосунок закритий.";
      buttons = `<button class="btn" data-p="on" ${busy ? "disabled" : ""}>${busy ? "Зачекайте…" : "Увімкнути сповіщення"}</button>`;
    }
    el.innerHTML = `<h2>Сповіщення</h2><p class="mute" style="margin:0 0 ${buttons ? 14 : 0}px">${esc(text)}</p>${buttons}` +
      (msg ? `<p class="mute" style="margin:12px 0 0" role="status">${esc(msg)}</p>` : "");
    el.onclick = e => {
      const b = e.target.closest("[data-p]");
      if (!b || busy) return;
      if (b.dataset.p === "on") enable();
      else if (b.dataset.p === "off") disable();
      else if (b.dataset.p === "test") test();
    };
  }

  return { mount: mount, reset: reset, sync: sync, detach: detach };
})();
