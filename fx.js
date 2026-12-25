// fx.js — жести й відгук: свайп між вкладками, «потягнути для оновлення», конфеті, вібрація і звуки
const HubFx = (() => {
  const KEY = "awogi_fx";
  const FORM_TABS = ["check", "print", "chat", "users"];   // де свайп і оновлення жестом вимкнені (щоб не втратити введене)
  const reduce = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  const cfg = Object.assign({ vib: true, snd: false, conf: true }, read());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} };

  const style = document.createElement("style");
  style.textContent = `
    html,body{overscroll-behavior-y:contain}
    html.fx-r main>div:not(.hidden){animation:fx-from-r .3s cubic-bezier(.2,.8,.2,1) both!important}
    html.fx-l main>div:not(.hidden){animation:fx-from-l .3s cubic-bezier(.2,.8,.2,1) both!important}
    @keyframes fx-from-r{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:none}}
    @keyframes fx-from-l{from{opacity:0;transform:translateX(-28px)}to{opacity:1;transform:none}}
    #fx-ptr{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 64px);z-index:30;width:42px;height:42px;margin-left:-21px;border-radius:50%;background:var(--card);box-shadow:var(--shadow);border:1px solid var(--line);display:grid;place-items:center;color:var(--brand);opacity:0;pointer-events:none;transform:translateY(-60px)}
    #fx-ptr svg{width:22px;height:22px;transition:transform .15s}
    #fx-ptr.spin svg{animation:fx-spin .7s linear infinite}
    @keyframes fx-spin{to{transform:rotate(360deg)}}
    #fx-confetti{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60}
  `;
  document.head.appendChild(style);

  // ---------- Вібрація та звуки ----------
  const canVibrate = () => typeof navigator.vibrate === "function";
  function haptic(pattern) {
    if (!cfg.vib || !canVibrate()) return;
    try { navigator.vibrate(pattern); } catch (e) {}
  }

  let audio = null;
  function tone(freq, start, dur, gain, type) {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + start;
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(audio.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function sound(kind) {
    if (!cfg.snd) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      if (kind === "tap") tone(1400, 0, 0.03, 0.02);
      else if (kind === "ok") { tone(660, 0, 0.12, 0.06); tone(880, 0.1, 0.18, 0.06); }
      else if (kind === "good") { tone(660, 0, 0.12, 0.07); tone(880, 0.1, 0.12, 0.07); tone(1175, 0.2, 0.28, 0.07); }
      else if (kind === "error") tone(220, 0, 0.25, 0.07, "triangle");
    } catch (e) {}
  }

  // ---------- Конфеті ----------
  let confettiRaf = 0;
  function confetti() {
    if (!cfg.conf || reduce()) return;
    cancelAnimationFrame(confettiRaf);
    const old = document.getElementById("fx-confetti"); if (old) old.remove();
    const cv = document.createElement("canvas");
    cv.id = "fx-confetti"; cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const colors = ["#ef4b3f", "#f6c744", "#35c07a", "#4aa3ff", "#b86bff", "#ff8fb3"];
    const n = Math.min(160, Math.round(W / 4));
    const bits = Array.from({ length: n }, () => ({
      x: W / 2 + (Math.random() - .5) * W * .3, y: H * .35,
      vx: (Math.random() - .5) * 11, vy: -Math.random() * 11 - 2,
      s: 5 + Math.random() * 6, r: Math.random() * 6.28, vr: (Math.random() - .5) * .4,
      c: colors[Math.floor(Math.random() * colors.length)], round: Math.random() < .3
    }));
    const start = performance.now();
    (function frame(now) {
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      bits.forEach(b => {
        b.vy += .22; b.vx *= .992; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        ctx.save(); ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 1800) / 900);
        ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c;
        if (b.round) { ctx.beginPath(); ctx.arc(0, 0, b.s / 2, 0, 6.28); ctx.fill(); } else ctx.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * .66);
        ctx.restore();
      });
      if (t < 2700) confettiRaf = requestAnimationFrame(frame); else cv.remove();
    })(start);
  }

  // ---------- Події застосунку ----------
  // Інші файли повідомляють: window.dispatchEvent(new CustomEvent("hub:event", { detail: { type: "ok" } }))
  function handle(type) {
    if (type === "tap") { haptic(8); sound("tap"); }
    else if (type === "ok") { haptic([14, 40, 14]); sound("ok"); }
    else if (type === "good") { confetti(); haptic([20, 50, 20, 50, 60]); sound("good"); }
    else if (type === "error") { haptic(80); sound("error"); }
  }
  addEventListener("hub:event", e => handle(e.detail && e.detail.type));
  document.addEventListener("click", e => {
    if (e.target.closest && e.target.closest("#bnav button, #tabs button, .sheet-grid button")) handle("tap");
  }, true);

  // ---------- Жести ----------
  const tabOrder = () => {
    const list = (typeof TABS !== "undefined" ? TABS : []).map(t => t[0]).filter(k => k !== "chat");
    list.push("settings");
    return list;
  };
  const currentTab = () => { const el = document.querySelector("main > [id^=tab-]:not(.hidden)"); return el ? el.id.slice(4) : null; };
  const overlayOpen = () => !!document.querySelector(".tm-overlay,.kl-overlay,.sheet:not(.hidden),.scanwrap,.mh-edit");

  function scrollsX(el) {
    for (; el && el !== document.body && el.nodeType === 1; el = el.parentElement) {
      const o = getComputedStyle(el).overflowX;
      if ((o === "auto" || o === "scroll") && el.scrollWidth > el.clientWidth + 2) return true;
    }
    return false;
  }
  const blockedTarget = el => (el !== document.documentElement && el !== document.body && !el.closest("main")) || (el.closest && el.closest("input,textarea,select,canvas,.hx-range,.th-sw,[contenteditable]")) || scrollsX(el);

  let ptr = null;
  function indicator() {
    if (!ptr) {
      ptr = document.createElement("div");
      ptr.id = "fx-ptr"; ptr.setAttribute("aria-hidden", "true");
      ptr.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
      document.body.appendChild(ptr);
    }
    return ptr;
  }
  function pull(dy) {
    const p = indicator(), d = Math.min(dy * .5, 90);
    p.style.opacity = Math.min(1, d / 50);
    p.style.transform = `translateY(${d - 60}px)`;
    p.querySelector("svg").style.transform = d >= 56 ? "rotate(180deg)" : "none";
  }
  function release(refresh) {
    const p = indicator();
    p.style.transition = "transform .25s ease, opacity .25s ease";
    if (refresh) {
      p.classList.add("spin"); p.style.opacity = 1; p.style.transform = "translateY(0)";
      setTimeout(() => { p.style.opacity = 0; p.style.transform = "translateY(-60px)"; p.classList.remove("spin"); }, 800);
    } else { p.style.opacity = 0; p.style.transform = "translateY(-60px)"; }
    setTimeout(() => { p.style.transition = ""; }, 300);
  }

  function go(step) {
    const cur = currentTab();
    const order = tabOrder();
    const i = order.indexOf(cur === "print" ? "gh" : cur);
    const next = order[i + step];
    if (i < 0 || !next) return;
    const root = document.documentElement;
    root.classList.add(step > 0 ? "fx-r" : "fx-l");
    openTab(next);
    setTimeout(() => root.classList.remove("fx-r", "fx-l"), 450);
    haptic(10);
  }

  let t = null;
  document.addEventListener("touchstart", e => {
    t = null;
    if (e.touches.length !== 1 || overlayOpen() || blockedTarget(e.target)) return;
    const tab = currentTab();
    if (!tab || FORM_TABS.includes(tab)) return;
    const p = e.touches[0];
    t = { x: p.clientX, y: p.clientY, time: Date.now(), axis: null, tab, top: window.scrollY <= 0, pulled: 0 };
  }, { passive: true });

  document.addEventListener("touchmove", e => {
    if (!t) return;
    const p = e.touches[0], dx = p.clientX - t.x, dy = p.clientY - t.y;
    if (!t.axis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      t.axis = Math.abs(dx) > Math.abs(dy) * 1.5 ? "x" : Math.abs(dy) > Math.abs(dx) ? "y" : "?";
    }
    if (t.axis === "y" && t.top && dy > 0 && window.scrollY <= 0) {
      t.pulled = dy; pull(dy);
      if (e.cancelable) e.preventDefault();
    }
  }, { passive: false });

  document.addEventListener("touchend", e => {
    if (!t) return;
    const s = t; t = null;
    const p = e.changedTouches[0], dx = p.clientX - s.x;
    if (s.axis === "x" && Math.abs(dx) >= 70 && Date.now() - s.time < 700) go(dx < 0 ? 1 : -1);
    else if (s.axis === "y" && s.pulled) {
      const refresh = s.pulled * .5 >= 56;
      release(refresh);
      if (refresh) { haptic(15); openTab(s.tab); }
    }
  });
  document.addEventListener("touchcancel", () => { if (t && t.pulled) release(false); t = null; });

  // ---------- Налаштування ----------
  function mount(el) {
    if (!el) return;
    const row = (k, title, text, off) => `<div class="th-row" style="margin-top:14px"><div><b>${title}</b><span class="mute">${text}</span></div>
      <button type="button" class="th-sw" role="switch" aria-checked="${!off && cfg[k]}" aria-label="${title}" data-fx="${k}" ${off ? "disabled style=\"opacity:.4\"" : ""}></button></div>`;
    el.innerHTML = `<div class="card th-card"><h2>Відгук і ефекти</h2>
      ${row("vib", "📳 Вібрація", canVibrate() ? "Легка вібрація при діях" : "Недоступна на цьому пристрої", !canVibrate()).replace('style="margin-top:14px"', 'style="margin-top:0"')}
      ${row("snd", "🔊 Звуки", "Короткі сигнали при діях")}
      ${row("conf", "🎉 Конфеті", "При дуже гарному результаті КЛС чи HACCP")}</div>`;
    el.onclick = e => {
      const b = e.target.closest("[data-fx]");
      if (!b || b.disabled) return;
      const k = b.dataset.fx; cfg[k] = !cfg[k]; save();
      b.setAttribute("aria-checked", cfg[k]);
      if (k === "snd" && cfg.snd) sound("ok");
      if (k === "vib" && cfg.vib) haptic(30);
      if (k === "conf" && cfg.conf) confetti();
    };
  }

  // ---------- Індикатори роботи: спінер на кнопці, спалах результату, затемнення з колесом ----------
  const st2 = document.createElement("style");
  st2.textContent = `
    .is-busy{position:relative;color:transparent!important;pointer-events:none}
    .is-busy::after{content:"";position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:3px solid var(--line);border-top-color:var(--brand);animation:fx-spin .7s linear infinite}
    .btn.is-busy:not(.alt)::after,.kl-btn.main.is-busy::after{border-color:rgba(255,255,255,.35);border-top-color:#fff}
    .fx-ok{animation:fx-okf .9s ease}
    @keyframes fx-okf{0%,55%{background:var(--ok)!important;color:#fff!important;border-color:var(--ok)!important}100%{}}
    .fx-err{animation:fx-shake .4s ease;box-shadow:0 0 0 2px var(--bad)}
    @keyframes fx-shake{20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}
    .fx-wait{position:fixed;inset:0;z-index:70;display:grid;place-items:center;background:rgba(10,18,28,.5);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}
    .fx-wait>div{display:flex;flex-direction:column;align-items:center;gap:14px;padding:26px 30px;border-radius:22px;background:var(--card);color:var(--ink);box-shadow:var(--shadow);font-weight:700}
    .fx-wait i{width:44px;height:44px;border-radius:50%;border:5px solid var(--line);border-top-color:var(--brand);animation:fx-spin .8s linear infinite}
    @media (prefers-reduced-motion:reduce){.is-busy::after,.fx-wait i{animation-duration:2s}.fx-ok,.fx-err{animation:none}}
  `;
  document.head.appendChild(st2);

  function busy(btn, on) {
    if (!btn) return;
    btn.classList.toggle("is-busy", !!on);
    if (on) btn.setAttribute("aria-busy", "true"); else btn.removeAttribute("aria-busy");
  }
  function flash(btn, good) {
    if (!btn) return;
    const c = good === false ? "fx-err" : "fx-ok";
    btn.classList.remove("fx-ok", "fx-err"); void btn.offsetWidth; btn.classList.add(c);
    setTimeout(() => btn.classList.remove(c), 950);
  }
  // Повертає функцію, що знімає затемнення. Само зникає за 90 с на випадок збою.
  function overlay(text) {
    const old = document.querySelector(".fx-wait"); if (old) old.remove();
    const el = document.createElement("div");
    el.className = "fx-wait"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    el.innerHTML = `<div><i></i><span></span></div>`;
    el.querySelector("span").textContent = text || "Зачекайте…";
    document.body.appendChild(el);
    const t = setTimeout(() => el.remove(), 90000);
    return () => { clearTimeout(t); el.remove(); };
  }

  return { mount, confetti, haptic, sound, handle, busy, flash, overlay, _cfg: cfg };
})();
