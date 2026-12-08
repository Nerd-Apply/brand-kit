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
interface LeafSize {
    width: number;
    height: number;
}
interface OpenedSource {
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
type BookSource = (ctx: SourceContext) => Promise<OpenedSource>;
interface SourceContext {
    /** Report download progress. total 0 means unknown. */
    progress(got: number, total: number): void;
    /** Aborted when the viewer is destroyed before the source opens. */
    signal: AbortSignal;
}
declare const LETTER: LeafSize;
interface PdfiumPage {
    getOriginalSize(): {
        originalWidth: number;
        originalHeight: number;
    };
    render(o: {
        scale: number;
        render: 'bitmap';
    }): Promise<{
        width: number;
        height: number;
        data: Uint8Array;
    }>;
}
interface PdfiumDocument {
    getPageCount(): number;
    getPage(n: number): PdfiumPage;
    destroy(): void;
}
interface PdfiumLibrary {
    loadDocument(buff: Uint8Array): Promise<PdfiumDocument>;
}
interface PdfiumLocation {
    /** Where the browser build of @hyzyla/pdfium is served. Default /vendor/pdfium.mjs. */
    moduleUrl?: string;
    /** Where its WASM is served. Default /vendor/pdfium.wasm. */
    wasmUrl?: string;
}
declare function getPdfium(where?: PdfiumLocation): Promise<PdfiumLibrary>;
interface PdfSourceOptions {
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
declare function pdfSource(url: string, opts?: PdfSourceOptions): BookSource;
/**
 * Leaves that are already pictures, one URL per leaf, cover first. Without a
 * leaf size the first picture's own proportions are used at 816px wide.
 */
declare function imageSource(urls: string[], leaf?: LeafSize): BookSource;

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

type BookMode = 'spread' | 'single' | 'auto';
interface BookLabels {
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
declare const DEFAULT_LABELS: BookLabels;
interface BookViewerState {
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
interface BookViewerOptions {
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
    controls?: {
        bar?: boolean;
        cover?: boolean;
        fullscreen?: boolean;
        download?: boolean;
        hint?: boolean;
        arrows?: boolean;
    };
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
interface BookViewer {
    next(): void;
    prev(): void;
    /** Turn to a leaf by page-flip index (0 = front cover). */
    turnTo(index: number): void;
    getState(): BookViewerState;
    destroy(): void;
}
declare function createBookViewer(host: HTMLElement, options: BookViewerOptions): BookViewer;

export { type BookLabels, type BookMode, type BookSource, type BookViewer, type BookViewerOptions, type BookViewerState, DEFAULT_LABELS, LETTER, type LeafSize, type OpenedSource, type PdfSourceOptions, type PdfiumLibrary, type PdfiumLocation, type SourceContext, createBookViewer, getPdfium, imageSource, pdfSource };
