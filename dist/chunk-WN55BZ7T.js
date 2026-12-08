'use client';

// src/book-viewer/sources.ts
var LETTER = { width: 816, height: 1056 };
var libraries = /* @__PURE__ */ new Map();
var importUrl = (url) => import(
  /* webpackIgnore: true */
  /* @vite-ignore */
  url
);
async function loadLibrary(moduleUrl, wasmUrl, again) {
  const src = new URL(moduleUrl, window.location.href);
  if (again) src.searchParams.set("r", String(Date.now()));
  const { PDFiumLibrary } = await importUrl(src.href);
  return PDFiumLibrary.init({ wasmUrl: new URL(wasmUrl, window.location.href).href });
}
function getPdfium(where = {}) {
  const moduleUrl = where.moduleUrl ?? "/vendor/pdfium.mjs";
  const wasmUrl = where.wasmUrl ?? "/vendor/pdfium.wasm";
  const key = `${moduleUrl} ${wasmUrl}`;
  let made = libraries.get(key);
  if (!made) {
    const p = loadLibrary(moduleUrl, wasmUrl, false).catch(() => loadLibrary(moduleUrl, wasmUrl, true)).catch((err) => {
      if (libraries.get(key) === p) libraries.delete(key);
      throw new Error(`The PDF engine did not load: ${err?.message ?? err}`);
    });
    p.catch(() => {
    });
    libraries.set(key, p);
    made = p;
  }
  return made;
}
async function readBody(res, onProgress) {
  const total = Number(res.headers.get("content-length") ?? 0) || 0;
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(got, total);
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
function pdfSource(url, opts = {}) {
  return async ({ progress, signal }) => {
    const [library, bytes] = await Promise.all([
      (opts.library ?? (() => getPdfium(opts.pdfium)))(),
      fetch(url, { ...opts.init, signal }).then((res) => {
        if (!res.ok) throw new Error(`Could not fetch the booklet (${res.status})`);
        return readBody(res, progress);
      })
    ]);
    const doc = await library.loadDocument(bytes);
    const count = doc.getPageCount();
    const first = doc.getPage(0).getOriginalSize();
    const width = opts.leafWidth ?? LETTER.width;
    const leaf = { width, height: Math.round(width * first.originalHeight / first.originalWidth) };
    const oversample = opts.oversample ?? 2;
    const scratch = document.createElement("canvas");
    const ctx = scratch.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("This browser gave no 2D canvas");
    const urls = [];
    return {
      count,
      leaf,
      async draw(n) {
        const page = doc.getPage(n);
        const { originalWidth } = page.getOriginalSize();
        const image = await page.render({ scale: leaf.width / originalWidth * oversample, render: "bitmap" });
        scratch.width = image.width;
        scratch.height = image.height;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
        const blob = await new Promise((res) => scratch.toBlob(res, "image/jpeg", opts.quality ?? 0.92));
        if (!blob) throw new Error(`Leaf ${n + 1} could not be encoded`);
        const u = URL.createObjectURL(blob);
        urls.push(u);
        return u;
      },
      dispose() {
        urls.forEach((u) => URL.revokeObjectURL(u));
        try {
          doc.destroy();
        } catch {
        }
      }
    };
  };
}
function imageSource(urls, leaf) {
  return async () => {
    if (urls.length === 0) throw new Error("The book has no leaves");
    let size = leaf;
    if (!size) {
      const img = new Image();
      img.src = urls[0];
      await img.decode();
      size = { width: LETTER.width, height: Math.round(LETTER.width * img.naturalHeight / img.naturalWidth) };
    }
    return { count: urls.length, leaf: size, draw: async (n) => urls[n] };
  };
}

// src/book-viewer/viewer.ts
var DEFAULT_LABELS = {
  frontCover: "Front cover",
  backCover: "Back cover",
  page: "Page {n}",
  pages: "Pages {a}\u2013{b}",
  cover: "Cover",
  back: "\u2039 Back",
  next: "Next \u203A",
  prevPage: "Previous page",
  nextPage: "Next page",
  fullscreen: "Full screen",
  download: "Download PDF",
  hint: "\u2190 \u2192 to turn \xB7 click either side",
  opening: "Opening the booklet\u2026",
  downloading: "Opening the booklet\u2026 {p}%",
  failed: "Could not open the booklet: {error}"
};
var fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
var el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
var chevron = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
var DOWNLOAD_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v8"/><path d="M4.8 7.5 8 10.7l3.2-3.2"/><path d="M2.5 13.5h11"/></svg>';
var ARROW_ROOM = 76;
var isTyping = (t) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
function createBookViewer(host, options) {
  const L = { ...DEFAULT_LABELS, ...options.labels };
  const firstFolio = options.firstFolio ?? 1;
  const backCover = options.backCover ?? true;
  const requested = options.mode ?? "auto";
  const singleBelow = options.singleBelow ?? 700;
  const start = Math.max(0, Math.floor(options.start ?? 0));
  const eager = Math.max(options.eager ?? 4, start + 2);
  const flippingTime = options.flippingTime ?? 700;
  const controls = { bar: true, cover: true, fullscreen: true, download: true, hint: true, arrows: false, ...options.controls };
  const source = typeof options.source === "string" ? pdfSource(options.source) : options.source;
  const downloadUrl = options.downloadUrl !== void 0 ? options.downloadUrl : typeof options.source === "string" ? options.source : null;
  const root = el("div", "na-book");
  root.tabIndex = -1;
  const stage = el("div", "na-book__stage");
  const zonePrev = el("div", "na-book__zone na-book__zone--prev");
  const zoneNext = el("div", "na-book__zone na-book__zone--next");
  zonePrev.setAttribute("aria-hidden", "true");
  zoneNext.setAttribute("aria-hidden", "true");
  const scaler = el("div", "na-book__scaler");
  const boot = el("div", "na-book__boot", L.opening);
  boot.setAttribute("role", "status");
  const hint = el("div", "na-book__hint", L.hint);
  stage.append(zonePrev, zoneNext, scaler, boot);
  if (controls.hint) stage.append(hint);
  const arrow = (side, label, d) => {
    const b = el("button", `na-pill na-pill--secondary na-pill--icon na-book__arrow na-book__arrow--${side}`);
    b.type = "button";
    b.disabled = true;
    b.setAttribute("aria-label", label);
    b.innerHTML = chevron(d);
    return b;
  };
  const arrowPrev = arrow("prev", L.prevPage, "M14.5 5.5 8 12l6.5 6.5");
  const arrowNext = arrow("next", L.nextPage, "M9.5 5.5 16 12l-6.5 6.5");
  if (controls.arrows) {
    stage.append(arrowPrev, arrowNext);
    root.dataset.arrows = "";
  }
  root.append(stage);
  const pill = (cls, text) => {
    const b = el("button", `na-pill na-pill--sm ${cls}`, text);
    b.type = "button";
    b.disabled = true;
    return b;
  };
  const bar = el("div", "na-book__bar na-bar");
  const title = el("span", "na-book__title", options.title ?? "");
  const btnCover = pill("na-pill--secondary", L.cover);
  const btnBack = pill("na-pill--secondary", L.back);
  const folio = el("span", "na-book__folio na-folio");
  folio.setAttribute("aria-live", "polite");
  const btnNext = pill("", L.next);
  const btnFull = pill("na-pill--secondary na-book__fullscreen", L.fullscreen);
  btnFull.disabled = false;
  const download = el("a", "na-pill na-pill--secondary na-pill--sm na-book__download");
  download.innerHTML = DOWNLOAD_ICON;
  download.append(L.download);
  if (downloadUrl) {
    download.href = downloadUrl;
    download.setAttribute("download", options.downloadName ?? "");
  }
  bar.append(title, el("span", "na-book__spacer"));
  if (controls.cover) bar.append(btnCover);
  if (controls.arrows) bar.append(folio);
  else bar.append(btnBack, folio, btnNext);
  if (controls.fullscreen && document.fullscreenEnabled !== false) bar.append(btnFull);
  bar.append(el("span", "na-book__spacer"));
  if (controls.download && downloadUrl) bar.append(download);
  if (controls.bar) root.append(bar);
  host.replaceChildren(root);
  let dead = false;
  const abort = new AbortController();
  let opened = null;
  let leaf = { width: 816, height: 1056 };
  const pictures = [];
  let imgs = [];
  let flip = null;
  let PageFlip = null;
  let mode = "spread";
  const state = {
    index: 0,
    total: 0,
    ready: false,
    atStart: true,
    atEnd: false,
    mode,
    label: "",
    error: null
  };
  const modeFor = (width) => requested === "auto" ? width < singleBelow ? "single" : "spread" : requested;
  let zoom = 1;
  const place = () => {
    const alone = mode === "single" || state.ready && (state.atStart || state.atEnd);
    root.style.setProperty("--na-book-half", `${((alone ? 0.5 : 1) * leaf.width * zoom).toFixed(1)}px`);
  };
  const fit = () => {
    const w = stage.clientWidth - (controls.arrows ? 2 * ARROW_ROOM : 0);
    const h = stage.clientHeight;
    const k = mode === "single" ? Math.min((w - 24) / leaf.width, (h - 24) / leaf.height, 1) : Math.min((w - 96) / (leaf.width * 2), (h - 40) / leaf.height, 1);
    zoom = Math.max(k, 0.05);
    scaler.style.zoom = String(zoom);
    place();
  };
  const labelFor = (index, total) => {
    if (!state.ready) return "";
    if (index <= 0) return L.frontCover;
    if (backCover && index >= total - 1) return L.backCover;
    const left = firstFolio + (index - 1);
    const lastNumbered = backCover ? total - 2 : total - 1;
    return mode === "spread" && index + 1 <= lastNumbered ? fill(L.pages, { a: left, b: left + 1 }) : fill(L.page, { n: left });
  };
  const sync = (index = flip?.getCurrentPageIndex() ?? 0) => {
    const total = state.total;
    state.index = index;
    state.atStart = index <= 0;
    state.atEnd = total > 0 && index >= total - 1;
    state.mode = mode;
    state.label = labelFor(index, total);
    root.dataset.mode = mode;
    zonePrev.dataset.end = state.atStart ? "1" : "0";
    zoneNext.dataset.end = state.atEnd ? "1" : "0";
    btnCover.disabled = !state.ready || state.atStart;
    btnBack.disabled = !state.ready || state.atStart;
    btnNext.disabled = !state.ready || state.atEnd;
    arrowPrev.disabled = btnBack.disabled;
    arrowNext.disabled = btnNext.disabled;
    folio.textContent = state.label;
    hint.dataset.gone = index === 0 ? "0" : "1";
    if (state.ready) {
      const shift = mode === "single" ? 0 : state.atStart ? -leaf.width / 2 : state.atEnd ? leaf.width / 2 : 0;
      scaler.style.transition = `transform ${flippingTime}ms ease`;
      scaler.style.transform = `translateX(${shift}px)`;
    }
    place();
    options.onChange?.({ ...state });
  };
  const bind = () => {
    if (!PageFlip || !opened) return 0;
    const at = flip?.getCurrentPageIndex() ?? start;
    try {
      flip?.destroy();
    } catch {
    }
    const book = el("div", "na-book__leaves");
    imgs = [];
    for (let i = 0; i < opened.count; i++) {
      const page = el("div", `na-book__page ${i % 2 === 0 ? "na-book__page--right" : "na-book__page--left"}`);
      page.style.width = `${leaf.width}px`;
      page.style.height = `${leaf.height}px`;
      const img = el("img");
      img.alt = i === 0 ? L.frontCover : backCover && i === opened.count - 1 ? L.backCover : fill(L.page, { n: firstFolio + i - 1 });
      img.draggable = false;
      if (pictures[i]) img.src = pictures[i];
      page.append(img);
      options.decorate?.(page, i);
      book.append(page);
      imgs.push(img);
    }
    scaler.replaceChildren(book);
    fit();
    const f = new PageFlip(book, {
      width: leaf.width,
      height: leaf.height,
      size: "fixed",
      showCover: true,
      // leaf 1 alone, then 2-3, 4-5 … and the last leaf alone
      usePortrait: mode === "single",
      useMouseEvents: false,
      // the book is zoomed to fit; see the header note
      drawShadow: false,
      maxShadowOpacity: 0,
      flippingTime,
      autoSize: false,
      mobileScrollSupport: false
    });
    f.loadFromHTML(book.querySelectorAll(".na-book__page"));
    f.on("flip", () => sync());
    flip = f;
    const opensAt = Math.max(0, Math.min(at, opened.count - 1));
    if (opensAt > 0) f.turnToPage(opensAt);
    return opensAt;
  };
  const go = (dir) => {
    if (!flip) return;
    if (dir > 0) flip.flipNext();
    else flip.flipPrev();
    setTimeout(() => !dead && sync(), 40);
  };
  const turnTo = (i) => {
    if (!flip) return;
    flip.turnToPage(Math.max(0, Math.min(i, state.total - 1)));
    sync();
  };
  let onScreen = options.keyboard !== "visible";
  const seen = options.keyboard === "visible" ? new IntersectionObserver((entries) => onScreen = entries.some((x) => x.intersectionRatio >= 0.5), {
    threshold: [0, 0.5, 1]
  }) : null;
  seen?.observe(root);
  const onKey = (e) => {
    if (!flip || !onScreen || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
    if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") go(1);
    else if (e.key === "ArrowLeft" || e.key === "PageUp") go(-1);
    else if (e.key === "Home") turnTo(0);
    else if (e.key === "End")
      turnTo(state.total - 1);
    else return;
    e.preventDefault();
  };
  const keyTarget = options.keyboard === false ? null : options.keyboard === "focus" ? root : window;
  keyTarget?.addEventListener("keydown", onKey);
  const sideOf = (x) => {
    const r = stage.getBoundingClientRect();
    return x < r.left + r.width / 2 ? "prev" : "next";
  };
  scaler.addEventListener("click", (e) => {
    if (e.target?.closest?.("a")) return;
    go(sideOf(e.clientX) === "prev" ? -1 : 1);
  });
  scaler.addEventListener("mousemove", (e) => {
    const side = sideOf(e.clientX);
    scaler.dataset.side = (side === "prev" ? state.atStart : state.atEnd) ? "end" : side;
  });
  zonePrev.addEventListener("click", () => go(-1));
  zoneNext.addEventListener("click", () => go(1));
  btnBack.addEventListener("click", () => go(-1));
  btnNext.addEventListener("click", () => go(1));
  arrowPrev.addEventListener("click", () => go(-1));
  arrowNext.addEventListener("click", () => go(1));
  btnCover.addEventListener("click", () => turnTo(0));
  btnFull.addEventListener("click", () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.requestFullscreen?.();
  });
  const observer = new ResizeObserver(() => {
    if (dead) return;
    const next = modeFor(root.clientWidth);
    if (next !== mode) {
      mode = next;
      if (state.ready) sync(bind());
      else sync();
    }
    fit();
  });
  mode = modeFor(root.clientWidth || host.clientWidth);
  root.dataset.mode = mode;
  observer.observe(root);
  observer.observe(stage);
  const fail = (e) => {
    if (dead) return;
    state.error = e instanceof Error ? e.message : String(e);
    boot.hidden = false;
    boot.textContent = fill(L.failed, { error: state.error });
    options.onChange?.({ ...state });
  };
  (async () => {
    try {
      const [mod, src] = await Promise.all([
        import("page-flip/dist/js/page-flip.module.js"),
        source({
          signal: abort.signal,
          progress: (got, total) => {
            if (!dead && total > 0) boot.textContent = fill(L.downloading, { p: Math.floor(got / total * 100) });
          }
        })
      ]);
      if (dead) {
        src.dispose?.();
        return;
      }
      PageFlip = mod.PageFlip;
      opened = src;
      leaf = src.leaf;
      state.total = src.count;
      const draw = async (n, tries = 0) => {
        if (dead || !opened) return;
        let url;
        try {
          url = await opened.draw(n);
        } catch {
          if (tries < 1) {
            await new Promise((r) => setTimeout(r, 600));
            return draw(n, tries + 1);
          }
          return;
        }
        if (dead) return;
        pictures[n] = url;
        if (imgs[n]) imgs[n].src = url;
      };
      for (let i = 0; i < Math.min(eager, src.count); i++) await draw(i);
      if (dead) return;
      state.ready = true;
      boot.hidden = true;
      btnFull.disabled = false;
      sync(bind());
      for (let i = eager; i < src.count; i++) {
        if (dead) return;
        await draw(i);
      }
    } catch (e) {
      fail(e);
    }
  })();
  return {
    next: () => go(1),
    prev: () => go(-1),
    turnTo,
    getState: () => ({ ...state }),
    destroy() {
      if (dead) return;
      dead = true;
      abort.abort();
      observer.disconnect();
      seen?.disconnect();
      keyTarget?.removeEventListener("keydown", onKey);
      try {
        flip?.destroy();
      } catch {
      }
      flip = null;
      opened?.dispose?.();
      host.replaceChildren();
    }
  };
}

export {
  LETTER,
  getPdfium,
  pdfSource,
  imageSource,
  DEFAULT_LABELS,
  createBookViewer
};
//# sourceMappingURL=chunk-WN55BZ7T.js.map