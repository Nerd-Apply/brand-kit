/**
 * sources.ts: where a book's leaves come from.
 *
 * The viewer does not care whether a leaf began as a PDF page, a PNG or a
 * screenshot of an HTML spread. It asks a BookSource how many leaves there are,
 * how big a leaf is, and for each leaf a picture URL. Three are provided:
 *
 *   pdfSource(url)       a PDF, drawn in the browser by PDFium (WASM).
 *   imageSource(urls)    pictures that already exist (one per leaf).
 *   a function you write anything else: return { count, leaf, draw }.
 */

/** One leaf's layout size in CSS pixels. US Letter at 96dpi is 816 x 1056. */
export interface LeafSize {
  width: number;
  height: number;
}

export interface OpenedSource {
  /** How many leaves. Leaf 0 is the front cover. */
  count: number;
  /** The size every leaf is laid out at. The book zooms this to fit. */
  leaf: LeafSize;
  /**
   * A picture URL for leaf n (0-based). Called once per leaf, in running order,
   * one at a time. Return a blob: URL or any URL an <img> can show.
   */
  draw(n: number): Promise<string>;
  /** Free what the source holds (documents, blob URLs). Called on destroy. */
  dispose?(): void;
}

/** Opening a source. Receives progress reports the viewer shows while it waits. */
export type BookSource = (ctx: SourceContext) => Promise<OpenedSource>;

export interface SourceContext {
  /** Report download progress. total 0 means unknown. */
  progress(got: number, total: number): void;
  /** Aborted when the viewer is destroyed before the source opens. */
  signal: AbortSignal;
}

export const LETTER: LeafSize = { width: 816, height: 1056 };

/* ---- PDF ----------------------------------------------------------------- */

interface PdfiumPage {
  getOriginalSize(): { originalWidth: number; originalHeight: number };
  render(o: { scale: number; render: 'bitmap' }): Promise<{ width: number; height: number; data: Uint8Array }>;
}
interface PdfiumDocument {
  getPageCount(): number;
  getPage(n: number): PdfiumPage;
  destroy(): void;
}
export interface PdfiumLibrary {
  loadDocument(buff: Uint8Array): Promise<PdfiumDocument>;
}

export interface PdfiumLocation {
  /** Where the browser build of @hyzyla/pdfium is served. Default /vendor/pdfium.mjs. */
  moduleUrl?: string;
  /** Where its WASM is served. Default /vendor/pdfium.wasm. */
  wasmUrl?: string;
}

/*
 * PDFium is served, not bundled: the WASM is ~4 MB and its Emscripten glue has
 * `new URL("pdfium.wasm", import.meta.url)`, which bundlers rewrite. Copy both
 * files into your public folder with `brand-kit copy-assets <public>`.
 *
 * One library lives for the tab: recompiling the WASM per book is slow. A
 * failed load is tried again at once under a fresh address (a browser may
 * remember a failed import) and is never remembered, so a later open starts
 * clean. Both real failures of November 2026 were here, on weak connections.
 */
const libraries = new Map<string, Promise<PdfiumLibrary>>();

/* Kept in a variable so no bundler tries to resolve the URL at build time. */
const importUrl = (url: string): Promise<unknown> => import(/* webpackIgnore: true */ /* @vite-ignore */ url);

async function loadLibrary(moduleUrl: string, wasmUrl: string, again: boolean): Promise<PdfiumLibrary> {
  const src = new URL(moduleUrl, window.location.href);
  if (again) src.searchParams.set('r', String(Date.now()));
  const { PDFiumLibrary } = (await importUrl(src.href)) as {
    PDFiumLibrary: { init(o: { wasmUrl: string }): Promise<PdfiumLibrary> };
  };
  return PDFiumLibrary.init({ wasmUrl: new URL(wasmUrl, window.location.href).href });
}

