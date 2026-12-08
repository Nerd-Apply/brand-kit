/**
 * viewer.ts: a book, bound and turned. The one book viewer.
 *
 * Plain DOM, no framework: `createBookViewer(element, options)` builds the
 * stage, the leaves and the bar inside `element`, and returns a handle. The
 * React <BookViewer> is a thin wrapper over this, and an HTML page can call it
 * directly. page-flip moves the leaf elements into its own wrappers mid-turn
 * and reads their geometry; a framework reconciling the same nodes underneath
 * it is a fight with one loser, so nothing here is rendered by React.
 *
 * Lifted from NerdApply_Sales_Demos handoff/viewer-template Flipbook.tsx,
 * which took the turn from nerdapply-report-lab report/preview/booklet.ts:
 *
 *   - THE TURN IS StPageFlip (npm page-flip 2.0.7, the same build the viewers
 *     vendored). Its own mouse handling is off: it hit-tests against unzoomed
 *     client coordinates while the book is zoomed to fit. Two click zones,
 *     arrow keys and the bar drive it instead.
 *   - THE BOOK IS LAID OUT AT TRUE LEAF SIZE and fitted with CSS `zoom`, not a
 *     transform, so each picture is sampled once (see book-viewer.css).
 *   - A SPREAD IS ALWAYS RESERVED, so the book does not jump when the cover
 *     turns, and the book slides half a leaf on the covers so a closed book is
 *     centred instead of sitting beside a page-wide void.
 */
import { pdfSource, type BookSource, type LeafSize, type OpenedSource } from './sources';

export type BookMode = 'spread' | 'single' | 'auto';

export interface BookLabels {
  frontCover: string;
  backCover: string;
  /** `{n}` is the printed page number. */
  page: string;
  /** `{a}` and `{b}` are the two printed page numbers. */
  pages: string;
  cover: string;
  back: string;
  next: string;
  /** The side arrows' names, for a screen reader (controls.arrows). */
  prevPage: string;
  nextPage: string;
  fullscreen: string;
  download: string;
  hint: string;
  opening: string;
  /** `{p}` is the percentage. */
  downloading: string;
  /** `{error}` is the reason. */
  failed: string;
}

export const DEFAULT_LABELS: BookLabels = {
  frontCover: 'Front cover',
  backCover: 'Back cover',
  page: 'Page {n}',
  pages: 'Pages {a}–{b}',
  cover: 'Cover',
  back: '‹ Back',
  next: 'Next ›',
  prevPage: 'Previous page',
  nextPage: 'Next page',
  fullscreen: 'Full screen',
  download: 'Download PDF',
  hint: '← → to turn · click either side',
  opening: 'Opening the booklet…',
  downloading: 'Opening the booklet… {p}%',
  failed: 'Could not open the booklet: {error}',
};

export interface BookViewerState {
  /** page-flip's index of the leaf in view (the left one of a spread). */
  index: number;
  total: number;
  ready: boolean;
  atStart: boolean;
  atEnd: boolean;
  mode: 'spread' | 'single';
  /** What the bar shows, e.g. "Pages 4–5". */
  label: string;
  error: string | null;
}

