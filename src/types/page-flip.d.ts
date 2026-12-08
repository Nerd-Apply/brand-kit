/* page-flip 2.0.7 ships no types for its ESM build. Only what the viewer uses. */
declare module 'page-flip/dist/js/page-flip.module.js' {
  export class PageFlip {
    constructor(el: HTMLElement, opts: Record<string, unknown>);
    loadFromHTML(items: NodeListOf<Element> | Element[]): void;
    getCurrentPageIndex(): number;
    flipNext(): void;
    flipPrev(): void;
    turnToPage(page: number): void;
    flip(page: number): void;
    on(event: string, handler: () => void): void;
    destroy(): void;
  }
}
