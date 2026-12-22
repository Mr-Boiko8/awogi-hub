/* kpi.js — вкладка «KPI». Залежить від глобальних api(), esc() з index.html */
const HubKpi = (function () {
  "use strict";

  let el = null, box = null, data = null;
  let tab = "rating", opIdx = null, cat = 0, loadErr = "", refreshing = false;
  let homeEl = null, homeData = undefined, wantMine = false;   // картка «Мій рейтинг» на головній

  // ---------- теплі кольори ----------
  // 0 → теракота, 60 → помаранчевий, 85 → піщано-золотий, 100 (план) → м'який салатовий, 130+ → шавлія
  const STOPS = [[0, [221, 122, 95]], [60, [232, 148, 102]], [85, [239, 196, 114]], [100, [184, 207, 143]], [130, [111, 176, 142]]];
  function colorFor(v) {
    if (v === null || v === undefined || isNaN(v)) return null;
    v = Math.max(0, Math.min(130, v));
    for (let i = 1; i < STOPS.length; i++) {
      if (v <= STOPS[i][0]) {
        const a = STOPS[i - 1], b = STOPS[i], t = (v - a[0]) / (b[0] - a[0]);
        const c = a[1].map((x, k) => Math.round(x + (b[1][k] - x) * t));
        return `rgb(${c[0]},${c[1]},${c[2]})`;
      }
    }
    return `rgb(${STOPS[4][1].join(",")})`;
  }
  const legendGradient = () => "linear-gradient(90deg," + STOPS.map(s => colorFor(s[0]) + " " + Math.round(s[0] / 130 * 100) + "%").join(",") + ")";

  // ---------- стилі ----------
  function ensureCss() {
    if (document.getElementById("kp-css")) return;
    const s = document.createElement("style");
    s.id = "kp-css";
    s.textContent = `
.kp{--kp-up:#3f8f6b;--kp-down:#c4623f}
:root[data-theme=dark] .kp{--kp-up:#86d1ab;--kp-down:#f2977d}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .kp{--kp-up:#86d1ab;--kp-down:#f2977d}}
.kp-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.kp-top h1{margin:0}
.kp-ref{flex:none;width:44px;height:44px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);font-size:20px;line-height:1}
.kp-ref.spin{opacity:.5}
.kp-upd{margin:4px 0 14px}
.kp-seg{display:flex;gap:4px;padding:4px;border-radius:16px;background:var(--line);margin-bottom:16px}
.kp-seg button{flex:1;border:0;border-radius:12px;padding:11px 6px;background:transparent;color:var(--mute);font-weight:700;font-size:15px}
.kp-seg button.on{background:var(--card);color:var(--brand);box-shadow:0 1px 4px rgba(30,55,90,.14)}
.kp-op{display:flex;align-items:center;gap:12px;width:100%;padding:12px;margin-bottom:10px;text-align:left;border:1px solid var(--line);border-radius:18px;background:var(--card);color:var(--ink);box-shadow:var(--shadow)}
.kp-op.kp-me{border:2px solid var(--brand);padding:11px}
.kp-pl{flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font-weight:800;background:var(--tint);color:var(--ink)}
.kp-pl.p1{background:#f3d089;color:#2a2f2b}.kp-pl.p2{background:#d5d9df;color:#2a2f2b}.kp-pl.p3{background:#e6b896;color:#2a2f2b}
.kp-main{flex:1;min-width:0}
.kp-name{display:block;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kp-name em{font-style:normal;font-size:11px;font-weight:800;color:var(--brand);border:1px solid var(--brand);border-radius:99px;padding:0 7px;margin-left:6px;vertical-align:middle}
.kp-val{flex:none;font-size:20px;font-weight:800;letter-spacing:-.4px}
.kp-bar{position:relative;height:10px;border-radius:6px;background:var(--line);margin:8px 0 2px;overflow:visible}
.kp-fill{position:absolute;left:0;top:0;bottom:0;border-radius:6px;min-width:4px}
.kp-mark{position:absolute;top:-4px;bottom:-4px;width:2px;margin-left:-1px;border-radius:2px;background:var(--ink);opacity:.35}
.kp-avg{position:absolute;top:50%;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;transform:rotate(45deg);background:var(--ink);border:2px solid var(--card);box-sizing:content-box;border-radius:2px}
.kp-legend{margin:16px 0 4px}
.kp-legend i{display:block;height:8px;border-radius:5px}
.kp-legend div{display:flex;justify-content:space-between;font-size:12px;color:var(--mute);margin-top:4px}
.kp-back{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:10px;padding:8px 14px;font-weight:600;min-height:44px;margin-bottom:12px}
.kp-hero{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.kp-hero h2{margin:0 0 2px;font-size:20px;overflow-wrap:anywhere}
.kp-place{font-size:34px;font-weight:800;letter-spacing:-1px;line-height:1.1}
.kp-place small{font-size:15px;font-weight:600;color:var(--mute);letter-spacing:0}
.kp-tags{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.kp-tag{padding:7px 12px;border-radius:99px;font-size:13px;font-weight:700;background:var(--tint);color:var(--ink)}
.kp-tag b{font-weight:800}
.kp-cat{display:block;width:100%;text-align:left;padding:12px 0;border:0;border-top:1px solid var(--line);background:transparent;color:var(--ink)}
.kp-cat:first-child{border-top:0}
.kp-cat .row{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.kp-cat .nm{font-weight:600}
.kp-cat .vl{font-weight:800}
.kp-d{font-size:12px;font-weight:700}
.kp-d.up{color:var(--kp-up)}.kp-d.down{color:var(--kp-down)}
.kp-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 12px;scrollbar-width:none}
.kp-chips::-webkit-scrollbar{display:none}
.kp-chips button{flex:none;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:9px 15px;font-weight:700;font-size:14px}
.kp-chips button.on{background:var(--brand);color:var(--brand-ink);border-color:var(--brand)}
.kp-sub{font-size:13px;font-weight:700;color:var(--mute);text-transform:uppercase;letter-spacing:.04em;margin:20px 0 8px}
.kp-heatwrap{overflow-x:auto;border-radius:14px;border:1px solid var(--line);background:var(--card)}
.kp-heat{border-collapse:separate;border-spacing:3px;width:100%}
.kp-heat th{font-size:11px;font-weight:700;color:var(--mute);padding:6px 2px;vertical-align:bottom;min-width:54px}
.kp-heat td{height:38px;text-align:center;font-size:13px;font-weight:700;border-radius:9px;color:#26302b;background:var(--line)}
.kp-heat td.nd{color:var(--mute);font-weight:500}
.kp-heat td.nm,.kp-heat th.nm{position:sticky;left:0;z-index:1;background:var(--card);text-align:left;min-width:96px;max-width:110px;padding:0 8px;color:var(--ink);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}
.kp-heat tr.me td.nm{color:var(--brand)}
.kh{display:block;width:100%;text-align:left;border:1px solid var(--line);border-radius:20px;padding:18px;background:var(--card);color:var(--ink);font:inherit;box-shadow:var(--shadow);-webkit-tap-highlight-color:transparent}
.kh:active{background:var(--tint)}
.kh-h{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:17px;margin-bottom:14px}
.kh-h i{font-style:normal;color:var(--mute);font-size:22px;line-height:1}
.kh-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.kh-who{display:flex;align-items:center;gap:12px;min-width:0}
.kh .kp-pl{width:56px;height:56px;font-size:24px}
.kh-place{font-size:20px;font-weight:800;letter-spacing:-.4px;line-height:1.15}
.kh-place small{display:block;font-size:13px;font-weight:600;color:var(--mute);letter-spacing:0}
.kh-pct{font-size:30px;font-weight:800;letter-spacing:-1px;white-space:nowrap}
.kh-klc{margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
.kh-lbl{font-size:12px;font-weight:700;color:var(--mute);text-transform:uppercase;letter-spacing:.05em}
.kh-kv{font-size:22px;font-weight:800;margin:2px 0;letter-spacing:-.4px}
.kh-kv small{font-size:15px;font-weight:600;color:var(--mute)}
.kh-kv span{font-size:15px;margin-left:8px;letter-spacing:0}
.kh-upd{margin-top:12px;font-size:12px;color:var(--mute)}
.kp-st{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
.kp-tile{padding:16px;border:1px solid var(--line);border-radius:20px;background:var(--card);box-shadow:var(--shadow);min-width:0}
.kp-tile h3{margin:0 0 6px;font-size:15px;color:var(--mute)}
.kp-tile .pc{font-size:28px;font-weight:800;letter-spacing:-.8px;line-height:1.1}
.kp-tile .df{margin-top:8px;font-size:13px;line-height:1.35}
.kp-tile .df b{display:block;font-size:15px}
.kp-tile .df.up b{color:var(--kp-up)}.kp-tile .df.down b{color:var(--kp-down)}
`;
    document.head.appendChild(s);
  }

  // ---------- форматування ----------
  const nf = (v, d) => v.toLocaleString("uk-UA", { minimumFractionDigits: 0, maximumFractionDigits: d });
  const f2 = v => v === null || v === undefined ? "—" : nf(v, 2);
  const f1 = v => v === null || v === undefined ? "—" : nf(v, 1);
  const f0 = v => v === null || v === undefined ? "—" : nf(v, 0);
  const p1 = v => v === null || v === undefined ? "—" : nf(v, 1) + "%";   // усі показники операторів — у %
  const p2 = v => v === null || v === undefined ? "—" : nf(v, 2) + "%";
  const pl = v => v === null || v === undefined ? "—" : v;                 // місце може бути невказане
  const sign = v => (v > 0 ? "+" : v < 0 ? "−" : "");
  const shortName = n => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? p[0] + " " + p[1].charAt(0) + "." : p[0]; };
  const key = s => String(s || "").normalize("NFC").replace(/[’ʼ‘`´′]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
  const isMe = o => data && key(o.name) === key(data.me);
  const scaleFor = vals => { const m = Math.max.apply(null, vals.filter(v => v !== null).concat([100])); return Math.max(120, Math.ceil(m * 1.05 / 10) * 10); };

  function bar(v, scale, avg) {
    const w = v === null ? 0 : Math.max(0, Math.min(100, v / scale * 100));
    return `<span class="kp-bar"><span class="kp-fill" style="width:${w}%;background:${colorFor(v) || "transparent"}"></span>` +
      `<span class="kp-mark" style="left:${100 / scale * 100}%"></span>` +
      (avg !== null && avg !== undefined ? `<span class="kp-avg" style="left:${Math.min(100, avg / scale * 100)}%"></span>` : "") + `</span>`;
  }

  async function call(fresh) {
    const r = await api("kpi", { op: "load", fresh: !!fresh });
    if (r && r.error) throw new Error(r.error);
    return r;
  }

  // ---------- життєвий цикл ----------
  function mount(root) {
    el = root;
    if (!el) return;
    ensureCss();
    el.innerHTML = '<div class="kp"></div>';
    box = el.firstChild;
    box.addEventListener("click", onClick);
    tab = "rating"; opIdx = null; loadErr = "";
    applyWant();
    if (data) render(); else box.innerHTML = '<div class="empty">Завантаження…</div>';
    load(false);
  }

  function reset() { el = null; box = null; data = null; tab = "rating"; opIdx = null; loadErr = ""; refreshing = false; homeEl = null; homeData = undefined; wantMine = false; }

  // Якщо перейшли з головної — одразу відкриваємо картку цього працівника
  function applyWant() {
    if (!wantMine || !data) return;
    wantMine = false;
    const i = data.operators.findIndex(isMe);
    if (i >= 0) opIdx = i;
  }

  // ---------- картка «Мій рейтинг» на головній ----------
  const stars = n => { let t = ""; for (let i = 0; i < 5; i++) t += i < n ? "⭐" : "☆"; return t; };
  const dayText = d => String(d).split("-").reverse().join(".");

  function paintHome() {
    if (!homeEl) return;
    const d = homeData;
    let inner;
    if (d === undefined) {
      inner = `<div class="kh-h"><span>Мій рейтинг</span><i>›</i></div><span class="sk"></span><span class="sk s"></span>`;
    } else if (d === null) {
      inner = `<div class="kh-h"><span>Мій рейтинг</span><i>›</i></div><div class="mute">Не вдалося завантажити. Торкніться, щоб відкрити KPI.</div>`;
    } else {
      inner = `<div class="kh-h"><span>Мій рейтинг</span><i>›</i></div>`;
      if (d.found) {
        const medal = d.place !== null && d.place <= 3 ? "p" + d.place : "";
        inner += `<div class="kh-top"><div class="kh-who"><span class="kp-pl ${medal}">${esc(pl(d.place))}</span>
          <div class="kh-place">${d.place !== null ? esc(d.place) + " місце" : "Місце не вказано"}<small>з ${esc(d.of)} операторів</small></div></div>
          <div class="kh-pct">${p2(d.total)}</div></div>${bar(d.total, scaleFor([d.total]), null)}`;
      } else {
        inner += `<div class="mute">Вас поки немає в таблиці рейтингу.</div>`;
      }
      if (d.klc) {
        const k = d.klc;
        inner += `<div class="kh-klc"><div class="kh-lbl">КЛС · ${esc(dayText(k.day))}</div>
          <div class="kh-kv">${nf(k.score, 1)} <small>/ ${esc(k.max)}</small><span>${stars(Math.round(k.score / k.max * 5))}</span></div>
          <div class="mute">Оцінок цього року: ${esc(k.days)}${k.days > 1 ? " · середня " + nf(k.avgYear, 1) : ""}</div></div>`;
      }
      if (d.updated) inner += `<div class="kh-upd">${esc(d.updated)}</div>`;
    }
    homeEl.innerHTML = `<button type="button" class="kh">${inner}</button>`;
  }

  async function home(root) {
    homeEl = root;
    if (!root) return;
    ensureCss();
    root.onclick = () => { wantMine = true; openTab("kpi"); };
    paintHome();                       // одразу з попередніх даних, щоб не мигало
    try {
      const r = await api("kpi", { op: "me" });
      if (homeEl !== root) return;
      homeData = r && !r.error ? r : (homeData === undefined ? null : homeData);
    } catch (e) { if (homeEl === root && homeData === undefined) homeData = null; }
    paintHome();
  }

  async function load(fresh) {
    refreshing = true;
    try { data = await call(fresh); loadErr = ""; applyWant(); }
    catch (e) { loadErr = e.message; }
    refreshing = false;
    if (!box) return;
    if (!data) box.innerHTML = `<div class="empty">${esc(loadErr)}<br><br><button class="btn sm alt" data-a="retry">Спробувати ще</button></div>`;
    else render();
  }

  // ---------- екрани ----------
  function render() {
    if (!box || !data) return;
    const head = `<div class="kp-top"><h1>Показники KPI</h1><button class="kp-ref ${refreshing ? "spin" : ""}" data-a="refresh" aria-label="Оновити">↻</button></div>` +
      `<div class="mute kp-upd">${data.updated ? esc(data.updated) : ""}${loadErr ? " · не вдалося оновити" : ""}</div>`;
    let body;
    if (opIdx !== null && data.operators[opIdx]) body = renderOp(data.operators[opIdx]);
    else {
      const seg = [["rating", "Рейтинг"], ["cats", "Категорії"], ["st", "АЗС"]];
      body = `<div class="kp-seg" role="tablist">${seg.map(([k, n]) => `<button data-a="tab" data-t="${k}" class="${tab === k ? "on" : ""}">${n}</button>`).join("")}</div>` +
        (tab === "rating" ? renderRating() : tab === "cats" ? renderCats() : renderStation());
    }
    box.innerHTML = head + body;
  }

  function renderRating() {
    const ops = data.operators;
    if (!ops.length) return '<div class="empty">Даних поки немає</div>';
    const scale = scaleFor(ops.map(o => o.total));
    let h = ops.map((o, i) => `<button class="kp-op ${isMe(o) ? "kp-me" : ""}" data-a="op" data-i="${i}">
      <span class="kp-pl ${o.place !== null && o.place <= 3 ? "p" + o.place : ""}">${esc(pl(o.place))}</span>
      <span class="kp-main"><span class="kp-name">${esc(o.name)}${isMe(o) ? " <em>Ви</em>" : ""}</span>${bar(o.total, scale, null)}</span>
      <span class="kp-val">${p2(o.total)}</span></button>`).join("");
    h += `<div class="kp-legend"><i style="background:${legendGradient()}"></i>
      <div><span>нижче плану</span><span>план = 100</span><span>вище</span></div></div>`;
    return h;
  }

  function renderOp(o) {
    const n = data.operators.length;
    const vals = data.categories.map((c, i) => ({ c: c, i: i, v: o.values[i] })).filter(x => x.v !== null);
    const best = vals.slice().sort((a, b) => b.v - a.v)[0];
    const worst = vals.slice().sort((a, b) => a.v - b.v)[0];
    const scale = scaleFor(o.values.concat(data.avg, [o.total]));
    let h = `<button class="kp-back" data-a="back">← Рейтинг</button>
      <div class="card"><div class="kp-hero">
        <div><div class="kp-place">${esc(pl(o.place))} <small>місце з ${n}</small></div><h2 style="margin-top:6px">${esc(o.name)}</h2></div>
        <div class="kp-val" style="font-size:26px">${p2(o.total)}</div></div>
        ${bar(o.total, scale, null)}
        ${best && worst && best.i !== worst.i ? `<div class="kp-tags"><span class="kp-tag">Найсильніше: <b>${esc(best.c)}</b> ${f0(best.v)}%</span><span class="kp-tag">Просідає: <b>${esc(worst.c)}</b> ${f0(worst.v)}%</span></div>` : ""}
      </div>
      <div class="kp-sub">Усі показники</div><div class="card" style="padding-top:6px;padding-bottom:6px">`;
    data.categories.forEach((c, i) => {
      const v = o.values[i], a = data.avg[i];
      const delta = v !== null && a !== null ? v - a : null;
      h += `<button class="kp-cat" data-a="cat" data-i="${i}"><span class="row"><span class="nm">${esc(c)}</span><span class="vl">${p1(v)}</span></span>
        ${bar(v, scale, a)}
        <span class="kp-d ${delta === null ? "" : delta >= 0 ? "up" : "down"}">${delta === null ? "немає даних" : sign(Math.round(delta * 10) / 10) + f1(Math.abs(delta)) + " до середнього по команді"}</span></button>`;
    });
    return h + `</div><p class="mute" style="margin-top:12px">Лінія — план (100), ромб — середнє по команді. Дотик по показнику відкриває порівняння з колегами.</p>`;
  }

  function renderCats() {
    const cats = data.categories;
    if (!cats.length) return '<div class="empty">Даних поки немає</div>';
    if (cat >= cats.length) cat = 0;
    const list = data.operators.map(o => ({ o: o, v: o.values[cat] }))
      .sort((a, b) => (b.v === null ? -1e9 : b.v) - (a.v === null ? -1e9 : a.v));
    const scale = scaleFor(list.map(x => x.v).concat([data.avg[cat]]));
    let h = `<div class="kp-chips">${cats.map((c, i) => `<button data-a="c" data-i="${i}" class="${i === cat ? "on" : ""}">${esc(c)}</button>`).join("")}</div>
      <div class="mute" style="margin-bottom:10px">Середнє по команді: <b style="color:var(--ink)">${p1(data.avg[cat])}</b> · лінія — план (100)</div>`;
    h += list.map((x, idx) => `<button class="kp-op ${isMe(x.o) ? "kp-me" : ""}" data-a="op" data-i="${data.operators.indexOf(x.o)}">
      <span class="kp-pl">${idx + 1}</span>
      <span class="kp-main"><span class="kp-name">${esc(shortName(x.o.name))}${isMe(x.o) ? " <em>Ви</em>" : ""}</span>${bar(x.v, scale, data.avg[cat])}</span>
      <span class="kp-val">${p1(x.v)}</span></button>`).join("");

    // Теплова карта: хто де просідає
    h += `<div class="kp-sub">Усі показники разом, %</div><div class="kp-heatwrap"><table class="kp-heat"><thead><tr><th class="nm"></th>` +
      cats.map(c => `<th>${esc(c)}</th>`).join("") + `<th>Заг.</th></tr></thead><tbody>` +
      data.operators.map((o, i) => `<tr class="${isMe(o) ? "me" : ""}"><td class="nm" data-a="op" data-i="${i}">${esc(shortName(o.name))}</td>` +
        o.values.map(v => v === null ? `<td class="nd">—</td>` : `<td style="background:${colorFor(v)}">${f0(v)}</td>`).join("") +
        (o.total === null ? `<td class="nd">—</td>` : `<td style="background:${colorFor(o.total)}">${f0(o.total)}</td>`) + `</tr>`).join("") +
      `</tbody></table></div>`;
    return h;
  }

  function renderStation() {
    const s = data.station;
    if (!s || !s.items.length) return '<div class="empty">Показники АЗС недоступні</div>';
    let h = `<div class="mute" style="margin-bottom:12px">${esc(s.title)}</div><div class="kp-st">`;
    s.items.forEach(it => {
      const scale = scaleFor([it.pct]);
      let diff;
      if (it.diff === null || it.diff === undefined) diff = `<div class="df"><span class="mute">різниця: немає даних</span></div>`;
      else if (it.diff === 0) diff = `<div class="df"><b>Точно за планом</b></div>`;
      else {
        const up = it.diff > 0;
        const num = it.unit === "%" ? f1(Math.abs(it.diff)) + " %" : f0(Math.abs(it.diff)) + (it.unit ? " " + esc(it.unit) : "");
        diff = `<div class="df ${up ? "up" : "down"}"><b>${sign(it.diff)}${num}</b>${up ? "перевиконання" : "недобір"}</div>`;
      }
      h += `<div class="kp-tile"><h3>${esc(it.name)}</h3>
        <div class="pc">${it.pct === null ? '<span class="mute" style="font-size:18px;font-weight:600">немає даних</span>' : f1(it.pct) + "%"}</div>
        ${it.pct === null ? "" : bar(it.pct, scale, null)}${diff}</div>`;
    });
    return h + `</div><p class="mute" style="margin-top:12px">Відсоток виконання плану. Лінія на смужці — 100%.</p>`;
  }

  // ---------- події ----------
  async function onClick(e) {
    const t = e.target.closest("[data-a]");
    if (!t || !box.contains(t)) return;
    const a = t.dataset.a;
    if (a === "tab") { tab = t.dataset.t; render(); }
    else if (a === "op") { opIdx = Number(t.dataset.i); render(); window.scrollTo(0, 0); }
    else if (a === "back") { opIdx = null; render(); window.scrollTo(0, 0); }
    else if (a === "c") { cat = Number(t.dataset.i); render(); }
    else if (a === "cat") { cat = Number(t.dataset.i); opIdx = null; tab = "cats"; render(); window.scrollTo(0, 0); }
    else if (a === "retry") { box.innerHTML = '<div class="empty">Завантаження…</div>'; load(false); }
    else if (a === "refresh") { if (!refreshing) { refreshing = true; render(); await load(true); } }
  }

  return { mount: mount, home: home, reset: reset };
})();
