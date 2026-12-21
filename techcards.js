
// techcards.js — каталог технологічних карток ГХ
const HubTechCards = (() => {
  let root = null;
  let onBack = null;
  let files = [];
  let category = "Усі";
  let search = "";
 let pdfUrl = null;
let pdfDocument = null;
let pdfZoom = 1;
let pdfRenderVersion = 0;
let pdfResizeObserver = null;
let requestVersion = 0;
  let eventsRoot = null;
let active = false;

  const CATEGORIES = [
    "Усі",
    "Хот-доги",
    "Страви",
    "Десерти",
    "Напої",
    "Інгредієнти",
    "Інше"
  ];

  function escHtml(value) {
    if (typeof esc === "function") return esc(String(value ?? ""));
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[ch]);
  }

  function formatSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + " Б";
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + " КБ";
    return (n / (1024 * 1024)).toFixed(1) + " МБ";
  }

  function formatDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("uk-UA", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }
  let pdfJsPromise = null;

function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfJsPromise) return pdfJsPromise;

  pdfJsPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";

    script.onload = () => {
      if (!window.pdfjsLib) {
        reject(new Error("Не вдалося завантажити PDF.js."));
        return;
      }

      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

      resolve(window.pdfjsLib);
    };

    script.onerror = () => {
      pdfJsPromise = null;
      reject(new Error("Не вдалося завантажити бібліотеку перегляду PDF."));
    };

    document.head.appendChild(script);
  });

  return pdfJsPromise;
}

  function filteredFiles() {
    const q = search.trim().toLocaleLowerCase("uk-UA");

    return files.filter(file => {
      const matchesCategory =
        category === "Усі" || file.category === category;

      const matchesSearch =
        !q || String(file.name || "").toLocaleLowerCase("uk-UA").includes(q);

      return matchesCategory && matchesSearch;
    });
  }

  function render() {
    if (!root) return;

    const visible = filteredFiles();

    root.innerHTML = `
      <div class="tc-page">
        <div class="tc-head">
          <button type="button" class="btn" data-act="back">← Назад</button>
          <button type="button" class="btn" data-act="refresh">↻ Оновити</button>
        </div>

        <h1>Технологічні картки</h1>
        <p class="mute">Каталог технологічних карток ГХ. Документи завантажуються з Google Drive.</p>

        <div class="tc-search">
          <input
            type="search"
            data-search
            placeholder="Пошук технологічної картки..."
            value="${escHtml(search)}"
          >
        </div>

        <div class="tc-categories">
          ${CATEGORIES.map(name => `
            <button
              type="button"
              class="tc-category ${category === name ? "active" : ""}"
              data-category="${escHtml(name)}"
            >${escHtml(name)}</button>
          `).join("")}
        </div>

        <div class="tc-count mute">
          Знайдено карток: ${visible.length}
        </div>

        <div class="tc-list">
          ${visible.length ? visible.map(file => `
            <button
              type="button"
              class="tc-file"
              data-file-id="${escHtml(file.id)}"
            >
              <span class="tc-file-icon">📄</span>
              <span class="tc-file-info">
                <b>${escHtml(file.name.replace(/\.pdf$/i, ""))}</b>
                <small>${escHtml(file.category)} · ${formatSize(file.size)}${file.updated ? " · " + formatDate(file.updated) : ""}</small>
              </span>
              <span class="tc-arrow">›</span>
            </button>
          `).join("") : `
            <div class="tc-empty">
              <div class="tc-empty-icon">📂</div>
              <b>${files.length ? "Нічого не знайдено" : "Технологічні картки ще не додані"}</b>
              <p class="mute">${files.length ? "Спробуй змінити пошуковий запит або категорію." : "Коли PDF-файли з'являться у папці Google Drive, вони відобразяться тут."}</p>
            </div>
          `}
        </div>
      </div>
    `;

    addStyles();
  }

  function addStyles() {
    if (document.getElementById("tc-styles")) return;

    const style = document.createElement("style");
    style.id = "tc-styles";
    style.textContent = `
      .tc-page{padding-bottom:30px}
      .tc-head{display:flex;justify-content:space-between;gap:10px;margin-bottom:18px}
      .tc-search{margin:18px 0 12px}
      .tc-search input{width:100%;box-sizing:border-box;padding:13px 15px;border:1px solid var(--line);border-radius:13px;background:var(--card);color:var(--ink);font:inherit;outline:none}
      .tc-search input:focus{border-color:var(--brand)}
      .tc-categories{display:flex;gap:8px;overflow-x:auto;padding:3px 0 12px;scrollbar-width:thin}
      .tc-category{white-space:nowrap;border:1px solid var(--line);border-radius:20px;padding:8px 13px;background:var(--card);color:var(--ink);font:inherit;font-size:13px;cursor:pointer}
      .tc-category.active{background:var(--brand);border-color:var(--brand);color:#fff}
      .tc-count{font-size:13px;margin:7px 0 10px}
      .tc-list{display:grid;gap:9px}
      .tc-file{width:100%;display:flex;align-items:center;gap:12px;text-align:left;padding:14px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);cursor:pointer}
      .tc-file:active{transform:scale(.99)}
      .tc-file-icon{font-size:25px}
      .tc-file-info{display:flex;flex-direction:column;gap:5px;flex:1;min-width:0}
      .tc-file-info b{font-size:15px;overflow-wrap:anywhere}
      .tc-file-info small{font-size:12px;color:var(--mute)}
      .tc-arrow{font-size:24px;color:var(--mute)}
      .tc-empty{text-align:center;padding:35px 15px;background:var(--card);border:1px dashed var(--line);border-radius:15px}
      .tc-empty-icon{font-size:34px;margin-bottom:10px}
      .tc-empty p{font-size:13px}
      .tc-viewer{
  position:fixed;
  inset:0;
  z-index:99999;
  background:#252525;
  display:flex;
  flex-direction:column;
  padding:10px;
  box-sizing:border-box;
}

.tc-viewer-head{
  display:flex;
  align-items:center;
  gap:8px;
  padding:4px 0 10px;
  color:#fff;
  flex-shrink:0;
}

.tc-viewer-title{
  flex:1;
  min-width:0;
  font-size:14px;
  font-weight:600;
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap;
}

.tc-viewer-btn{
  border:1px solid rgba(255,255,255,.3);
  background:rgba(255,255,255,.12);
  color:#fff;
  border-radius:9px;
  padding:9px 12px;
  font:inherit;
  text-decoration:none;
  cursor:pointer;
  white-space:nowrap;
}

.tc-pdf-scroll{
  flex:1;
  min-height:0;
  overflow:auto;
  overflow-x:hidden;
  background:#525252;
  border-radius:9px;
  padding:12px 0 25px;
  box-sizing:border-box;
  overscroll-behavior:contain;
  -webkit-overflow-scrolling:touch;
}

.tc-pdf-pages{
  width:100%;
  display:flex;
  flex-direction:column;
  align-items:center;
  gap:14px;
}

.tc-pdf-page{
  display:block;
  background:#fff;
  box-shadow:0 2px 12px rgba(0,0,0,.35);
  max-width:100%;
}

.tc-pdf-page canvas{
  display:block;
  max-width:100%;
  height:auto;
}

.tc-pdf-loading{
  color:white;
  text-align:center;
  padding:30px 15px;
}

.tc-loading{
  padding:25px;
  text-align:center;
  color:var(--mute);
}

@media(max-width:520px){
  .tc-viewer{padding:5px}
  .tc-viewer-head{gap:5px;padding-bottom:7px}
  .tc-viewer-btn{padding:8px 10px;font-size:13px}
  .tc-viewer-title{font-size:12px}
  .tc-pdf-scroll{padding:7px 0 20px}
  .tc-pdf-pages{gap:9px}
}
    `;
    document.head.appendChild(style);
  }

  async function loadFiles() {
    const version = ++requestVersion;

    if (root) {
      root.innerHTML = `
        <div class="tc-loading">
          <div style="font-size:28px;margin-bottom:10px">⏳</div>
          Завантажуємо технологічні картки...
        </div>
      `;
    }

    try {
      const result = await api("techCards");

      if (version !== requestVersion || !root) return;

      files = Array.isArray(result) ? result : [];
      render();
    } catch (error) {
      if (version !== requestVersion || !root) return;

      root.innerHTML = `
        <div class="tc-page">
          <button type="button" class="btn" data-act="back">← Назад</button>
          <h1>Технологічні картки</h1>
          <div class="card" style="margin-top:15px">
            <b>Не вдалося завантажити каталог</b>
            <p class="mute">${escHtml(error.message || "Невідома помилка")}</p>
            <button type="button" class="btn" data-act="refresh">Спробувати ще раз</button>
          </div>
        </div>
      `;
    }
  }

  function closePdf() {
  pdfRenderVersion++;

  if (pdfResizeObserver) {
    pdfResizeObserver.disconnect();
    pdfResizeObserver = null;
  }

  if (pdfDocument) {
    pdfDocument.destroy().catch(() => {});
    pdfDocument = null;
  }

  if (pdfUrl) {
    URL.revokeObjectURL(pdfUrl);
    pdfUrl = null;
  }

  const viewer = document.querySelector(".tc-viewer");
  if (viewer) viewer.remove();
}