export interface BookViewerOptions {
  /** A PDF URL, or any BookSource (pdfSource, imageSource, or your own). */
  source: string | BookSource;
  /** The report's name, bottom left. Never another entity's. */
  title?: string;
  /** The printed folio on leaf 2 (index 1). Readiness counts from 1, Yield from 2. Default 1. */
  firstFolio?: number;
  /** Whether the last leaf is a back cover (named, not numbered). Default true. A web copy without one passes false. */
  backCover?: boolean;
  /**
   * spread: two leaves (desktop). single: one leaf per view (phones).
   * auto (default): single when the book's own width is under `singleBelow`.
   */
  mode?: BookMode;
  /** Width in px below which auto mode shows one leaf. Default 700. */
  singleBelow?: number;
  /** The Download PDF link. Defaults to the source URL when the source is a URL; null hides it. */
  downloadUrl?: string | null;
  /** What the browser names the downloaded file. */
  downloadName?: string;
  /**
   * Which controls show. All on by default but `arrows`. `bar: false` hides the whole bar. `arrows: true` puts a round
   * arrow at either side of the book to turn it, in place of the bar's Back and Next.
   */
  controls?: { bar?: boolean; cover?: boolean; fullscreen?: boolean; download?: boolean; hint?: boolean; arrows?: boolean };
  /**
   * Arrow keys, Page Up/Down, space, Home, End. 'window' (default) listens on
   * the window; 'visible' listens on the window but only while at least half
   * the book is on screen (a book further down a page that scrolls); 'focus'
   * only while the book has focus.
   */
  keyboard?: 'window' | 'visible' | 'focus' | false;
  /**
   * The leaf the book opens at, by page-flip index (0 = front cover, 1 = the first spread). Default 0. Leaves up to
   * it are drawn before the book opens.
   */
  start?: number;
  /** Leaves drawn before the book opens; the rest follow while the cover is read. Default 4. */
  eager?: number;
  /** Turn time in ms. Default 700. */
  flippingTime?: number;
  labels?: Partial<BookLabels>;
  onChange?(state: BookViewerState): void;
  /**
   * Called for every leaf element each time the book is bound (and again if a
   * change of mode rebinds it). Add overlays here, such as link boxes. A click
   * on an <a> inside a leaf follows the link; anywhere else on the book turns.
   */
  decorate?(page: HTMLElement, index: number): void;
}

export interface BookViewer {
  next(): void;
  prev(): void;
  /** Turn to a leaf by page-flip index (0 = front cover). */
  turnTo(index: number): void;
  getState(): BookViewerState;
  destroy(): void;
}

interface PageFlipLike {
  loadFromHTML(items: NodeListOf<Element> | Element[]): void;
  getCurrentPageIndex(): number;
  flipNext(): void;
  flipPrev(): void;
  turnToPage(page: number): void;
  flip(page: number): void;
  on(event: string, handler: () => void): void;
  destroy(): void;
}

const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

const chevron = (d: string) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

const DOWNLOAD_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v8"/><path d="M4.8 7.5 8 10.7l3.2-3.2"/><path d="M2.5 13.5h11"/></svg>';

