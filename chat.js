/* chat.js — вкладка «Чат» (чистий JS, стилі вбудовані)
 * Підключення: Chat.init(document.getElementById('tab-chat')); при відкритті вкладки Chat.show(), при закритті Chat.hide().
 */
(function () {
  'use strict';

  // ====== НАЛАШТУВАННЯ (підігнати під ваш застосунок) ======
  const CFG = window.ChatConfig = Object.assign({
    // ① як викликати сервер (Apps Script). Підлаштуйте під ваш існуючий виклик.
    call: async function (action, payload) {
      const r = await fetch(window.SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: action, user: CFG.user() }, payload || {}))
      });
      return r.json();
    },
    // ② ім'я поточного працівника
    user: function () { const u = window.currentUser; return u && (u.name || u); },
    // ③ лічильник на кнопці вкладки: елемент з id="chatBadge"
    onBadge: function (n) {
      const el = document.getElementById('chatBadge');
      if (el) { el.textContent = n > 99 ? '99+' : n; el.style.display = n ? '' : 'none'; }
    }
  }, window.ChatConfig || {});

  const OPEN_MS = 3000, IDLE_MS = 30000;
  const PAT_L = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='90'%3E%3Cg fill='none' stroke='%23000' stroke-opacity='.07' stroke-width='1.6' stroke-linecap='round'%3E%3Ccircle cx='15' cy='18' r='5'/%3E%3Cpath d='M55 12l6 10M61 12l-6 10M70 55c4-8 12-8 14 0M16 62h8M20 58v8'/%3E%3Crect x='45' y='60' width='10' height='10' rx='3'/%3E%3C/g%3E%3C/svg%3E\")";
  const PAT_D = PAT_L.replace('%23000', '%23fff').replace('.07', '.05');

  const CSS = `
.ch-root{--panel:#fff;--txt:#111;--sub:#707579;--line:#e4e6e8;--acc:#3390ec;--me:#e1f6c9;--other:#fff;--bad:#e53935;--hov:#f2f4f6;
--bgc:linear-gradient(160deg,#cfe3c4,#e6efd6 50%,#c9dfe6);--pat:${PAT_L};
display:flex;height:calc(100dvh - var(--ch-offset,130px));min-height:420px;background:var(--panel);color:var(--txt);
font:15px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;border-radius:12px;overflow:hidden;position:relative}
.ch-root.ch-dark{--panel:#17212b;--txt:#e8eef4;--sub:#7f91a4;--line:#0e1621;--acc:#5eb5f7;--me:#2b5278;--other:#182533;--hov:#202b36;
--bgc:linear-gradient(160deg,#0e1621,#15202e);--pat:${PAT_D}}
.ch-root *{box-sizing:border-box}
.ch-list{width:340px;flex:none;border-right:1px solid var(--line);display:flex;flex-direction:column;min-width:0}
.ch-h{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line);font-size:17px}
.ch-h b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ch-h small{display:block;color:var(--sub);font-size:12px;font-weight:400}
.ch-ic{border:0;background:none;color:var(--acc);font-size:22px;line-height:1;cursor:pointer;padding:6px 8px;border-radius:8px}
.ch-ic:hover{background:var(--hov)}
.ch-list-items{flex:1;overflow-y:auto}
.ch-it{display:flex;gap:10px;padding:10px 14px;cursor:pointer;align-items:center}
.ch-it:hover{background:var(--hov)}.ch-it.on{background:var(--acc);color:#fff}
.ch-it.on .ch-it-t span,.ch-it.on .ch-it-b span{color:#ffffffcc}
.ch-av{width:46px;height:46px;border-radius:50%;flex:none;display:grid;place-items:center;color:#fff;font-weight:600;font-size:17px}
.ch-it-m{flex:1;min-width:0}
.ch-it-t,.ch-it-b{display:flex;justify-content:space-between;gap:8px;align-items:center}
.ch-it-t b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ch-it-t span{font-size:12px;color:var(--sub);flex:none}
.ch-it-b span{color:var(--sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}
.ch-bd{background:var(--acc);color:#fff;border-radius:11px;min-width:22px;height:22px;padding:0 6px;font-size:12px;font-style:normal;display:grid;place-items:center;flex:none}
.ch-it.on .ch-bd{background:#fff;color:var(--acc)}
.ch-pane{flex:1;display:flex;flex-direction:column;min-width:0;background:var(--bgc)}
.ch-pane .ch-h{background:var(--panel)}
.ch-empty{margin:auto;color:var(--sub);background:#0003;padding:6px 14px;border-radius:14px;color:#fff}
.ch-msgs{flex:1;overflow-y:auto;padding:10px 12px;background-image:var(--pat);display:flex;flex-direction:column;gap:3px;-webkit-overflow-scrolling:touch}
.ch-day{align-self:center;background:#0004;color:#fff;font-size:12px;padding:2px 10px;border-radius:12px;margin:8px 0}
.ch-m{max-width:min(78%,520px);align-self:flex-start}.ch-m.me{align-self:flex-end}
.ch-b{background:var(--other);padding:6px 10px 4px;border-radius:14px 14px 14px 4px;box-shadow:0 1px 1px #0002;position:relative;word-wrap:break-word;overflow-wrap:anywhere}
.ch-m.me .ch-b{background:var(--me);border-radius:14px 14px 4px 14px}
.ch-m.sel .ch-b{outline:2px solid var(--acc)}
.ch-au{font-size:13px;font-weight:600;margin-bottom:1px}
.ch-tx{white-space:pre-wrap}.ch-del{color:var(--sub);font-style:italic}
.ch-rp{border-left:3px solid var(--acc);padding:1px 8px;margin:2px 0 4px;font-size:13px;color:var(--sub);background:#00000010;border-radius:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ch-im{display:block;max-width:100%;max-height:300px;border-radius:10px;margin:2px 0;cursor:zoom-in;background:#0001;min-width:120px;min-height:80px;object-fit:cover}
.ch-tm{float:right;margin:4px 0 0 10px;font-size:11px;color:var(--sub);line-height:1}
.ch-m.fail .ch-b{background:#ffd9d6;color:#900}.ch-root.ch-dark .ch-m.fail .ch-b{background:#5a2323;color:#fff}
.ch-acts{display:flex;gap:6px;margin-top:4px;flex-wrap:wrap}.ch-m.me .ch-acts{justify-content:flex-end}
.ch-acts button{border:0;background:var(--panel);color:var(--txt);padding:6px 12px;border-radius:14px;font-size:13px;cursor:pointer;box-shadow:0 1px 2px #0003}
.ch-acts .bad{color:var(--bad)}
.ch-bar{display:flex;align-items:center;gap:8px;padding:6px 12px;background:var(--panel);border-top:1px solid var(--line);font-size:13px}
.ch-bar div{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-left:3px solid var(--acc);padding-left:8px;color:var(--sub)}
.ch-bar img{height:44px;border-radius:6px}
.ch-ro{padding:14px;text-align:center;background:var(--panel);color:var(--sub);border-top:1px solid var(--line)}
.ch-cmp{display:flex;align-items:flex-end;gap:6px;padding:8px;background:var(--panel);border-top:1px solid var(--line)}
.ch-cmp textarea{flex:1;resize:none;border:1px solid var(--line);background:var(--hov);color:var(--txt);border-radius:20px;padding:9px 14px;font:inherit;max-height:120px;outline:none}
.ch-cmp textarea:focus{border-color:var(--acc)}
.ch-send{width:42px;height:42px;border-radius:50%;border:0;background:var(--acc);color:#fff;font-size:18px;cursor:pointer;flex:none}
.ch-ov{position:absolute;inset:0;background:#0008;display:none;align-items:center;justify-content:center;z-index:5;padding:14px}
.ch-ov.on{display:flex}
.ch-md{background:var(--panel);border-radius:16px;width:min(420px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden}
.ch-md h3{margin:0;padding:14px 16px;font-size:17px}
.ch-mb{padding:0 16px 8px;overflow-y:auto}
.ch-mb input[type=text]{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--hov);color:var(--txt);font:inherit;margin-bottom:8px}
.ch-mb label{display:flex;gap:10px;align-items:center;padding:8px 2px;cursor:pointer}
.ch-mb .opt{display:block;width:100%;text-align:left;border:0;background:var(--hov);color:var(--txt);padding:12px;border-radius:10px;margin-bottom:6px;font:inherit;cursor:pointer}
.ch-mf{display:flex;gap:8px;justify-content:flex-end;padding:10px 16px 14px}
.ch-mf button{border:0;padding:9px 16px;border-radius:10px;font:inherit;cursor:pointer;background:var(--hov);color:var(--txt)}
.ch-mf .ok{background:var(--acc);color:#fff}
.ch-lb img{max-width:100%;max-height:100%;border-radius:8px}
.ch-err{color:var(--bad);font-size:13px;padding:0 16px 6px}
@media(max-width:699px){.ch-list{width:100%;border:0}.ch-root.has-chat .ch-list{display:none}.ch-root:not(.has-chat) .ch-pane{display:none}.ch-m{max-width:86%}}
@media(min-width:700px){.ch-back{display:none}}
`;

  // ====== СТАН ======
  const S = { root: null, me: '', manager: false, users: [], chats: [], cur: null, box: {}, sel: null, reply: null, photo: null,
              tOpen: null, tIdle: null, shown: false, beat: 0, busy: false };
  const COLORS = ['#e17076', '#7bc862', '#e5ca77', '#65aadd', '#a695e7', '#ee7aae', '#6ec9cb', '#faa774'];

  // ====== УТИЛІТИ ======
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hm = ts => new Date(ts).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
  const dayKey = ts => new Date(ts).toDateString();
  function dayLabel(ts) {
    const d = new Date(ts), n = new Date();
    if (d.toDateString() === n.toDateString()) return 'Сьогодні';
    if (d.toDateString() === new Date(n - 864e5).toDateString()) return 'Вчора';
    return d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
  }
  function shortTime(ts) {
    if (!ts) return '';
    return dayKey(ts) === new Date().toDateString() ? hm(ts) : new Date(ts).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' });
  }
  function colorOf(name) { let h = 0; String(name).split('').forEach(c => h = (h * 31 + c.charCodeAt(0)) >>> 0); return COLORS[h % COLORS.length]; }
  const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const chat = () => S.chats.find(c => c.id === S.cur);
  const box = id => S.box[id || S.cur] || (S.box[id || S.cur] = { msgs: [], pend: [], more: true, ver: '' });
  const $ = sel => S.root.querySelector(sel);
  const wide = () => window.matchMedia('(min-width:700px)').matches;

  async function api(a, p) {
    const r = await CFG.call(a, p);
    if (!r || r.ok === false) throw new Error((r && r.error) || 'Помилка зв’язку');
    return r;
  }
  function isDark() {
    const d = document.documentElement, b = document.body;
    const has = k => d.classList.contains(k) || b.classList.contains(k);
    if (has('dark') || d.dataset.theme === 'dark' || b.dataset.theme === 'dark') return true;
    if (has('light') || d.dataset.theme === 'light' || b.dataset.theme === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function beep() {
    try {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      const c = S.ac || (S.ac = new A()), o = c.createOscillator(), g = c.createGain();
      o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.05;
      o.start(); o.stop(c.currentTime + 0.12);
    } catch (e) {}
  }

  // ====== СПИСОК ЧАТІВ ======
  async function loadList() {
    try {
      const r = await api('chat_list');
      S.me = r.me; S.manager = r.manager; S.users = r.users; S.chats = r.chats;
      CFG.onBadge(S.chats.reduce((s, c) => s + c.unread, 0));
      if (S.root) { renderList(); if (S.cur) renderHead(); }
    } catch (e) {}
  }
  function avatar(c) {
    const ic = { general: '👥', announce: '📢', channel: '📣' }[c.type];
    return `<div class="ch-av" style="background:${colorOf(c.name)}">${ic || esc(initials(c.name))}</div>`;
  }
  function preview(c) {
    if (!c.last.ts) return c.desc || 'Немає повідомлень';
    const who = c.last.author === S.me ? 'Ви: ' : (c.type === 'direct' || c.type === 'announce' || c.type === 'channel' ? '' : c.last.author + ': ');
    return who + c.last.text;
  }
  function renderList() {
    const pin = c => (c.type === 'general' ? 0 : c.type === 'announce' ? 1 : 2);
    const arr = S.chats.slice().sort((a, b) => pin(a) - pin(b) || b.last.ts - a.last.ts);
    $('.ch-list-items').innerHTML = arr.map(c =>
      `<div class="ch-it ${c.id === S.cur ? 'on' : ''}" data-id="${esc(c.id)}">${avatar(c)}<div class="ch-it-m">
<div class="ch-it-t"><b>${esc(c.name)}</b><span>${shortTime(c.last.ts)}</span></div>
<div class="ch-it-b"><span>${esc(preview(c))}</span>${c.unread ? `<i class="ch-bd">${c.unread}</i>` : ''}</div></div></div>`).join('')
      || '<div class="ch-empty" style="margin:20px">Завантаження…</div>';
  }

  // ====== ВІДКРИТИЙ ЧАТ ======
  function subtitle(c) {
    if (c.type === 'general') return 'Усі працівники';
    if (c.type === 'announce') return 'Канал · пише менеджер';
    if (c.type === 'channel') return 'Канал · ' + (c.desc || 'пише менеджер');
    if (c.type === 'group') return c.members.length + ' учасн.';
    return '';
  }
  function renderHead() {
    const c = chat(); if (!c) return;
    const canManage = c.type === 'group' && (c.creator === S.me || S.manager);
    $('.ch-pane .ch-h').innerHTML = `<button class="ch-ic ch-back" data-a="back">‹</button>${avatar(c).replace('ch-av"', 'ch-av" style="width:38px;height:38px;font-size:15px;')}
<b>${esc(c.name)}<small>${esc(subtitle(c))}</small></b>${canManage ? '<button class="ch-ic" data-a="members" title="Учасники">👥</button>' : ''}`;
  }
  async function openChat(id) {
    S.cur = id; S.sel = null; S.reply = null; S.photo = null;
    S.root.classList.add('has-chat');
    const c = chat(); if (!c) return;
    $('.ch-pane').innerHTML = `<div class="ch-h"></div><div class="ch-msgs"></div><div class="ch-dock"></div>`;
    renderHead(); renderDock(); renderList();
    const b = box(id);
    $('.ch-msgs').addEventListener('scroll', onScroll);
    renderMsgs(true);
    try {
      if (!b.msgs.length) {
        const r = await api('chat_history', { chatId: id, before: 0 });
        b.msgs = r.msgs; b.more = r.more;
      }
    } catch (e) { toastErr('Не вдалося завантажити чат'); }
    if (S.cur === id) { renderMsgs(true); markRead(); schedule(); }
  }
  function closeChat() {
    S.cur = null; S.root.classList.remove('has-chat');
    $('.ch-pane').innerHTML = '<div class="ch-empty">Оберіть чат</div>';
    renderList(); schedule();
  }
  function toastErr(t) { const m = $('.ch-msgs'); if (m) { /* тихо: помилка зникне при наступному опитуванні */ } console.warn(t); }

  function renderDock() {
    const c = chat(), d = $('.ch-dock'); if (!c || !d) return;
    if (!c.canWrite) { d.innerHTML = '<div class="ch-ro">Писати тут може лише менеджер</div>'; return; }
    let bar = '';
    if (S.reply) bar += `<div class="ch-bar"><div>↩ ${esc(S.reply.a)}: ${esc(S.reply.t)}</div><button class="ch-ic" data-a="cancel-reply">✕</button></div>`;
    if (S.photo) bar += `<div class="ch-bar"><img src="${S.photo}"><div>Фото додано</div><button class="ch-ic" data-a="cancel-photo">✕</button></div>`;
    d.innerHTML = `${bar}<div class="ch-cmp"><button class="ch-ic" data-a="attach" title="Фото">📎</button>
<textarea rows="1" placeholder="Повідомлення"></textarea><button class="ch-send" data-a="send">➤</button>
<input type="file" accept="image/*" hidden></div>`;
    const ta = d.querySelector('textarea');
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; });
    ta.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && !window.matchMedia('(pointer:coarse)').matches) { e.preventDefault(); send(); }
    });
    d.querySelector('input[type=file]').addEventListener('change', onFile);
  }

  // ====== ПОВІДОМЛЕННЯ ======
  function items(b) {
    const mine = b.pend.map(p => Object.assign({ key: p.cid }, p));
    return b.msgs.map(m => Object.assign({ key: String(m.id), state: 'ok' }, m)).concat(mine);
  }
  function renderMsgs(stick) {
    const c = chat(), el = $('.ch-msgs'); if (!c || !el) return;
    const b = box();
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    let last = '', html = '';
    items(b).forEach(m => {
      const dk = dayKey(m.ts);
      if (dk !== last) { html += `<div class="ch-day">${dayLabel(m.ts)}</div>`; last = dk; }
      const me = m.author === S.me, sel = S.sel === m.key;
      const showAu = !me && ['general', 'group'].indexOf(c.type) >= 0;
      const st = m.state === 'pend' ? ' ⏳' : m.state === 'fail' ? ' ⚠' : '';
      let acts = '';
      if (sel) {
        if (m.state === 'fail') acts = '<button data-a="retry">Повторити</button><button class="bad" data-a="drop">Скасувати</button>';
        else if (m.state === 'ok' && !m.del) {
          if (c.canWrite) acts += '<button data-a="reply">Відповісти</button>';
          if (me || S.manager) acts += '<button class="bad" data-a="del">Видалити</button>';
        }
      }
      html += `<div class="ch-m ${me ? 'me' : ''} ${m.state === 'fail' ? 'fail' : ''} ${sel ? 'sel' : ''}" data-k="${esc(m.key)}"><div class="ch-b">`
        + (showAu ? `<div class="ch-au" style="color:${colorOf(m.author)}">${esc(m.author)}</div>` : '')
        + (m.reply ? `<div class="ch-rp">${esc(m.reply.t || m.reply.a + ': ' + (m.reply.tx || ''))}</div>` : '')
        + (m.del ? '<div class="ch-del">Повідомлення видалено</div>' : '')
        + ((m.img || m.imgLocal) && !m.del ? `<img class="ch-im" data-a="zoom" src="${esc(m.img || m.imgLocal)}" loading="lazy">` : '')
        + (m.text ? `<div class="ch-tx">${esc(m.text)}</div>` : '')
        + `<span class="ch-tm">${hm(m.ts)}${st}</span><div style="clear:both"></div></div>`
        + (acts ? `<div class="ch-acts">${acts}</div>` : '') + '</div>';
    });
    const prevH = el.scrollHeight, prevT = el.scrollTop;
    el.innerHTML = html || '<div class="ch-empty">Повідомлень ще немає</div>';
    if (stick || near) el.scrollTop = el.scrollHeight;
    else el.scrollTop = prevT + (el.scrollHeight - prevH) * 0;
  }
  async function onScroll(e) {
    const el = e.target, b = box();
    if (el.scrollTop > 40 || !b.more || b.loading || !b.msgs.length) return;
    b.loading = true;
    const h = el.scrollHeight, id = S.cur;
    try {
      const r = await api('chat_history', { chatId: id, before: b.msgs[0].id });
      b.more = r.more; merge(b, r.msgs);
      if (S.cur === id) { renderMsgs(false); el.scrollTop = el.scrollHeight - h; }
    } catch (x) {}
    b.loading = false;
  }
  function merge(b, arr) {
    let changed = false;
    arr.forEach(n => {
      const i = b.msgs.findIndex(x => x.id === n.id);
      if (i < 0) { b.msgs.push(n); changed = true; }
      else if (JSON.stringify(b.msgs[i]) !== JSON.stringify(n)) { b.msgs[i] = n; changed = true; }
      if (n.cid) b.pend = b.pend.filter(p => p.cid !== n.cid);
    });
    b.msgs.sort((a, c) => a.id - c.id);
    return changed;
  }

  // ====== ОПИТУВАННЯ ======
  async function poll() {
    const id = S.cur; if (!id || S.busy) return;
    const b = box(id); S.busy = true;
    try {
      const after = b.msgs.length ? b.msgs[b.msgs.length - 1].id : 0;
      const r = await api('chat_poll', { chatId: id, after: after, ver: b.ver });
      if (S.cur !== id) return;
      if (!r.same) {
        b.ver = r.ver || '';
        if (r.gap) { const h = await api('chat_history', { chatId: id, before: 0 }); b.msgs = h.msgs; b.more = h.more; renderMsgs(true); }
        else {
          const known = new Set(b.msgs.map(m => m.id));
          const incoming = r.msgs.filter(m => !known.has(m.id) && m.author !== S.me);
          if (merge(b, r.msgs)) renderMsgs(false);
          if (incoming.length) { beep(); markRead(); }
        }
      }
      if (++S.beat % 5 === 0) loadList();
    } catch (e) {} finally { S.busy = false; }
  }
  async function markRead() {
    const c = chat(); if (!c) return;
    c.unread = 0; renderList(); CFG.onBadge(S.chats.reduce((s, x) => s + x.unread, 0));
    try { await api('chat_read', { chatId: c.id }); } catch (e) {}
  }
  function schedule() {
    clearInterval(S.tOpen); clearInterval(S.tIdle);
    S.tIdle = setInterval(() => { if (!(S.shown && S.cur)) loadList(); if (S.root) S.root.classList.toggle('ch-dark', isDark()); }, IDLE_MS);
    if (S.shown && S.cur) S.tOpen = setInterval(() => { if (document.visibilityState !== 'hidden') poll(); }, OPEN_MS);
  }

  // ====== ВІДПРАВКА ======
  async function send() {
    const c = chat(); if (!c || !c.canWrite) return;
    const ta = $('.ch-cmp textarea'), text = ta.value.trim();
    if (!text && !S.photo) return;
    const m = { cid: uid(), author: S.me, text: text, imgLocal: S.photo, ts: Date.now(), state: 'pend',
                reply: S.reply ? { id: S.reply.id, t: S.reply.a + ': ' + S.reply.t } : null };
    box().pend.push(m);
    S.reply = null; S.photo = null; S.sel = null;
    renderDock(); renderMsgs(true);
    $('.ch-cmp textarea').focus();
    doSend(m, c.id);
  }
  async function doSend(m, chatId) {
    m.state = 'pend';
    const b = box(chatId);
    try {
      const r = await api('chat_send', { chatId: chatId, text: m.text, photo: m.imgLocal || '', replyTo: m.reply ? m.reply.id : 0, cid: m.cid });
      b.pend = b.pend.filter(x => x !== m);
      merge(b, [r.msg]);
    } catch (e) { m.state = 'fail'; }
    if (S.cur === chatId) renderMsgs(true);
    loadList();
  }
  function onFile(e) {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      S.photo = cv.toDataURL('image/jpeg', 0.75); URL.revokeObjectURL(url);
      const keep = $('.ch-cmp textarea').value; renderDock(); $('.ch-cmp textarea').value = keep;
    };
    img.src = url;
  }

  // ====== ВІКНА ======
  function modal(title, body, okLabel, onOk) {
    const ov = $('.ch-ov');
    ov.innerHTML = `<div class="ch-md"><h3>${esc(title)}</h3><div class="ch-mb">${body}</div><div class="ch-err"></div>
<div class="ch-mf"><button data-a="mclose">Закрити</button>${okLabel ? `<button class="ok" data-a="mok">${esc(okLabel)}</button>` : ''}</div></div>`;
    ov.classList.add('on'); ov._ok = onOk;
  }
  const closeModal = () => { const ov = $('.ch-ov'); ov.classList.remove('on'); ov.classList.remove('ch-lb'); ov.innerHTML = ''; ov._ok = null; };
  const others = () => S.users.filter(u => u !== S.me);
  const checks = (sel) => others().map(u => `<label><input type="checkbox" value="${esc(u)}" ${sel && sel.indexOf(u) >= 0 ? 'checked' : ''}> ${esc(u)}</label>`).join('');

  function menuNew() {
    modal('Новий чат',
      '<button class="opt" data-a="n-direct">💬 Особистий чат</button><button class="opt" data-a="n-group">👥 Створити групу</button>'
      + (S.manager ? '<button class="opt" data-a="n-channel">📣 Створити канал (пишете лише ви)</button>' : ''));
  }
  function newGroup() {
    modal('Нова група', `<input type="text" placeholder="Назва групи" maxlength="60">${checks()}`, 'Створити', async ov => {
      const name = ov.querySelector('input[type=text]').value.trim();
      const members = [...ov.querySelectorAll('input[type=checkbox]:checked')].map(i => i.value);
      const r = await api('chat_create', { type: 'group', name: name, members: members });
      await loadList(); openChat(r.id);
    });
  }
  function newChannel() {
    modal('Новий канал', '<input type="text" placeholder="Назва каналу" maxlength="60"><input type="text" placeholder="Тематика (необов’язково)" maxlength="200">', 'Створити', async ov => {
      const t = ov.querySelectorAll('input[type=text]');
      const r = await api('chat_create', { type: 'channel', name: t[0].value.trim(), desc: t[1].value.trim() });
      await loadList(); openChat(r.id);
    });
  }
  function newDirect() {
    modal('Особистий чат', others().map(u => `<button class="opt" data-a="direct" data-u="${esc(u)}">${esc(u)}</button>`).join('') || 'Немає працівників');
  }
  function editMembers() {
    const c = chat(); if (!c) return;
    modal('Учасники групи', checks(c.members), 'Зберегти', async ov => {
      const now = [...ov.querySelectorAll('input[type=checkbox]:checked')].map(i => i.value);
      const all = others();
      await api('chat_members', { chatId: c.id, add: now.filter(u => c.members.indexOf(u) < 0), remove: all.filter(u => now.indexOf(u) < 0) });
      await loadList(); renderHead();
    });
  }

  // ====== КЛІКИ ======
  async function onClick(e) {
    const t = e.target.closest('[data-a],.ch-it,.ch-m');
    if (!t) return;
    if (t.classList.contains('ch-it')) return openChat(t.dataset.id);
    const a = t.dataset.a;
    if (!a && t.classList.contains('ch-m')) {
      if (e.target.closest('.ch-acts')) return;
      S.sel = S.sel === t.dataset.k ? null : t.dataset.k; return renderMsgs(false);
    }
    const mEl = t.closest('.ch-m'), key = mEl && mEl.dataset.k;
    const b = S.cur ? box() : null;
    const find = () => items(b).find(x => x.key === key);
    switch (a) {
      case 'back': return closeChat();
      case 'new': return menuNew();
      case 'n-group': return newGroup();
      case 'n-channel': return newChannel();
      case 'n-direct': return newDirect();
      case 'direct': try { const r = await api('chat_direct', { with: t.dataset.u }); closeModal(); await loadList(); openChat(r.id); } catch (x) { modalErr(x); } return;
      case 'members': return editMembers();
      case 'mclose': return closeModal();
      case 'mok': { const ov = $('.ch-ov'); try { await ov._ok(ov); closeModal(); } catch (x) { modalErr(x); } return; }
      case 'send': return send();
      case 'attach': return $('.ch-cmp input[type=file]').click();
      case 'cancel-reply': S.reply = null; return renderDock();
      case 'cancel-photo': S.photo = null; return renderDock();
      case 'zoom': { const ov = $('.ch-ov'); ov.innerHTML = `<img src="${esc(t.src)}">`; ov.classList.add('on', 'ch-lb'); ov._ok = null; return; }
      case 'reply': { const m = find(); if (m) { S.reply = { id: m.id, a: m.author, t: (m.text || '📷 Фото').slice(0, 80) }; S.sel = null; renderDock(); renderMsgs(false); $('.ch-cmp textarea').focus(); } return; }
      case 'del': { const m = find(); if (!m || !confirm('Видалити повідомлення?')) return;
        try { await api('chat_delete', { id: m.id }); m.del = true; S.sel = null; poll(); b.msgs.forEach(x => { if (x.id === m.id) { x.del = true; x.text = ''; x.img = ''; } }); renderMsgs(false); } catch (x) { alert(x.message); } return; }
      case 'retry': { const m = b.pend.find(x => x.cid === key); if (m) { S.sel = null; renderMsgs(false); doSend(m, S.cur); } return; }
      case 'drop': b.pend = b.pend.filter(x => x.cid !== key); S.sel = null; return renderMsgs(false);
    }
    if (e.target === $('.ch-ov')) closeModal();
  }
  function modalErr(x) { const el = $('.ch-err'); if (el) el.textContent = x.message || 'Помилка'; }

  // ====== ПУБЛІЧНЕ API ======
  window.Chat = {
    init: function (container) {
      if (S.root) return;
      if (!document.getElementById('ch-css')) { const st = document.createElement('style'); st.id = 'ch-css'; st.textContent = CSS; document.head.appendChild(st); }
      container.innerHTML = `<div class="ch-root"><div class="ch-list"><div class="ch-h"><b>Чати</b><button class="ch-ic" data-a="new" title="Новий чат">＋</button></div>
<div class="ch-list-items"></div></div><div class="ch-pane"><div class="ch-empty">Оберіть чат</div></div><div class="ch-ov"></div></div>`;
      S.root = container.firstElementChild;
      S.root.classList.toggle('ch-dark', isDark());
      S.root.addEventListener('click', e => { if (e.target.classList.contains('ch-ov')) return closeModal(); onClick(e); });
      loadList(); schedule();
    },
    show: function () { S.shown = true; if (S.root) { S.root.classList.toggle('ch-dark', isDark()); loadList(); schedule(); if (S.cur) poll(); } },
    hide: function () { S.shown = false; schedule(); }
  };
})();
