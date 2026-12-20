// theme.js — тема оформлення: світла / темна / авто + новорічна (сніг, гірлянда)
// Підключається в <head> першим скриптом, щоб не було «блимання» при завантаженні.
const HubTheme = (() => {
  const K_MODE = "awogi_theme", K_NY = "awogi_ny";
  const root = document.documentElement;
  const reduce = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sysDark = () => window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;

  const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  // Новорічний сезон: 15 грудня — 14 січня (тоді тема вмикається сама, поки не вибрано інакше)
  function season() {
    const d = new Date(), m = d.getMonth(), day = d.getDate();
    return (m === 11 && day >= 15) || (m === 0 && day <= 14);
  }
  const mode = () => { const v = read(K_MODE); return v === "light" || v === "dark" ? v : "auto"; };
  const ny = () => { const v = read(K_NY); return v === "on" ? true : v === "off" ? false : season(); };
  const isDark = () => (mode() === "auto" ? sysDark() : mode() === "dark");

  const style = document.createElement("style");
  style.textContent = `
    html.theme-anim *{transition:background-color .35s ease,color .35s ease,border-color .35s ease,box-shadow .35s ease!important}
    /* плавна поява вкладок (лише прозорість — щоб не ламати fixed-елементи) */
    main>div:not(.hidden){animation:th-fade .28s ease both}
    #login:not(.hidden) .login-box{animation:th-rise .45s cubic-bezier(.2,.8,.2,1) both}
    @keyframes th-fade{from{opacity:0}to{opacity:1}}
    @keyframes th-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
    /* відчуття натискання */
    .btn,.out,.printbtn,.mh-tile,.kl-card,.kl-tile,.kl-btn,.tk-btn,.tk-item,.person,.hx-audit,nav button,.bnav button .ic,.sheet-grid button{transition:transform .12s ease,background-color .2s ease,box-shadow .2s ease}
    .btn:active,.out:active,.printbtn:active,.mh-tile:active,.kl-card:active,.kl-tile:active,.kl-btn:active,.tk-btn:active,.tk-item:active,.person:active,.hx-audit:active{transform:scale(.975)}
    .card{transition:box-shadow .2s ease}
    /* каскадна поява карток при відкритті вкладки (клас вішається на ~0,8 с) */
    .fx-in .card,.fx-in .mh-tile,.fx-in .kl-card,.fx-in .hx-audit,.fx-in .person,.fx-in .tk-item,.fx-in .sheet-grid button{animation:th-rise .45s cubic-bezier(.2,.8,.2,1) both}
    .fx-in :is(.card,.mh-tile,.kl-card,.hx-audit,.person,.tk-item):nth-child(2){animation-delay:.05s}
    .fx-in :is(.card,.mh-tile,.kl-card,.hx-audit,.person,.tk-item):nth-child(3){animation-delay:.1s}
    .fx-in :is(.card,.mh-tile,.kl-card,.hx-audit,.person,.tk-item):nth-child(4){animation-delay:.15s}
    .fx-in :is(.card,.mh-tile,.kl-card,.hx-audit,.person,.tk-item):nth-child(n+5){animation-delay:.2s}
    /* іконка нижнього меню «підстрибує» при виборі */
    .bnav button.on .ic svg,.sheet-grid button.on .ic svg{animation:th-pop .4s cubic-bezier(.3,1.5,.5,1)}
    @keyframes th-pop{0%{transform:scale(.7)}60%{transform:scale(1.15)}100%{transform:scale(1)}}
    /* повідомлення, діалоги, шторки */
    .kl-msg,.hx-banner,.tk-msg{animation:th-drop .3s cubic-bezier(.2,.8,.2,1) both}
    @keyframes th-drop{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
    .tm-overlay,.kl-overlay,.tk-overlay,.sheet-bg{animation:th-fade .2s ease both}
    .tm-sheet,.kl-dialog{animation:th-rise .3s cubic-bezier(.2,.8,.2,1) both}
    /* смуги прогресу рухаються плавно */
    .bar i,#hx-bar{transition:width .5s cubic-bezier(.2,.8,.2,1)}
    /* скляна шапка */
    @supports (backdrop-filter:blur(1px)){header{background:color-mix(in srgb,var(--card) 82%,transparent)!important;-webkit-backdrop-filter:blur(16px) saturate(1.3);backdrop-filter:blur(16px) saturate(1.3)}}
    /* заглушки замість «Завантаження…» */
    .sk{display:block;height:13px;border-radius:7px;margin:6px 0;background:linear-gradient(90deg,var(--line) 25%,var(--tint) 50%,var(--line) 75%) 0 0/300% 100%;animation:th-sk 1.3s linear infinite}
    .sk.s{width:55%}
    @keyframes th-sk{to{background-position:-300% 0}}
    /* налаштування теми */
    .th-card{margin-top:14px}
    .th-card h2{margin:0 0 12px}
    .th-seg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
    .th-seg button{display:flex;flex-direction:column;align-items:center;gap:6px;min-height:78px;padding:12px 6px;border:2px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);font-weight:700;font-size:14px}
    .th-seg button span{font-size:26px;line-height:1}
    .th-seg button.on{border-color:var(--brand);background:var(--tint);color:var(--brand)}
    .th-row{display:flex;align-items:center;justify-content:space-between;gap:14px}
    .th-row b{display:block;font-size:16px}
    .th-sw{position:relative;flex:none;width:58px;height:34px;border:0;border-radius:99px;background:var(--line);padding:0;transition:background-color .25s ease}
    .th-sw::after{content:"";position:absolute;top:4px;left:4px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25);transition:transform .25s cubic-bezier(.3,1.4,.5,1)}
    .th-sw[aria-checked=true]{background:var(--brand)}
    .th-sw[aria-checked=true]::after{transform:translateX(24px)}
    /* новорічна тема */
    html[data-ny]{--ny1:#dcecf9}
    html[data-ny][data-dark]{--ny1:#10283d}
    html[data-ny]{background:linear-gradient(180deg,var(--ny1),transparent) top/100% 340px no-repeat,var(--bg)}
    html[data-ny] body{background:transparent}
    html[data-ny] .brand span,html[data-ny] .logo span{color:#d4403a}
    html[data-ny][data-dark] .brand span,html[data-ny][data-dark] .logo span{color:#ff7a70}
    html[data-ny] .brand::after,html[data-ny] .logo::after{content:" 🎄";font-size:.8em;font-weight:400}
    html[data-ny] header{position:sticky}
    html[data-ny] header::after{content:"";position:absolute;left:0;right:0;bottom:-11px;height:12px;pointer-events:none;z-index:6;
      background:
        radial-gradient(circle at 10px 4px,#ef4b3f 3.2px,transparent 4.2px) 0 0/80px 12px,
        radial-gradient(circle at 30px 7px,#f6c744 3.2px,transparent 4.2px) 0 0/80px 12px,
        radial-gradient(circle at 50px 4px,#35c07a 3.2px,transparent 4.2px) 0 0/80px 12px,
        radial-gradient(circle at 70px 7px,#4aa3ff 3.2px,transparent 4.2px) 0 0/80px 12px;
      animation:th-twinkle 2.4s ease-in-out infinite alternate}
    @keyframes th-twinkle{from{opacity:.55;filter:saturate(.8)}to{opacity:1;filter:saturate(1.3) drop-shadow(0 0 3px rgba(255,220,120,.7))}}
    #th-snow{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4}
    @media (prefers-reduced-motion:reduce){main>div:not(.hidden),#login:not(.hidden) .login-box,.fx-in *,.bnav *,.kl-msg,.hx-banner,.sk{animation:none!important}html[data-ny] header::after{animation:none}}
  `;
  document.head.appendChild(style);

  // ---------- застосування ----------
  function meta() {
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.remove());
    const m = document.createElement("meta");
    m.name = "theme-color";
    m.content = isDark() ? "#1e2733" : "#ffffff";
    document.head.appendChild(m);
  }

  function apply(animate) {
    if (animate) { root.classList.add("theme-anim"); setTimeout(() => root.classList.remove("theme-anim"), 450); }
    const m = mode();
    if (m === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", m);
    root.toggleAttribute("data-dark", isDark());
    root.toggleAttribute("data-ny", ny());
    meta();
    snow(ny() && !reduce());
  }

  // ---------- сніг ----------
  let cv = null, ctx = null, flakes = [], raf = 0, last = 0, on = false;

  function snow(enable) {
    on = enable;
    if (!enable) { cancelAnimationFrame(raf); raf = 0; if (cv) { cv.remove(); cv = ctx = null; } return; }
    if (cv || !document.body) return;
    cv = document.createElement("canvas");
    cv.id = "th-snow";
    cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    ctx = cv.getContext("2d");
    resize();
    raf = requestAnimationFrame(tick);
  }

  function resize() {
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(innerWidth * dpr);
    cv.height = Math.round(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(70, Math.max(26, innerWidth / 14)));
    flakes = Array.from({ length: count }, () => spawn(true));
  }

  function spawn(anywhere) {
    const r = 1 + Math.random() * 2.8;
    return { x: Math.random() * innerWidth, y: anywhere ? Math.random() * innerHeight : -8,
      r: r, v: 18 + r * 11 + Math.random() * 10, a: Math.random() * 6.28, s: .4 + Math.random() * .9 };
  }

  function tick(t) {
    if (!on || !ctx) return;
    raf = requestAnimationFrame(tick);
    if (document.hidden || t - last < 33) return; // ~30 кадрів/с
    const dt = Math.min(.1, (t - last) / 1000 || .033); last = t;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.fillStyle = isDark() ? "rgba(255,255,255,.85)" : "rgba(120,165,215,.75)";
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.y += f.v * dt;
      f.a += f.s * dt;
      f.x += Math.sin(f.a) * 14 * dt;
      if (f.y > innerHeight + 8) flakes[i] = spawn(false);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 6.2832);
      ctx.fill();
    }
  }

  addEventListener("resize", resize);
  if (window.matchMedia) {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const change = () => apply(true);
    if (mq.addEventListener) mq.addEventListener("change", change); else if (mq.addListener) mq.addListener(change);
  }

  // ---------- вікно налаштувань ----------
  function mount(el) {
    if (!el) return;
    const m = mode(), n = ny();
    const seg = (k, ic, name) => `<button type="button" data-mode="${k}" class="${m === k ? "on" : ""}" aria-pressed="${m === k}"><span>${ic}</span>${name}</button>`;
    el.innerHTML = `<div class="card th-card"><h2>Тема оформлення</h2>
        <div class="th-seg">${seg("light", "☀️", "Світла")}${seg("dark", "🌙", "Темна")}${seg("auto", "📱", "Авто")}</div>
        <p class="mute" style="margin:10px 0 0">«Авто» — як налаштовано на пристрої.</p></div>
      <div class="card th-card"><div class="th-row"><div><b>❄️ Новорічна тема</b><span class="mute">Сніг, гірлянда й святковий настрій</span></div>
        <button type="button" class="th-sw" role="switch" aria-checked="${n}" aria-label="Новорічна тема" data-nytoggle></button></div></div>`;
    el.onclick = e => {
      const b = e.target.closest("[data-mode]");
      if (b) { write(K_MODE, b.dataset.mode); apply(true); mount(el); return; }
      if (e.target.closest("[data-nytoggle]")) { write(K_NY, ny() ? "off" : "on"); apply(true); mount(el); }
    };
  }

  // застосовуємо одразу (скрипт стоїть у <head>), сніг — коли з’явиться body
  apply(false);
  if (!document.body) document.addEventListener("DOMContentLoaded", () => snow(ny() && !reduce()));

  // Каскадна поява карток на щойно відкритій вкладці
  let fxTimer = 0;
  function enter(id) {
    const tab = document.getElementById("tab-" + id);
    if (!tab || reduce()) return;
    document.querySelectorAll(".fx-in").forEach(x => x.classList.remove("fx-in"));
    void tab.offsetWidth;
    tab.classList.add("fx-in");
    clearTimeout(fxTimer);
    fxTimer = setTimeout(() => tab.classList.remove("fx-in"), 900);
  }

  return { mount, apply, isDark, ny, enter };
})();
