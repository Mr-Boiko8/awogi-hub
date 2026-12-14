// chat.js — чат між працівниками (у стилі Telegram)
const HubChat = (() => {
  const FAST = 3000, IDLE = 6000, SLOW = 30000;
  const TZ = (() => { try { new Intl.DateTimeFormat("uk-UA", { timeZone: "Europe/Kyiv" }); return "Europe/Kyiv"; } catch (e) { return "Europe/Kiev"; } })();
  const COLORS = ["#d9534f", "#e07b39", "#c79a00", "#3a9d5d", "#1c9cb3", "#3d7be0", "#8d5fd3", "#c0489c"];

  let chats = [];
  let seq = 0;
  let openId = null;
  let msgs = {};        // chatId -> повідомлення з сервера (за зростанням id)
  let more = {};        // chatId -> є старіші
  let pending = {};     // chatId -> надіслані, але ще не підтверджені
  let drafts = {};      // chatId -> { text, photos, reply }
  let people = null;
  let reads = {};       // chatId -> id, який треба повідомити серверу
  let readSent = {};
  let tabEl = null, sheet = null, down = 0;
  let started = false, version = 0, timer = 0, busy = false, failed = "", loaded = false;
  let sound = true, audio = null, chain = Promise.resolve(), forceOnce = false;
  try { sound = localStorage.getItem("awogi_chat_sound") !== "0"; } catch (e) {}

  // ---------- Фон і стилі ----------
  const doodle = c => `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140" viewBox="0 0 140 140" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M24 12c6 10 12 16 12 24a12 12 0 0 1-24 0c0-8 6-14 12-24z"/>
    <path d="M86 18h22v14a11 11 0 0 1-22 0zM108 22h4a5 5 0 0 1 0 10h-4"/>
    <circle cx="112" cy="96" r="7"/><path d="M30 92v16M22 100h16"/>
    <path d="M70 62l4 9 10 1-7.500 7 2.500 10-9-5-9 5 2.500-10-7.500-7 10-1z"/>
    <path d="M56 124q6-8 12 0t12 0 12 0"/><path d="M118 52l8 8m0-8l-8 8"/></svg>`;
  const pattern = c => `url("data:image/svg+xml,${encodeURIComponent(doodle(c))}")`;

  const style = document.createElement("style");
  style.textContent = `
    :root{--ch-wall:linear-gradient(160deg,#dcf0e8,#e3ebf8);--ch-pat:${pattern("rgba(13,127,102,.16)")};--ch-me:#d6f4e6;--ch-me-ink:#10261e;--ch-me-time:#4f7a68;--ch-in:#fff;--ch-in-ink:#17212b}
    @media (prefers-color-scheme:dark){:root{--ch-wall:linear-gradient(160deg,#0e1a20,#14222c);--ch-pat:${pattern("rgba(255,255,255,.07)")};--ch-me:#1f5a4c;--ch-me-ink:#eafff7;--ch-me-time:#9fd7c4;--ch-in:#1f2a36;--ch-in-ink:#e6edf4}}
    .ch-app{display:flex;border:1px solid var(--line);border-radius:18px;overflow:hidden;background:var(--card);box-shadow:var(--shadow);min-height:360px}
    .ch-list{display:flex;flex-direction:column;width:100%;min-width:0;background:var(--card)}
    .ch-wide .ch-list{width:330px;flex:none;border-right:1px solid var(--line)}
    .ch-conv{display:none;flex:1;min-width:0;flex-direction:column;background:var(--bg)}
    .ch-wide .ch-conv,.ch-in .ch-conv{display:flex}
    .ch-in:not(.ch-wide) .ch-list{display:none}
    .ch-top{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line);background:var(--card);min-height:60px}
    .ch-top h2{margin:0;font-size:19px;flex:1}
    .ch-ib{flex:none;width:44px;height:44px;border:0;border-radius:50%;background:var(--tint);color:var(--brand);font-size:22px;font-weight:700;display:grid;place-items:center;padding:0}
    .ch-ib.plain{background:transparent;color:var(--mute)}
    .ch-rows{flex:1;overflow:auto;-webkit-overflow-scrolling:touch}
    .ch-row{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);background:transparent;color:var(--ink);padding:11px 14px;font:inherit}
    .ch-row.on{background:var(--tint)}
    .ch-ava{flex:none;width:50px;height:50px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:800;font-size:18px;letter-spacing:-.5px}
    .ch-ava.sm{width:40px;height:40px;font-size:15px}
    .ch-mid{flex:1;min-width:0}
    .ch-line{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
    .ch-line b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px}
    .ch-time{flex:none;font-size:12px;color:var(--mute)}
    .ch-prev{display:flex;justify-content:space-between;gap:8px;align-items:center;margin-top:2px}
    .ch-prev span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mute);font-size:14px}
    .ch-bd{flex:none;min-width:22px;height:22px;border-radius:11px;background:var(--brand);color:var(--brand-ink);font-size:12px;font-weight:800;display:grid;place-items:center;padding:0 7px}
    .ch-pp[hidden],.ch-convin[hidden],.ch-empty[hidden]{display:none}
    .ch-convin{display:flex;flex-direction:column;flex:1;min-height:0}
    .ch-empty{padding:40px 20px;text-align:center;color:var(--mute)}
    .ch-sub{font-size:13px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ch-hd{flex:1;min-width:0;text-align:left;border:0;background:transparent;color:var(--ink);font:inherit;padding:0}
    .ch-hd b{display:block;font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ch-msgs{position:relative;flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:10px 10px 14px;background:var(--ch-pat),var(--ch-wall);background-size:140px 140px,auto}
    .ch-day{display:flex;justify-content:center;margin:12px 0 8px}
    .ch-day span{background:rgba(70,90,110,.55);color:#fff;font-size:12px;font-weight:700;padding:3px 11px;border-radius:99px}
    .ch-m{display:flex;margin:2px 0}
    .ch-m.me{justify-content:flex-end}
    .ch-b{max-width:min(82%,520px);border-radius:16px;padding:7px 11px 5px;background:var(--ch-in);color:var(--ch-in-ink);box-shadow:0 1px 1px rgba(0,0,0,.12);text-align:left;position:relative;min-width:68px;cursor:pointer}
    .ch-m.me .ch-b{background:var(--ch-me);color:var(--ch-me-ink);border-bottom-right-radius:5px}
    .ch-m:not(.me) .ch-b{border-bottom-left-radius:5px}
    .ch-m.fail .ch-b{outline:2px solid var(--bad)}
    .ch-who{display:block;font-size:13px;font-weight:800;margin-bottom:2px}
    .ch-txt{white-space:pre-wrap;overflow-wrap:anywhere;font-size:16px;line-height:1.35}
    .ch-txt a{color:inherit;text-decoration:underline}
    .ch-del{font-style:italic;opacity:.7}
    .ch-meta{display:block;text-align:right;font-size:11px;margin-top:2px;opacity:.75;white-space:nowrap}
    .ch-m.me .ch-meta{color:var(--ch-me-time);opacity:1}
    .ch-q{display:block;border-left:3px solid var(--brand);background:rgba(127,127,127,.14);border-radius:6px;padding:3px 8px;margin-bottom:4px;font-size:13px;overflow:hidden}
    .ch-q b{display:block;color:var(--brand)}
    .ch-q span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85}
    .ch-ph{display:grid;gap:3px;margin:2px 0 4px;grid-template-columns:repeat(2,1fr)}
    .ch-ph.one{grid-template-columns:1fr}
    .ch-ph button{padding:0;border:0;border-radius:10px;overflow:hidden;background:rgba(127,127,127,.2);aspect-ratio:1;display:grid;place-items:center;color:var(--mute);font-size:12px}
    .ch-ph.one button{aspect-ratio:4/3;width:min(260px,64vw)}
    .ch-ph img{width:100%;height:100%;object-fit:cover}
    .ch-comp{border-top:1px solid var(--line);background:var(--card);padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom))}
    .ch-bar{display:flex;align-items:center;gap:8px;margin-bottom:6px;padding:5px 10px;border-left:3px solid var(--brand);background:var(--tint);border-radius:8px;font-size:13px}
    .ch-bar div{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .ch-bar button{border:0;background:transparent;color:var(--mute);font-size:20px;padding:0 6px}
    .ch-pick{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px}
    .ch-pick button{position:relative;width:62px;height:62px;border:0;border-radius:10px;padding:0;overflow:hidden}
    .ch-pick img{width:100%;height:100%;object-fit:cover}
    .ch-pick button::after{content:"✕";position:absolute;top:2px;right:2px;width:22px;height:22px;border-radius:50%;background:rgba(0,0,0,.65);color:#fff;font-size:12px;display:grid;place-items:center}
    .ch-in-row{display:flex;align-items:flex-end;gap:8px}
    .ch-in-row textarea{flex:1;min-width:0;max-height:130px;min-height:46px;padding:11px 14px;font:inherit;font-size:16px;line-height:1.3;border:2px solid var(--line);border-radius:23px;background:var(--bg);color:var(--ink);resize:none;display:block}
    .ch-in-row textarea:focus{outline:none;border-color:var(--brand)}
    .ch-attach{position:relative;flex:none;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-size:22px;background:var(--tint);color:var(--brand);cursor:pointer}
    .ch-attach input{position:absolute;width:1px;height:1px;opacity:0}
    .ch-send{flex:none;width:46px;height:46px;border:0;border-radius:50%;background:var(--brand);color:var(--brand-ink);font-size:21px;font-weight:800;padding:0;display:grid;place-items:center}
    .ch-send:disabled{opacity:.45}
    .ch-ro{padding:14px;text-align:center;color:var(--mute);font-size:14px}
    .ch-err{margin:6px 0 0;color:var(--bad);font-size:13px;font-weight:600}
    .ch-down{position:absolute;right:14px;bottom:14px;width:44px;height:44px;border:0;border-radius:50%;background:var(--card);color:var(--brand);box-shadow:var(--shadow);font-size:20px;font-weight:800}
    .ch-down i{position:absolute;top:-6px;right:-4px;font-style:normal;background:var(--brand);color:var(--brand-ink);border-radius:10px;min-width:20px;height:20px;font-size:12px;display:grid;place-items:center;padding:0 5px}
    .ch-wrap{position:relative;flex:1;min-height:0;display:flex}
    .ch-wrap .ch-msgs{flex:1}
    .ch-sheet-bg{position:fixed;inset:0;z-index:45;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;overflow:auto;-webkit-overflow-scrolling:touch}
    .ch-sheet{width:100%;max-width:520px;background:var(--bg);color:var(--ink);border-radius:20px 20px 0 0;padding:16px;padding-bottom:max(16px,env(safe-area-inset-bottom));max-height:92vh;overflow:auto;margin-top:auto}
    .ch-sheet h3{margin:0 0 10px;font-size:19px}
    .ch-sheet label.ch-l{display:block;font-weight:700;margin:12px 0 6px}
    .ch-sheet input[type=text],.ch-sheet textarea{display:block;width:100%;min-height:48px;padding:12px;font:inherit;font-size:16px;border:2px solid var(--line);border-radius:13px;background:var(--card);color:var(--ink)}
    .ch-act{display:block;width:100%;text-align:left;border:1px solid var(--line);border-radius:13px;background:var(--card);color:var(--ink);font:inherit;font-weight:700;padding:14px 16px;margin-top:8px;min-height:50px}
    .ch-act.main{background:var(--brand);color:var(--brand-ink);border-color:var(--brand);text-align:center}
    .ch-act.red{color:var(--bad);border-color:var(--bad)}
    .ch-act:disabled{opacity:.5}
    .ch-ppl{max-height:280px;overflow:auto;-webkit-overflow-scrolling:touch;margin-top:8px}
    .ch-pp{display:flex;align-items:center;gap:12px;padding:9px 0;border-top:1px solid var(--line);font-size:16px;width:100%;background:transparent;border-left:0;border-right:0;border-bottom:0;color:var(--ink);text-align:left;font-family:inherit}
    .ch-pp input{width:24px;height:24px;flex:none;accent-color:var(--brand)}
    .ch-pp span{flex:1;min-width:0;overflow-wrap:anywhere}
    .ch-pp em{font-style:normal;font-size:12px;color:var(--mute)}
    .ch-view{position:fixed;inset:0;z-index:60;background:#000;display:grid;place-items:center;padding:10px}
    .ch-view img{max-width:100%;max-height:100%;object-fit:contain}
  `;
  document.head.appendChild(style);

  // ---------- Дрібниці ----------
  const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const colorOf = s => COLORS[hash(s) % COLORS.length];
  const me = () => (window.ME && ME.name) || "";
  const isMe = name => String(name).trim().toLowerCase() === me().trim().toLowerCase();
  const isManager = () => window.ME && ME.role === "менеджер азс";
  const short = name => { const p = String(name || "").trim().split(/\s+/); return p.length > 1 ? p[1] + " " + p[0] : p[0] || ""; };
  const initials = name => { const p = String(name || "").trim().split(/\s+/); return ((p[1] || p[0] || "?")[0] + (p[1] ? p[0][0] : (p[0] || "")[1] || "")).toUpperCase(); };
  const msgError = e => e && e.name === "TypeError" ? "Немає зв’язку із сервером" : (e && e.message) || "Помилка";
  const clock = ms => new Date(ms).toLocaleTimeString("uk-UA", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  const dayKey = ms => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });
  function dayLabel(ms) {
    const k = dayKey(ms);
    if (k === dayKey(Date.now())) return "Сьогодні";
    if (k === dayKey(Date.now() - 864e5)) return "Вчора";
    const same = k.slice(0, 4) === dayKey(Date.now()).slice(0, 4);
    return new Date(ms).toLocaleDateString("uk-UA", Object.assign({ timeZone: TZ, day: "numeric", month: "long" }, same ? {} : { year: "numeric" }));
  }
  function listTime(ms) {
    const k = dayKey(ms);
    if (k === dayKey(Date.now())) return clock(ms);
    if (k === dayKey(Date.now() - 864e5)) return "Вчора";
    return new Date(ms).toLocaleDateString("uk-UA", { timeZone: TZ, day: "2-digit", month: "2-digit" });
  }
  function fmt(text) {
    return esc(text).replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  }
  const isWide = () => tabEl && tabEl.querySelector(".ch-app") && tabEl.querySelector(".ch-app").classList.contains("ch-wide");
  const visible = () => !!(tabEl && tabEl.offsetParent !== null);
  const chatById = id => chats.find(c => c.id === id);
  const lastIdOf = id => { const a = msgs[id] || []; return a.length ? a[a.length - 1].id : 0; };
  const typeSub = c => c.type === "general" ? "Усі працівники" : c.type === "announce" ? "Пише лише менеджер"
    : c.type === "channel" ? "Канал · пише лише менеджер" : c.type === "group" ? `Група · ${c.members.length} учасн.` : "Особисте повідомлення";

  function avatar(c, cls) {
    const bg = c.type === "general" ? "#0d7f66" : c.type === "announce" ? "#e07b39" : c.type === "channel" ? "#8d5fd3" : colorOf(c.name);
    const text = c.type === "announce" ? "📣" : c.type === "general" ? "З" : c.type === "channel" ? "#" : initials(c.name);
    return `<span class="ch-ava ${cls || ""}" style="background:${bg}">${esc(text)}</span>`;
  }

  async function call(op, extra) {
    const result = await api("chat", Object.assign({ op }, extra || {}));
    if (!result || result.error) throw new Error(result ? result.error : "Порожня відповідь сервера");
    return result;
  }

  // ---------- Список чатів ----------
  function sortedChats() {
    const pin = { announce: 0, general: 1 };
    return chats.slice().sort((a, b) => {
      const pa = a.type in pin ? pin[a.type] : 9, pb = b.type in pin ? pin[b.type] : 9;
      if (pa !== pb) return pa - pb;
      return ((b.last && b.last.time) || 0) - ((a.last && a.last.time) || 0) || a.name.localeCompare(b.name, "uk");
    });
  }

  function preview(c) {
    const l = c.last;
    if (!l) return c.desc ? esc(c.desc) : "Повідомлень поки немає";
    const body = l.deleted ? "Повідомлення видалено" : (l.photo && !l.text ? "📷 Фото" : (l.photo ? "📷 " : "") + l.text);
    const who = c.type === "direct" ? (isMe(l.from) ? "Ви: " : "") : (isMe(l.from) ? "Ви: " : short(l.from) + ": ");
    return esc(who + body);
  }

  function renderList() {
    badge();
    const el = tabEl && tabEl.querySelector("[data-list]");
    if (!el) return;
    const list = sortedChats();
    el.innerHTML = list.length ? list.map(c => {
      const unread = c.id === openId && visible() ? 0 : c.unread;
      return `<button type="button" class="ch-row ${c.id === openId ? "on" : ""}" data-chat="${esc(c.id)}">
        ${avatar(c)}
        <span class="ch-mid"><span class="ch-line"><b>${esc(c.type === "direct" ? short(c.name) : c.name)}</b><span class="ch-time">${c.last ? listTime(c.last.time) : ""}</span></span>
        <span class="ch-prev"><span>${preview(c)}</span>${unread ? `<i class="ch-bd">${unread > 99 ? "99+" : unread}</i>` : ""}</span></span>
      </button>`;
    }).join("") : `<div class="ch-empty">${loaded ? "Чатів немає" : "Завантаження…"}</div>`;
    badge();
  }

  // Лічильник на вкладці: червоний кружечок #chatBadge (якщо є в index.html), інакше «Чат (N)»
  function setBadge(total) {
    const dot = document.getElementById("chatBadge");
    if (dot) {
      dot.textContent = total ? (total > 99 ? "99+" : String(total)) : "";
      dot.style.display = total ? "" : "none";
      return;
    }
    const button = document.querySelector('#tabs [data-k="chat"]');
    if (button) button.textContent = total ? `Чат (${total > 99 ? "99+" : total})` : "Чат";
  }

  function badge() {
    setBadge(chats.reduce((s, c) => s + (c.id === openId && visible() ? 0 : c.unread), 0));
  }

  // ---------- Діалог ----------
  function renderHead() {
    const el = tabEl && tabEl.querySelector("[data-head]");
    const c = chatById(openId);
    if (!el) return;
    if (!c) { el.innerHTML = ""; return; }
    el.innerHTML = `<button type="button" class="ch-ib plain" data-act="back" aria-label="Назад">‹</button>
      ${avatar(c, "sm")}
      <button type="button" class="ch-hd" data-act="info"><b>${esc(c.type === "direct" ? short(c.name) : c.name)}</b><span class="ch-sub">${esc(typeSub(c))}</span></button>
      ${c.type === "group" || c.type === "channel" ? '<button type="button" class="ch-ib plain" data-act="info" aria-label="Про чат">ⓘ</button>' : ""}`;
  }

  function allMessages(id) { return (msgs[id] || []).concat(pending[id] || []); }

  function bubble(m, c, prev) {
    const mine = m.pending ? true : isMe(m.from);
    const gap = !prev || prev.from !== m.from || m.time - prev.time > 600000 || prev.deleted !== m.deleted;
    const showName = !mine && gap && c.type !== "direct";
    const photos = (m.photos || []).map(p => m.pending
      ? `<button type="button" data-view-src="${esc(p)}"><img src="${esc(p)}" alt=""></button>`
      : `<button type="button" data-ph="${m.id}:${esc(p)}" data-msg-photo="${m.id}:${esc(p)}">…</button>`).join("");
    const quote = m.quote ? `<span class="ch-q"><b>${esc(short(m.quote.from))}</b><span>${m.quote.photo && !m.quote.text ? "📷 Фото" : esc(m.quote.text)}</span></span>` : "";
    const body = m.deleted ? `<span class="ch-txt ch-del">Повідомлення видалено</span>`
      : `${quote}${photos ? `<span class="ch-ph ${photos.split("<button").length === 2 ? "one" : ""}">${photos}</span>` : ""}${m.text ? `<span class="ch-txt">${fmt(m.text)}</span>` : ""}`;
    const status = m.pending ? (m.state === "failed" ? " ❗" : " ⏳") : mine ? " ✓" : "";
    return `<div class="ch-m ${mine ? "me" : ""} ${m.state === "failed" ? "fail" : ""}">
      <div class="ch-b" role="button" tabindex="0" data-msg="${m.pending ? "p:" + esc(m.rid) : m.id}">
        ${showName ? `<span class="ch-who" style="color:${colorOf(m.from)}">${esc(short(m.from))}</span>` : ""}${body}
        <span class="ch-meta">${m.state === "failed" ? "Не надіслано. Натисніть" : clock(m.time)}${status}</span>
      </div></div>`;
  }

  function renderMsgs(keep) {
    const box = tabEl && tabEl.querySelector("[data-msgs]");
    const c = chatById(openId);
    if (!box || !c) return;
    const before = { top: box.scrollTop, height: box.scrollHeight, near: box.scrollHeight - box.scrollTop - box.clientHeight < 140 };
    const list = allMessages(openId);
    let html = "", prev = null, day = "";
    if (more[openId]) html += `<div class="ch-day"><span>Завантаження…</span></div>`;
    if (!list.length) html += `<div class="ch-empty">${msgs[openId] ? "Повідомлень поки немає. Напишіть першим!" : "Завантаження…"}</div>`;
    list.forEach(m => {
      const k = dayKey(m.time);
      if (k !== day) { day = k; html += `<div class="ch-day"><span>${esc(dayLabel(m.time))}</span></div>`; prev = null; }
      html += bubble(m, c, prev);
      prev = m;
    });
    box.innerHTML = html;
    if (keep === "bottom" || (keep !== "top" && before.near)) box.scrollTop = box.scrollHeight;
    else if (keep === "top") box.scrollTop = box.scrollHeight - before.height + before.top;
    else box.scrollTop = before.top;
    renderDown();
    loadVisiblePhotos();
  }

  function renderDown() {
    const box = tabEl && tabEl.querySelector("[data-msgs]");
    const old = tabEl && tabEl.querySelector("[data-down]");
    if (!box || !old) return;
    const away = box.scrollHeight - box.scrollTop - box.clientHeight > 220;
    if (!away) down = 0;
    old.hidden = !away;
    old.innerHTML = `↓${down ? `<i>${down}</i>` : ""}`;
  }

  function renderComp() {
    const el = tabEl && tabEl.querySelector("[data-comp]");
    const c = chatById(openId);
    if (!el) return;
    if (!c) { el.innerHTML = ""; return; }
    if (!c.canWrite) { el.innerHTML = `<div class="ch-ro">Писати в цьому чаті може лише менеджер АЗС</div>`; return; }
    const d = drafts[c.id] || (drafts[c.id] = { text: "", photos: [], reply: null });
    el.innerHTML = `
      ${d.reply ? `<div class="ch-bar"><div><b>${esc(short(d.reply.from))}</b>: ${esc(d.reply.text || "📷 Фото")}</div><button type="button" data-act="unreply" aria-label="Скасувати відповідь">✕</button></div>` : ""}
      ${d.photos.length ? `<div class="ch-pick">${d.photos.map((p, i) => `<button type="button" data-rm="${i}" aria-label="Прибрати фото"><img src="${p}" alt=""></button>`).join("")}</div>` : ""}
      <div class="ch-in-row">
        <label class="ch-attach" aria-label="Додати фото">📎<input type="file" accept="image/*" multiple data-file></label>
        <textarea rows="1" placeholder="Повідомлення" data-text maxlength="2000"></textarea>
        <button type="button" class="ch-send" data-act="send" aria-label="Надіслати">➤</button>
      </div>
      <div class="ch-err" data-cerr></div>`;
    const t = el.querySelector("[data-text]");
    t.value = d.text;
    grow(t);
  }

  function grow(t) { t.style.height = "auto"; t.style.height = Math.min(130, t.scrollHeight + 2) + "px"; }

  // Фото тягнемо з сервера лише для видимих повідомлень і запам’ятовуємо
  const photoCache = {};
  const photoBusy = {};
  function loadVisiblePhotos() {
    if (!tabEl) return;
    tabEl.querySelectorAll("[data-ph]").forEach(btn => {
      const key = btn.dataset.ph;
      if (photoCache[key]) { btn.innerHTML = `<img src="${photoCache[key]}" alt="">`; btn.dataset.src = photoCache[key]; return; }
      if (photoBusy[key]) return;
      photoBusy[key] = true;
      const [id, photoId] = key.split(":");
      const v = version;
      call("photo", { id: Number(id), photoId }).then(r => {
        if (v !== version) return;
        photoCache[key] = r.image;
        tabEl && tabEl.querySelectorAll("[data-ph]").forEach(b => {
          if (b.dataset.ph === key) { b.innerHTML = `<img src="${r.image}" alt="">`; b.dataset.src = r.image; }
        });
      }).catch(() => { photoBusy[key] = false; tabEl && tabEl.querySelectorAll("[data-ph]").forEach(b => { if (b.dataset.ph === key) b.textContent = "Не вдалося"; }); });
    });
  }

  // ---------- Дані ----------
  function addMessages(id, list) {
    const arr = msgs[id] || (msgs[id] = []);
    let added = 0;
    list.forEach(m => {
      if (!arr.some(x => x.id === m.id)) { arr.push(m); added++; }
      if (pending[id]) pending[id] = pending[id].filter(p => p.rid !== m.rid);
    });
    arr.sort((a, b) => a.id - b.id);
    return added;
  }

  function applyDeleted(id, ids) {
    (msgs[id] || []).forEach(m => {
      if (ids.indexOf(m.id) !== -1) { m.deleted = true; m.text = ""; m.photos = []; m.quote = null; }
    });
  }

  function markRead() {
    if (!openId || !visible() || document.hidden) return;
    const id = lastIdOf(openId);
    if (id > (readSent[openId] || 0) && id > (reads[openId] || 0)) {
      reads[openId] = id;
      const c = chatById(openId);
      if (c) c.unread = 0;
      schedule(250);
    }
  }

  function beep() {
    if (!sound || !audio) return;
    try {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = "sine"; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.25);
      o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.27);
    } catch (e) {}
  }

  async function poll() {
    if (!started || busy) return;
    busy = true;
    const v = version;
    const sendReads = Object.keys(reads).map(chat => ({ chat, id: reads[chat] }));
    const open = openId && visible() ? openId : null;
    const forced = forceOnce; forceOnce = false;
    const arr = open ? msgs[open] : null;
    try {
      const r = await call("poll", {
        seq, reads: sendReads, open,
        after: arr && arr.length ? arr[arr.length - 1].id : 0,
        from: arr && arr.length ? arr[0].id : 0,
        force: !loaded || forced
      });
      if (v !== version) return;
      sendReads.forEach(x => { readSent[x.chat] = Math.max(readSent[x.chat] || 0, x.id); if (reads[x.chat] === x.id) delete reads[x.chat]; });
      failed = "";
      if (!r.same) {
        const oldUnread = chats.reduce((s, c) => s + c.unread, 0);
        seq = r.seq;
        chats = r.chats;
        loaded = true;
        let incoming = 0;
        if (open && r.open) {
          const newer = r.open.messages.filter(m => !isMe(m.from)).length;
          const added = addMessages(open, r.open.messages);
          applyDeleted(open, r.open.deleted);
          incoming = newer;
          if (added || r.open.deleted.length) {
            const box = tabEl && tabEl.querySelector("[data-msgs]");
            const near = box && box.scrollHeight - box.scrollTop - box.clientHeight < 160;
            if (!near && newer) down += newer;
            renderMsgs(r.open.messages.some(m => isMe(m.from)) ? "bottom" : undefined);
          }
        }
        const total = chats.reduce((s, c) => s + (c.id === open ? 0 : c.unread), 0);
        if (incoming || total > oldUnread) beep();
        renderList(); renderHead();
        markRead();
      }
    } catch (e) {
      if (v !== version) return;
      failed = msgError(e);
    } finally {
      busy = false;
      renderBanner();
      if (v === version) schedule();
    }
  }

  function renderBanner() {
    const el = tabEl && tabEl.querySelector("[data-banner]");
    if (el) { el.hidden = !failed; el.textContent = failed ? failed + ". Пробуємо знову…" : ""; }
  }

  function schedule(ms) {
    clearTimeout(timer);
    if (!started) return;
    const wait = ms || (document.hidden ? SLOW : visible() ? (openId ? FAST : IDLE) : SLOW);
    timer = setTimeout(poll, failed && !ms ? 8000 : wait);
  }

  async function loadMore() {
    const arr = msgs[openId];
    if (!arr || !more[openId] || !arr.length || loadMore.busy) return;
    loadMore.busy = true;
    const id = openId, v = version;
    try {
      const r = await call("open", { chat: id, before: arr[0].id });
      if (v !== version) return;
      addMessages(id, r.messages);
      more[id] = r.more;
      if (openId === id) renderMsgs("top");
    } catch (e) {} finally { loadMore.busy = false; }
  }

  async function openChat(id) {
    const c = chatById(id);
    if (!c) return;
    openId = id; down = 0;
    const app = tabEl.querySelector(".ch-app");
    app.classList.add("ch-in");
    tabEl.querySelector("[data-conv-empty]").hidden = true;
    tabEl.querySelector("[data-conv]").hidden = false;
    renderList(); renderHead(); renderComp(); renderMsgs("bottom");
    fit();
    if (!msgs[id]) {
      const v = version;
      try {
        const r = await call("open", { chat: id });
        if (v !== version) return;
        addMessages(id, r.messages);
        more[id] = r.more;
      } catch (e) {
        if (v === version && openId === id) { failed = msgError(e); renderBanner(); msgs[id] = msgs[id] || []; }
      }
      if (openId === id) renderMsgs("bottom");
    }
    markRead();
    // повторне відкриття: дані в пам’яті могли застаріти, тож просимо сервер оновити їх одразу
    forceOnce = true;
    schedule(200);
  }

  function closeChat() {
    openId = null;
    const app = tabEl.querySelector(".ch-app");
    app.classList.remove("ch-in");
    tabEl.querySelector("[data-conv-empty]").hidden = false;
    tabEl.querySelector("[data-conv]").hidden = true;
    renderList();
  }

  // ---------- Надсилання ----------
  const newRid = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

  function send() {
    const c = chatById(openId);
    const d = c && drafts[c.id];
    if (!c || !d) return;
    const text = d.text.trim();
    if (!text && !d.photos.length) return;
    const item = { rid: newRid(), pending: true, state: "sending", chat: c.id, from: me(), time: Date.now(), text,
      photos: d.photos.slice(), reply: d.reply ? d.reply.id : 0,
      quote: d.reply ? { from: d.reply.from, text: d.reply.text, photo: !d.reply.text } : null };
    (pending[c.id] = pending[c.id] || []).push(item);
    drafts[c.id] = { text: "", photos: [], reply: null };
    renderComp(); renderMsgs("bottom");
    transmit(item);
    const t = tabEl.querySelector("[data-text]");
    if (t) t.focus({ preventScroll: true });
  }

  function transmit(item) {
    item.state = "sending";
    const v = version;
    chain = chain.then(async () => {
      if (v !== version) return;
      try {
        const r = await call("send", { chat: item.chat, text: item.text, photos: item.photos, replyTo: item.reply, requestId: item.rid });
        if (v !== version) return;
        addMessages(item.chat, [r.message]);
        pending[item.chat] = (pending[item.chat] || []).filter(p => p.rid !== item.rid);
        const c = chatById(item.chat);
        if (c) c.last = { id: r.message.id, from: r.message.from, time: r.message.time, text: r.message.text, photo: r.message.photos.length > 0, deleted: false };
        if (openId === item.chat) { renderMsgs("bottom"); markRead(); }
        renderList();
        schedule(400);
      } catch (e) {
        if (v !== version) return;
        item.state = "failed"; item.error = msgError(e);
        if (openId === item.chat) { renderMsgs(); const el = tabEl.querySelector("[data-cerr]"); if (el) el.textContent = item.error; }
      }
    });
  }

  // Зменшуємо фото перед відправкою
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Не вдалося відкрити фото")); };
      img.src = url;
    });
  }

  async function addPhotos(input) {
    const d = drafts[openId];
    if (!d) return;
    const files = Array.from(input.files || []);
    input.value = "";
    const id = openId;
    for (const file of files) {
      if (d.photos.length >= 4) break;
      try { d.photos.push(await shrink(file)); } catch (e) { const el = tabEl.querySelector("[data-cerr]"); if (el) el.textContent = msgError(e); }
    }
    if (openId === id) { const text = tabEl.querySelector("[data-text]"); if (text) d.text = text.value; renderComp(); }
  }

  // ---------- Вікна ----------
  function closeSheet() {
    document.querySelectorAll(".ch-view").forEach(x => x.remove());
    if (sheet) { sheet.remove(); sheet = null; document.body.style.overflow = ""; }
  }

  function showSheet(html) {
    closeSheet();
    sheet = document.createElement("div");
    sheet.className = "ch-sheet-bg";
    sheet.innerHTML = `<div class="ch-sheet" role="dialog">${html}<button type="button" class="ch-act" data-sheet="close">Закрити</button></div>`;
    sheet.addEventListener("click", e => { if (e.target === sheet) closeSheet(); });
    document.body.appendChild(sheet);
    document.body.style.overflow = "hidden";
    return sheet;
  }

  function enlarge(src) {
    const view = document.createElement("div");
    view.className = "ch-view";
    view.innerHTML = `<img src="${esc(src)}" alt="Фото">`;
    view.onclick = () => view.remove();
    document.body.appendChild(view);
  }

  function messageSheet(key) {
    let m;
    if (String(key).startsWith("p:")) {
      m = (pending[openId] || []).find(p => "p:" + p.rid === key);
      if (!m) return;
      const s = showSheet(`<h3>Повідомлення не надіслано</h3><div class="ch-sub" style="white-space:normal">${esc(m.error || "Спробуйте ще раз")}</div>
        <button type="button" class="ch-act main" data-sheet="retry" data-rid="${esc(m.rid)}">Надіслати ще раз</button>
        <button type="button" class="ch-act red" data-sheet="discard" data-rid="${esc(m.rid)}">Видалити</button>`);
      return s;
    }
    m = (msgs[openId] || []).find(x => String(x.id) === String(key));
    const c = chatById(openId);
    if (!m || !c || m.deleted) return;
    const canDelete = isMe(m.from) || (isManager() && ["general", "announce", "channel"].indexOf(c.type) !== -1);
    showSheet(`<h3>${esc(short(m.from))} · ${esc(clock(m.time))}</h3>
      ${c.canWrite ? `<button type="button" class="ch-act" data-sheet="reply" data-id="${m.id}">↩ Відповісти</button>` : ""}
      ${m.text ? `<button type="button" class="ch-act" data-sheet="copy" data-id="${m.id}">📋 Копіювати текст</button>` : ""}
      ${canDelete ? `<button type="button" class="ch-act red" data-sheet="delete" data-id="${m.id}">🗑 Видалити</button>` : ""}`);
  }

  async function ensurePeople() {
    if (people) return people;
    people = (await call("people")).people.filter(p => !isMe(p.name));
    return people;
  }

  function peopleHtml(list, mode, selected) {
    return list.map(p => mode === "check"
      ? `<label class="ch-pp"><input type="checkbox" value="${esc(p.name)}" ${selected && selected.indexOf(p.name) !== -1 ? "checked" : ""}><span>${esc(short(p.name))} <em>${esc(p.role)}</em></span></label>`
      : `<button type="button" class="ch-pp" data-pick="${esc(p.name)}"><span class="ch-ava sm" style="background:${colorOf(p.name)}">${esc(initials(p.name))}</span><span>${esc(short(p.name))} <em>${esc(p.role)}</em></span></button>`).join("");
  }

  function filterPeople(root) {
    const q = (root.querySelector("[data-q]") || {}).value;
    const text = String(q || "").trim().toLowerCase();
    root.querySelectorAll(".ch-pp").forEach(x => { x.hidden = !!text && !x.textContent.toLowerCase().includes(text); });
  }

  async function newMenu() {
    showSheet(`<h3>Новий чат</h3>
      <button type="button" class="ch-act" data-sheet="direct">💬 Особисте повідомлення</button>
      <button type="button" class="ch-act" data-sheet="group">👥 Нова група</button>
      ${isManager() ? '<button type="button" class="ch-act" data-sheet="channel">📣 Новий канал</button>' : ""}`);
  }

  async function directSheet() {
    const s = showSheet(`<h3>З ким поговорити?</h3><input type="text" placeholder="Пошук" data-q><div class="ch-ppl" data-people>Завантаження…</div>`);
    try {
      const list = await ensurePeople();
      s.querySelector("[data-people]").innerHTML = peopleHtml(list, "pick");
    } catch (e) { s.querySelector("[data-people]").innerHTML = `<div class="ch-err">${esc(msgError(e))}</div>`; }
  }

  async function groupSheet() {
    const s = showSheet(`<h3>Нова група</h3>
      <label class="ch-l">Назва групи</label><input type="text" maxlength="40" data-name placeholder="Наприклад: Ранкова зміна">
      <label class="ch-l">Учасники</label><input type="text" placeholder="Пошук" data-q><div class="ch-ppl" data-people>Завантаження…</div>
      <div class="ch-err" data-serr></div>
      <button type="button" class="ch-act main" data-sheet="mkgroup">Створити групу</button>`);
    try {
      const list = await ensurePeople();
      s.querySelector("[data-people]").innerHTML = peopleHtml(list, "check");
    } catch (e) { s.querySelector("[data-people]").innerHTML = `<div class="ch-err">${esc(msgError(e))}</div>`; }
  }

  function channelSheet() {
    showSheet(`<h3>Новий канал</h3>
      <label class="ch-l">Назва каналу</label><input type="text" maxlength="40" data-name placeholder="Наприклад: Акції та ціни">
      <label class="ch-l">Опис (необов’язково)</label><input type="text" maxlength="200" data-desc>
      <div class="ch-err" data-serr></div>
      <button type="button" class="ch-act main" data-sheet="mkchannel">Створити канал</button>`);
  }

  async function infoSheet() {
    const c = chatById(openId);
    if (!c || (c.type !== "group" && c.type !== "channel")) return;
    if (c.type === "channel") {
      showSheet(`<h3>${esc(c.name)}</h3><div class="ch-sub" style="white-space:normal">${esc(c.desc || "Канал: пише лише менеджер АЗС")}</div>
        ${c.canManage ? '<button type="button" class="ch-act red" data-sheet="archive">Видалити канал</button>' : ""}`);
      return;
    }
    const members = c.members.map(n => `<div class="ch-pp"><span class="ch-ava sm" style="background:${colorOf(n)}">${esc(initials(n))}</span>
      <span>${esc(short(n))}${n === c.creator ? " <em>автор</em>" : ""}${isMe(n) ? " <em>ви</em>" : ""}</span>
      ${c.canManage && n !== c.creator ? `<button type="button" class="ch-act red" style="width:auto;margin:0;padding:6px 12px;min-height:0" data-sheet="remove" data-who="${esc(n)}">Прибрати</button>` : ""}</div>`).join("");
    showSheet(`<h3>${esc(c.name)}</h3>
      ${c.canManage ? `<label class="ch-l">Назва</label><input type="text" maxlength="40" data-name value="${esc(c.name)}"><button type="button" class="ch-act" data-sheet="rename">Зберегти назву</button>` : ""}
      <label class="ch-l">Учасники (${c.members.length})</label><div class="ch-ppl">${members}</div>
      ${c.canManage ? '<button type="button" class="ch-act" data-sheet="addmore">+ Додати учасників</button>' : ""}
      <div class="ch-err" data-serr></div>
      ${c.canManage ? '<button type="button" class="ch-act red" data-sheet="archive">Видалити групу</button>'
        : '<button type="button" class="ch-act red" data-sheet="leave">Вийти з групи</button>'}`);
  }

  async function addSheet() {
    const c = chatById(openId);
    const s = showSheet(`<h3>Додати до групи</h3><input type="text" placeholder="Пошук" data-q><div class="ch-ppl" data-people>Завантаження…</div>
      <div class="ch-err" data-serr></div><button type="button" class="ch-act main" data-sheet="doadd">Додати</button>`);
    try {
      const list = (await ensurePeople()).filter(p => c.members.indexOf(p.name) === -1);
      s.querySelector("[data-people]").innerHTML = list.length ? peopleHtml(list, "check") : '<div class="ch-empty">Усі вже в групі</div>';
    } catch (e) { s.querySelector("[data-people]").innerHTML = `<div class="ch-err">${esc(msgError(e))}</div>`; }
  }

  // Виконує серверну дію з вікна й показує помилку в ньому
  async function sheetCall(button, op, payload, done) {
    const err = sheet && sheet.querySelector("[data-serr]");
    if (err) err.textContent = "";
    button.disabled = true;
    const v = version;
    try {
      const r = await call(op, payload);
      if (v !== version) return;
      if (r.seq) seq = 0; // примусове оновлення списку
      await done(r);
    } catch (e) {
      if (v !== version) return;
      const el = sheet && sheet.querySelector("[data-serr]");
      if (el) el.textContent = msgError(e);
    } finally { button.disabled = false; }
  }

  async function refreshNow() { seq = 0; clearTimeout(timer); while (busy) await new Promise(r => setTimeout(r, 50)); await poll(); }

  async function onSheet(button) {
    const d = button.dataset;
    const c = chatById(openId);
    switch (d.sheet) {
      case "close": closeSheet(); break;
      case "direct": directSheet(); break;
      case "group": groupSheet(); break;
      case "channel": channelSheet(); break;
      case "reply": {
        const m = (msgs[openId] || []).find(x => String(x.id) === d.id);
        if (m) { drafts[openId].reply = { id: m.id, from: m.from, text: m.text.slice(0, 90) }; closeSheet(); renderComp(); const t = tabEl.querySelector("[data-text]"); if (t) t.focus(); }
        break;
      }
      case "copy": {
        const m = (msgs[openId] || []).find(x => String(x.id) === d.id);
        try { await navigator.clipboard.writeText(m.text); } catch (e) {}
        closeSheet();
        break;
      }
      case "delete":
        if (!button.dataset.sure) { button.dataset.sure = "1"; button.textContent = "Точно видалити?"; break; }
        sheetCall(button, "delete", { id: Number(d.id) }, async () => {
          applyDeleted(openId, [Number(d.id)]); closeSheet(); renderMsgs(); refreshNow();
        });
        break;
      case "retry": {
        const m = (pending[openId] || []).find(p => p.rid === d.rid);
        closeSheet();
        if (m) { renderMsgs(); transmit(m); }
        break;
      }
      case "discard":
        pending[openId] = (pending[openId] || []).filter(p => p.rid !== d.rid);
        closeSheet(); renderMsgs();
        break;
      case "mkgroup": {
        const members = Array.from(sheet.querySelectorAll(".ch-ppl input:checked")).map(i => i.value);
        sheetCall(button, "createGroup", { name: sheet.querySelector("[data-name]").value, members }, async r => {
          closeSheet(); await refreshNow(); openChat(r.chat.id);
        });
        break;
      }
      case "mkchannel":
        sheetCall(button, "createChannel", { name: sheet.querySelector("[data-name]").value, desc: sheet.querySelector("[data-desc]").value }, async r => {
          closeSheet(); await refreshNow(); openChat(r.chat.id);
        });
        break;
      case "rename":
        sheetCall(button, "editGroup", { chat: c.id, name: sheet.querySelector("[data-name]").value }, async () => { closeSheet(); await refreshNow(); });
        break;
      case "remove":
        sheetCall(button, "editGroup", { chat: c.id, remove: [d.who] }, async () => { closeSheet(); await refreshNow(); infoSheet(); });
        break;
      case "addmore": addSheet(); break;
      case "doadd": {
        const add = Array.from(sheet.querySelectorAll(".ch-ppl input:checked")).map(i => i.value);
        if (!add.length) { sheet.querySelector("[data-serr]").textContent = "Оберіть кого додати"; break; }
        sheetCall(button, "editGroup", { chat: c.id, add }, async () => { closeSheet(); await refreshNow(); infoSheet(); });
        break;
      }
      case "leave":
      case "archive":
        if (!button.dataset.sure) { button.dataset.sure = "1"; button.textContent = "Точно? Натисніть ще раз"; break; }
        sheetCall(button, d.sheet, { chat: c.id }, async () => { closeSheet(); closeChat(); await refreshNow(); });
        break;
    }
  }

  // ---------- Події ----------
  function onClick(e) {
    if (audio === null) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (x) { audio = false; } }
    const t = e.target.closest("button, label, [data-msg]");
    if (!t) return;
    const d = t.dataset;
    if (d.chat) openChat(d.chat);
    else if (d.act === "back") closeChat();
    else if (d.act === "info") infoSheet();
    else if (d.act === "new") newMenu();
    else if (d.act === "sound") { sound = !sound; try { localStorage.setItem("awogi_chat_sound", sound ? "1" : "0"); } catch (x) {} t.textContent = sound ? "🔔" : "🔕"; }
    else if (d.act === "send") send();
    else if (d.act === "unreply") { drafts[openId].reply = null; renderComp(); }
    else if (d.act === "down") { const b = tabEl.querySelector("[data-msgs]"); b.scrollTop = b.scrollHeight; down = 0; renderDown(); }
    else if (d.rm !== undefined) { const dr = drafts[openId]; dr.text = tabEl.querySelector("[data-text]").value; dr.photos.splice(Number(d.rm), 1); renderComp(); }
    else if (d.viewSrc) enlarge(d.viewSrc);
    else if (d.msgPhoto) { if (t.dataset.src) enlarge(t.dataset.src); }
    else if (d.msg) messageSheet(d.msg);
  }

  function onInput(e) {
    if (e.target.matches("[data-text]")) { drafts[openId].text = e.target.value; grow(e.target); }
  }

  function onKey(e) {
    if (e.target.matches("[data-text]") && e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer:fine)").matches) {
      e.preventDefault(); send();
    }
  }

  function onChange(e) { if (e.target.matches("[data-file]")) addPhotos(e.target); }

  const onSheetEvent = e => {
    const b = e.target.closest("button");
    if (b && b.dataset.sheet) onSheet(b);
    else if (b && b.dataset.pick) {
      sheetCall(b, "createDirect", { with: b.dataset.pick }, async r => { closeSheet(); await refreshNow(); openChat(r.chat.id); });
    }
  };
  document.addEventListener("click", e => { if (sheet && sheet.contains(e.target)) onSheetEvent(e); });
  document.addEventListener("input", e => { if (sheet && sheet.contains(e.target) && e.target.matches("[data-q]")) filterPeople(sheet); });

  // Висота чату = екран мінус усе над ним (з урахуванням клавіатури на iOS)
  function fit() {
    const app = tabEl && tabEl.querySelector(".ch-app");
    if (!app || !visible()) return;
    const viewH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const hdr = document.querySelector("header");
    const top = Math.max(app.getBoundingClientRect().top, hdr ? hdr.getBoundingClientRect().bottom : 0);
    app.style.height = Math.max(360, Math.round(viewH - top - 10)) + "px";
    app.classList.toggle("ch-wide", app.parentElement.clientWidth >= 680);
  }

  function build(el) {
    el.innerHTML = `<div class="ch-app">
      <aside class="ch-list">
        <div class="ch-top"><h2>Чат</h2><button type="button" class="ch-ib plain" data-act="sound" aria-label="Звук">${sound ? "🔔" : "🔕"}</button><button type="button" class="ch-ib" data-act="new" aria-label="Новий чат">＋</button></div>
        <div class="ch-banner ch-err" data-banner hidden style="padding:6px 14px"></div>
        <div class="ch-rows" data-list></div>
      </aside>
      <section class="ch-conv">
        <div class="ch-empty" data-conv-empty style="margin:auto">Оберіть чат ліворуч</div>
        <div class="ch-convin" data-conv hidden>
          <div class="ch-top" data-head></div>
          <div class="ch-wrap"><div class="ch-msgs" data-msgs></div><button type="button" class="ch-down" data-act="down" data-down hidden>↓</button></div>
          <div class="ch-comp" data-comp></div>
        </div>
      </section>
    </div>`;
    el.onclick = onClick; el.oninput = onInput; el.onkeydown = onKey; el.onchange = onChange;
    const msgsEl = el.querySelector("[data-msgs]");
    msgsEl.addEventListener("scroll", () => { renderDown(); if (msgsEl.scrollTop < 70) loadMore(); if (msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 40) markRead(); });
  }

  window.addEventListener("resize", () => fit());
  if (window.visualViewport) window.visualViewport.addEventListener("resize", () => fit());
  document.addEventListener("visibilitychange", () => { if (started && !document.hidden) { clearTimeout(timer); poll(); } });

  return {
    // Після входу: рахуємо непрочитані для кнопки вкладки
    start() { started = true; schedule(50); },
    mount(el) {
      started = true;
      if (tabEl !== el || !el.querySelector(".ch-app")) { tabEl = el; build(el); }
      fit(); renderList(); renderBanner();
      if (openId) { const c = chatById(openId); if (c) { el.querySelector(".ch-app").classList.add("ch-in"); el.querySelector("[data-conv-empty]").hidden = true; el.querySelector("[data-conv]").hidden = false; renderHead(); renderComp(); renderMsgs("bottom"); markRead(); } }
      clearTimeout(timer); poll();
      setTimeout(fit, 150);
    },
    reset() {
      version++;
      clearTimeout(timer);
      closeSheet();
      started = false; busy = false; chats = []; seq = 0; openId = null; msgs = {}; more = {}; pending = {}; drafts = {};
      people = null; reads = {}; readSent = {}; failed = ""; loaded = false; down = 0; chain = Promise.resolve();
      Object.keys(photoCache).forEach(k => delete photoCache[k]);
      Object.keys(photoBusy).forEach(k => delete photoBusy[k]);
      if (tabEl) tabEl.innerHTML = "";
      tabEl = null;
      setBadge(0);
    }
  };
})();