async function renderPdfPages(viewer, keepPosition = false) {
  if (!pdfDocument || !document.body.contains(viewer)) return;

  const version = ++pdfRenderVersion;
  const scroll = viewer.querySelector(".tc-pdf-scroll");
  const pagesContainer = viewer.querySelector(".tc-pdf-pages");

  if (!scroll || !pagesContainer) return;

  const previousScroll = keepPosition ? scroll.scrollTop : 0;

  pagesContainer.innerHTML = "";

  const availableWidth = Math.max(200, scroll.clientWidth - 16);

  for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber++) {
    if (version !== pdfRenderVersion) return;

    const page = await pdfDocument.getPage(pageNumber);

    if (version !== pdfRenderVersion) return;

    const originalViewport = page.getViewport({ scale: 1 });

    const fitScale = availableWidth / originalViewport.width;
    const scale = fitScale * pdfZoom;

    const viewport = page.getViewport({ scale });

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const wrapper = document.createElement("div");
    wrapper.className = "tc-pdf-page";
    wrapper.style.width = viewport.width + "px";

    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");

    canvas.width = Math.floor(viewport.width * pixelRatio);
    canvas.height = Math.floor(viewport.height * pixelRatio);

    canvas.style.width = viewport.width + "px";
    canvas.style.height = viewport.height + "px";

    wrapper.appendChild(canvas);
    pagesContainer.appendChild(wrapper);

    await page.render({
      canvasContext: context,
      viewport: viewport,
      transform: pixelRatio !== 1
        ? [pixelRatio, 0, 0, pixelRatio, 0, 0]
        : null
    }).promise;
  }

  if (version === pdfRenderVersion && keepPosition) {
    scroll.scrollTop = previousScroll;
  }

  const pageCount = viewer.querySelector("[data-tc-page-count]");
  if (pageCount) {
    pageCount.textContent = pdfDocument.numPages + " стор.";
  }
}