export function getPdfium(where: PdfiumLocation = {}): Promise<PdfiumLibrary> {
  const moduleUrl = where.moduleUrl ?? '/vendor/pdfium.mjs';
  const wasmUrl = where.wasmUrl ?? '/vendor/pdfium.wasm';
  const key = `${moduleUrl} ${wasmUrl}`;
  let made = libraries.get(key);
  if (!made) {
    const p: Promise<PdfiumLibrary> = loadLibrary(moduleUrl, wasmUrl, false)
      .catch(() => loadLibrary(moduleUrl, wasmUrl, true))
      .catch((err: unknown) => {
        if (libraries.get(key) === p) libraries.delete(key);
        throw new Error(`The PDF engine did not load: ${(err as Error)?.message ?? err}`);
      });
    p.catch(() => {});
    libraries.set(key, p);
    made = p;
  }
  return made;
}

/** The body a chunk at a time, so a long download can show how far it has got. */
async function readBody(res: Response, onProgress: (got: number, total: number) => void): Promise<Uint8Array> {
  const total = Number(res.headers.get('content-length') ?? 0) || 0;
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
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

export interface PdfSourceOptions {
  pdfium?: PdfiumLocation;
  /** Or hand over a library you already loaded (the reader app does). */
  library?: () => Promise<PdfiumLibrary>;
  /** Layout width of a leaf in CSS px; the height follows the PDF's own page. Default 816 (Letter at 96dpi). */
  leafWidth?: number;
  /**
   * How much sharper than the layout to draw. The book is zoomed to fit, so a
   * leaf usually shows smaller than its layout width; 2 covers that plus a
   * retina panel. Above 2 the encode time climbs and nothing visible improves.
   */
  oversample?: number;
  /** JPEG quality of each drawn leaf. */
  quality?: number;
  /** Passed to fetch (credentials, headers). */
  init?: RequestInit;
}

/**
 * A PDF drawn in the browser. Each page is drawn at the size it will be shown,
 * from its own vectors, onto ONE scratch canvas, encoded to a JPEG blob and
 * handed on: twenty live canvases at leaf resolution is a quarter of a gigabyte
 * of pixels; the same twenty as blobs is about ten megabytes.
 */
export function pdfSource(url: string, opts: PdfSourceOptions = {}): BookSource {
  return async ({ progress, signal }) => {
    const [library, bytes] = await Promise.all([
      (opts.library ?? (() => getPdfium(opts.pdfium)))(),
      fetch(url, { ...opts.init, signal }).then((res) => {
        if (!res.ok) throw new Error(`Could not fetch the booklet (${res.status})`);
        return readBody(res, progress);
      }),
    ]);
    const doc = await library.loadDocument(bytes);
    const count = doc.getPageCount();
    const first = doc.getPage(0).getOriginalSize();
    const width = opts.leafWidth ?? LETTER.width;
    const leaf = { width, height: Math.round((width * first.originalHeight) / first.originalWidth) };
    const oversample = opts.oversample ?? 2;

    const scratch = document.createElement('canvas');
    const ctx = scratch.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('This browser gave no 2D canvas');
    const urls: string[] = [];

    return {
      count,
      leaf,
      async draw(n) {
        /* One render at a time: the WASM heap is not safe for concurrent renders.
           The viewer already calls draw in sequence. */
        const page = doc.getPage(n);
        const { originalWidth } = page.getOriginalSize();
        const image = await page.render({ scale: (leaf.width / originalWidth) * oversample, render: 'bitmap' });
        scratch.width = image.width;
        scratch.height = image.height;
        ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
        const blob = await new Promise<Blob | null>((res) => scratch.toBlob(res, 'image/jpeg', opts.quality ?? 0.92));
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
          /* closing a document that never finished loading is a no-op */
        }
      },
    };
  };
}

/* ---- pictures ------------------------------------------------------------ */

/**
 * Leaves that are already pictures, one URL per leaf, cover first. Without a
 * leaf size the first picture's own proportions are used at 816px wide.
 */
export function imageSource(urls: string[], leaf?: LeafSize): BookSource {
  return async () => {
    if (urls.length === 0) throw new Error('The book has no leaves');
    let size = leaf;
    if (!size) {
      const img = new Image();
      img.src = urls[0];
      await img.decode();
      size = { width: LETTER.width, height: Math.round((LETTER.width * img.naturalHeight) / img.naturalWidth) };
    }
    return { count: urls.length, leaf: size, draw: async (n) => urls[n] };
  };
}