/** What each side arrow takes from the book's width: the button and the space round it (book-viewer.css). */
const ARROW_ROOM = 76;

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function createBookViewer(host: HTMLElement, options: BookViewerOptions): BookViewer {
  const L: BookLabels = { ...DEFAULT_LABELS, ...options.labels };
  const firstFolio = options.firstFolio ?? 1;
  const backCover = options.backCover ?? true;
  const requested: BookMode = options.mode ?? 'auto';
  const singleBelow = options.singleBelow ?? 700;
  const start = Math.max(0, Math.floor(options.start ?? 0));
  const eager = Math.max(options.eager ?? 4, start + 2);
  const flippingTime = options.flippingTime ?? 700;
  const controls = { bar: true, cover: true, fullscreen: true, download: true, hint: true, arrows: false, ...options.controls };
  const source: BookSource = typeof options.source === 'string' ? pdfSource(options.source) : options.source;
  const downloadUrl =
    options.downloadUrl !== undefined ? options.downloadUrl : typeof options.source === 'string' ? options.source : null;

  /* ---- the DOM -------------------------------------------------------- */

  const root = el('div', 'na-book');
  root.tabIndex = -1;
  const stage = el('div', 'na-book__stage');
  const zonePrev = el('div', 'na-book__zone na-book__zone--prev');
  const zoneNext = el('div', 'na-book__zone na-book__zone--next');
  zonePrev.setAttribute('aria-hidden', 'true');
  zoneNext.setAttribute('aria-hidden', 'true');
  const scaler = el('div', 'na-book__scaler');
  const boot = el('div', 'na-book__boot', L.opening);
  boot.setAttribute('role', 'status');
  const hint = el('div', 'na-book__hint', L.hint);
  stage.append(zonePrev, zoneNext, scaler, boot);
  if (controls.hint) stage.append(hint);
  /* The side arrows: the one button set's round icon pill, either side of the book, hidden at the end they lead off. */
  const arrow = (side: 'prev' | 'next', label: string, d: string) => {
    const b = el('button', `na-pill na-pill--secondary na-pill--icon na-book__arrow na-book__arrow--${side}`);
    b.type = 'button';
    b.disabled = true;
    b.setAttribute('aria-label', label);
    b.innerHTML = chevron(d);
    return b;
  };
  const arrowPrev = arrow('prev', L.prevPage, 'M14.5 5.5 8 12l6.5 6.5');
  const arrowNext = arrow('next', L.nextPage, 'M9.5 5.5 16 12l-6.5 6.5');
  if (controls.arrows) {
    stage.append(arrowPrev, arrowNext);
    root.dataset.arrows = '';
  }
  root.append(stage);

  const pill = (cls: string, text: string) => {
    const b = el('button', `na-pill na-pill--sm ${cls}`, text);
    b.type = 'button';
    b.disabled = true;
    return b;
  };
  const bar = el('div', 'na-book__bar na-bar');
  const title = el('span', 'na-book__title', options.title ?? '');
  const btnCover = pill('na-pill--secondary', L.cover);
  const btnBack = pill('na-pill--secondary', L.back);
  const folio = el('span', 'na-book__folio na-folio');
  folio.setAttribute('aria-live', 'polite');
  const btnNext = pill('', L.next);
  const btnFull = pill('na-pill--secondary na-book__fullscreen', L.fullscreen);
  btnFull.disabled = false;
  const download = el('a', 'na-pill na-pill--secondary na-pill--sm na-book__download');
  download.innerHTML = DOWNLOAD_ICON;
  download.append(L.download);
  if (downloadUrl) {
    download.href = downloadUrl;
    download.setAttribute('download', options.downloadName ?? '');
  }
  bar.append(title, el('span', 'na-book__spacer'));
  if (controls.cover) bar.append(btnCover);
  if (controls.arrows) bar.append(folio);
  else bar.append(btnBack, folio, btnNext);
  if (controls.fullscreen && document.fullscreenEnabled !== false) bar.append(btnFull);
  bar.append(el('span', 'na-book__spacer'));
  if (controls.download && downloadUrl) bar.append(download);
  if (controls.bar) root.append(bar);

  host.replaceChildren(root);

  /* ---- state ---------------------------------------------------------- */

  let dead = false;
  const abort = new AbortController();
  let opened: OpenedSource | null = null;
  let leaf: LeafSize = { width: 816, height: 1056 };
  const pictures: (string | undefined)[] = [];
  let imgs: HTMLImageElement[] = [];
  let flip: PageFlipLike | null = null;
  let PageFlip: (new (el: HTMLElement, opts: Record<string, unknown>) => PageFlipLike) | null = null;
  let mode: 'spread' | 'single' = 'spread';
  const state: BookViewerState = {
    index: 0,
    total: 0,
    ready: false,
    atStart: true,
    atEnd: false,
    mode,
    label: '',
    error: null,
  };

  const modeFor = (width: number): 'spread' | 'single' =>
    requested === 'auto' ? (width < singleBelow ? 'single' : 'spread') : requested;

  let zoom = 1;
  /* Half the book's width on screen, for the side arrows to sit just outside it (book-viewer.css): a whole spread,
     or one leaf alone (a single-leaf view, or a cover, which the book recentres on). */
  const place = () => {
    const alone = mode === 'single' || (state.ready && (state.atStart || state.atEnd));
    root.style.setProperty('--na-book-half', `${((alone ? 0.5 : 1) * leaf.width * zoom).toFixed(1)}px`);
  };

  const fit = () => {
    /* Room either side for the arrows, when they are shown. */
    const w = stage.clientWidth - (controls.arrows ? 2 * ARROW_ROOM : 0);
    const h = stage.clientHeight;
    const k =
      mode === 'single'
        ? Math.min((w - 24) / leaf.width, (h - 24) / leaf.height, 1)
        : Math.min((w - 96) / (leaf.width * 2), (h - 40) / leaf.height, 1);
    zoom = Math.max(k, 0.05);
    scaler.style.zoom = String(zoom);
    place();
  };

  const labelFor = (index: number, total: number): string => {
    if (!state.ready) return '';
    if (index <= 0) return L.frontCover;
    if (backCover && index >= total - 1) return L.backCover;
    /* Leaf 2 is index 1 and prints firstFolio; every leaf after it is that
       number plus how far past leaf 2 it sits. The covers carry no number. */
    const left = firstFolio + (index - 1);
    const lastNumbered = backCover ? total - 2 : total - 1;
    return mode === 'spread' && index + 1 <= lastNumbered ? fill(L.pages, { a: left, b: left + 1 }) : fill(L.page, { n: left });
  };

  const sync = (index = flip?.getCurrentPageIndex() ?? 0) => {
    const total = state.total;
    state.index = index;
    state.atStart = index <= 0;
    state.atEnd = total > 0 && index >= total - 1;
    state.mode = mode;
    state.label = labelFor(index, total);
    root.dataset.mode = mode;

    zonePrev.dataset.end = state.atStart ? '1' : '0';
    zoneNext.dataset.end = state.atEnd ? '1' : '0';
    btnCover.disabled = !state.ready || state.atStart;
    btnBack.disabled = !state.ready || state.atStart;
    btnNext.disabled = !state.ready || state.atEnd;
    arrowPrev.disabled = btnBack.disabled;
    arrowNext.disabled = btnNext.disabled;
    folio.textContent = state.label;
    /* It has done its job the moment somebody turns a page. */
    hint.dataset.gone = index === 0 ? '0' : '1';

    /* THE BOOK RECENTRES ON A COVER: page-flip reserves the spread's width, so
       a lone cover would sit beside a page-wide void. The slide runs for the
       turn's own duration, so it happens during the turn, not after it. */
    if (state.ready) {
      const shift = mode === 'single' ? 0 : state.atStart ? -leaf.width / 2 : state.atEnd ? leaf.width / 2 : 0;
      scaler.style.transition = `transform ${flippingTime}ms ease`;
      scaler.style.transform = `translateX(${shift}px)`;
    }
    place();
    options.onChange?.({ ...state });
  };

  /**
   * (Re)binds page-flip over fresh leaf elements. Drawn pictures are kept. Returns the leaf it opened at: page-flip
   * does not report a turnToPage made straight after binding until its first turn, so the caller syncs to this.
   */
  const bind = (): number => {
    if (!PageFlip || !opened) return 0;
    const at = flip?.getCurrentPageIndex() ?? start;
    try {
      flip?.destroy(); // removes the old book element too
    } catch {
      /* page-flip throws if it never finished binding */
    }
    const book = el('div', 'na-book__leaves');
    imgs = [];
    for (let i = 0; i < opened.count; i++) {
      /* Even index sits on the right of a spread, odd on the left: leaf 1 is
         index 0, which is why the cover lands on the right, alone. */
      const page = el('div', `na-book__page ${i % 2 === 0 ? 'na-book__page--right' : 'na-book__page--left'}`);
      page.style.width = `${leaf.width}px`;
      page.style.height = `${leaf.height}px`;
      const img = el('img');
      img.alt =
        i === 0 ? L.frontCover : backCover && i === opened.count - 1 ? L.backCover : fill(L.page, { n: firstFolio + i - 1 });
      img.draggable = false;
      if (pictures[i]) img.src = pictures[i]!;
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
      size: 'fixed',
      showCover: true, // leaf 1 alone, then 2-3, 4-5 … and the last leaf alone
      usePortrait: mode === 'single',
      useMouseEvents: false, // the book is zoomed to fit; see the header note
      drawShadow: false,
      maxShadowOpacity: 0,
      flippingTime,
      autoSize: false,
      mobileScrollSupport: false,
    });
    f.loadFromHTML(book.querySelectorAll('.na-book__page'));
    f.on('flip', () => sync());
    flip = f;
    const opensAt = Math.max(0, Math.min(at, opened.count - 1));
    if (opensAt > 0) f.turnToPage(opensAt);
    return opensAt;
  };

  const go = (dir: 1 | -1) => {
    if (!flip) return;
    if (dir > 0) flip.flipNext();
    else flip.flipPrev();
    /* page-flip fires 'flip' at the END of the turn; this keeps the bar honest
       from the moment the turn starts. */
    setTimeout(() => !dead && sync(), 40);
  };
  const turnTo = (i: number) => {
    if (!flip) return;
    flip.turnToPage(Math.max(0, Math.min(i, state.total - 1)));
    sync();
  };

  /* ---- input ---------------------------------------------------------- */

  let onScreen = options.keyboard !== 'visible';
  const seen =
    options.keyboard === 'visible'
      ? new IntersectionObserver((entries) => (onScreen = entries.some((x) => x.intersectionRatio >= 0.5)), {
          threshold: [0, 0.5, 1],
        })
      : null;
  seen?.observe(root);

  const onKey = (e: KeyboardEvent) => {
    if (!flip || !onScreen || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') go(1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(-1);
    else if (e.key === 'Home') turnTo(0);
    /* page-flip re-parents the leaves, so count from the source, not the DOM. */ else if (e.key === 'End')
      turnTo(state.total - 1);
    else return;
    e.preventDefault();
  };
  const keyTarget: (Window | HTMLElement) | null =
    options.keyboard === false ? null : options.keyboard === 'focus' ? root : window;
  keyTarget?.addEventListener('keydown', onKey as EventListener);

  /* The book sits above the click zones so links on a leaf can be clicked. A
     click anywhere else on it turns by which half of the stage it landed in,
     the same as the zones beside it. */
  const sideOf = (x: number) => {
    const r = stage.getBoundingClientRect();
    return x < r.left + r.width / 2 ? 'prev' : 'next';
  };
  scaler.addEventListener('click', (e) => {
    if ((e.target as Element | null)?.closest?.('a')) return;
    go(sideOf(e.clientX) === 'prev' ? -1 : 1);
  });
  scaler.addEventListener('mousemove', (e) => {
    const side = sideOf(e.clientX);
    scaler.dataset.side = (side === 'prev' ? state.atStart : state.atEnd) ? 'end' : side;
  });
  zonePrev.addEventListener('click', () => go(-1));
  zoneNext.addEventListener('click', () => go(1));
  btnBack.addEventListener('click', () => go(-1));
  btnNext.addEventListener('click', () => go(1));
  arrowPrev.addEventListener('click', () => go(-1));
  arrowNext.addEventListener('click', () => go(1));
  btnCover.addEventListener('click', () => turnTo(0));
  btnFull.addEventListener('click', () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.requestFullscreen?.();
  });

  /* The stage's size changes the zoom; the book's width can change the mode. */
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

  /* ---- open ----------------------------------------------------------- */

  const fail = (e: unknown) => {
    if (dead) return;
    state.error = e instanceof Error ? e.message : String(e);
    boot.hidden = false;
    boot.textContent = fill(L.failed, { error: state.error });
    options.onChange?.({ ...state });
  };

  (async () => {
    try {
      const [mod, src] = await Promise.all([
        import('page-flip/dist/js/page-flip.module.js'),
        source({
          signal: abort.signal,
          progress: (got, total) => {
            if (!dead && total > 0) boot.textContent = fill(L.downloading, { p: Math.floor((got / total) * 100) });
          },
        }),
      ]);
      if (dead) {
        src.dispose?.();
        return;
      }
      PageFlip = mod.PageFlip as unknown as typeof PageFlip;
      opened = src;
      leaf = src.leaf;
      state.total = src.count;

      /* A leaf that will not draw is tried once more and then left blank:
         one bad page must not cost the reader the rest of the book. */
      const draw = async (n: number, tries = 0): Promise<void> => {
        if (dead || !opened) return;
        let url: string;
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
      sync(bind()); // where bind opened it: the cover, or options.start

      /* The rest, in running order, while the reader is still on the cover. */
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
      keyTarget?.removeEventListener('keydown', onKey as EventListener);
      try {
        flip?.destroy();
      } catch {
        /* nothing to undo */
      }
      flip = null;
      opened?.dispose?.();
      host.replaceChildren();
    },
  };
}