async function openPdf(file) {
  closePdf();

  pdfZoom = 1;

  const viewer = document.createElement("div");
  viewer.className = "tc-viewer";

  viewer.innerHTML = `
    <div class="tc-viewer-head">
      <div class="tc-viewer-title">${escHtml(file.name)}</div>

      <span
        data-tc-page-count
        style="font-size:11px;color:#ccc;white-space:nowrap"
      ></span>

      <button
        type="button"
        class="tc-viewer-btn"
        data-tc-zoom="-"
        aria-label="Зменшити масштаб"
      >−</button>

      <button
        type="button"
        class="tc-viewer-btn"
        data-tc-zoom="+"
        aria-label="Збільшити масштаб"
      >+</button>

      <a
        class="tc-viewer-btn"
        data-tc-download
        href="#"
        download
      >↓</a>

      <button
        type="button"
        class="tc-viewer-btn"
        data-tc-close
      >✕</button>
    </div>

    <div class="tc-pdf-scroll">
      <div class="tc-pdf-loading">
        <div style="font-size:28px;margin-bottom:10px">⏳</div>
        Завантажуємо PDF...
      </div>
      <div class="tc-pdf-pages"></div>
    </div>
  `;

  document.body.appendChild(viewer);

  viewer.addEventListener("click", async event => {
    const closeButton = event.target.closest("[data-tc-close]");

    if (closeButton) {
      closePdf();
      return;
    }

    const zoomButton = event.target.closest("[data-tc-zoom]");

    if (zoomButton && pdfDocument) {
      const direction = zoomButton.dataset.tcZoom;

      if (direction === "+") {
        pdfZoom = Math.min(3, +(pdfZoom + 0.2).toFixed(2));
      } else {
        pdfZoom = Math.max(0.5, +(pdfZoom - 0.2).toFixed(2));
      }

      await renderPdfPages(viewer, true);
    }
  });

  try {
    const result = await api("techCardPdf", { fileId: file.id });

    if (!document.body.contains(viewer)) return;

    const raw = atob(result.base64);
    const bytes = new Uint8Array(raw.length);

    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i);
    }

    const blob = new Blob([bytes], { type: "application/pdf" });
    pdfUrl = URL.createObjectURL(blob);

    const download = viewer.querySelector("[data-tc-download]");
    download.href = pdfUrl;
    download.download = result.name || file.name;

    const pdfjs = await loadPdfJs();

    if (!document.body.contains(viewer)) return;

    const loadingTask = pdfjs.getDocument({
      data: bytes
    });

    pdfDocument = await loadingTask.promise;

    if (!document.body.contains(viewer)) {
      pdfDocument.destroy().catch(() => {});
      pdfDocument = null;
      return;
    }

    const loading = viewer.querySelector(".tc-pdf-loading");
    if (loading) loading.remove();

    await renderPdfPages(viewer);

    // Підлаштовуємо ширину при зміні розміру екрана.
    const scroll = viewer.querySelector(".tc-pdf-scroll");

    if (window.ResizeObserver && scroll) {
      pdfResizeObserver = new ResizeObserver(() => {
        renderPdfPages(viewer, true);
      });

      pdfResizeObserver.observe(scroll);
    }

  } catch (error) {
    if (!document.body.contains(viewer)) return;

    const scroll = viewer.querySelector(".tc-pdf-scroll");

    if (scroll) {
      scroll.innerHTML = `
        <div style="color:white;padding:25px;text-align:center">
          <div style="font-size:30px;margin-bottom:12px">⚠️</div>
          Не вдалося відкрити PDF.<br><br>
          ${escHtml(error.message || "Невідома помилка")}
        </div>
      `;
    }
  }
}
  function onClick(event) {
  if (!active) return;

  const button = event.target.closest("button");
  if (!button || !root || !root.contains(button)) return;

  if (button.dataset.act === "back") {
    active = false;
    closePdf();
    requestVersion++;

    if (typeof onBack === "function") onBack();
    return;
  }

  if (button.dataset.act === "refresh") {
    loadFiles();
    return;
  }

  if (button.dataset.category) {
    category = button.dataset.category;
    render();
    return;
  }

  if (button.dataset.fileId) {
    const file = files.find(
      item => String(item.id) === button.dataset.fileId
    );
    if (file) openPdf(file);
  }
}
  function onInput(event) {
  if (!active) return;

  if (event.target.matches("[data-search]")) {
    search = event.target.value;
    const position = event.target.selectionStart;

    render();

    const input = root.querySelector("[data-search]");
    if (input) {
      input.focus();
      input.setSelectionRange(position, position);
    }
  }
}

  function mount(element, backCallback) {
  closePdf();

  root = element;
  onBack = backCallback || null;
  files = [];
  category = "Усі";
  search = "";
  active = true;

  if (eventsRoot !== root) {
    if (eventsRoot) {
      eventsRoot.removeEventListener("click", onClick);
      eventsRoot.removeEventListener("input", onInput);
    }

    root.addEventListener("click", onClick);
    root.addEventListener("input", onInput);

    eventsRoot = root;
  }

  loadFiles();
}

function reset() {
  requestVersion++;
  active = false;
  closePdf();

  if (eventsRoot) {
    eventsRoot.removeEventListener("click", onClick);
    eventsRoot.removeEventListener("input", onInput);
    eventsRoot = null;
  }

  if (root) root.innerHTML = "";

  root = null;
  onBack = null;
  files = [];
  category = "Усі";
  search = "";
}

  return { mount, reset };
})();
