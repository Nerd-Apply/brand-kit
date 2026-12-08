import { forwardRef, useEffect, useImperativeHandle, useRef, type CSSProperties } from 'react';
import { createBookViewer, type BookViewer as Handle, type BookViewerOptions } from '../book-viewer';

export interface BookViewerProps extends BookViewerOptions {
  className?: string;
  style?: CSSProperties;
}

/**
 * The one book viewer, for React. It fills the box you give it: give the
 * wrapper a height (or put it in a flex column) and the book fits itself.
 *
 * The book is rebuilt when the source, mode, folio, download or labels change.
 * Other props (title, controls) are read when the book is built; onChange and
 * decorate always call the latest function passed. A source that
 * is a function must be stable (useMemo), or the book rebuilds every render.
 */
export const BookViewer = forwardRef<Handle | null, BookViewerProps>(function BookViewer(
  { className, style, ...options },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<Handle | null>(null);
  const latest = useRef(options);
  latest.current = options;

  /* The handle is made before the effect below builds the book, so it asks for the book at the moment of the call
     (and does nothing while there is none) rather than holding the book it saw first, which was none. */
  useImperativeHandle(
    ref,
    (): Handle => ({
      next: () => viewer.current?.next(),
      prev: () => viewer.current?.prev(),
      turnTo: (i) => viewer.current?.turnTo(i),
      getState: () =>
        viewer.current?.getState() ?? {
          index: 0,
          total: 0,
          ready: false,
          atStart: true,
          atEnd: false,
          mode: 'spread',
          label: '',
          error: null,
        },
      destroy: () => viewer.current?.destroy(),
    }),
    [],
  );

  useEffect(() => {
    if (!host.current) return;
    const v = createBookViewer(host.current, {
      ...latest.current,
      onChange: (s) => latest.current.onChange?.(s),
      decorate: (page, i) => latest.current.decorate?.(page, i),
    });
    viewer.current = v;
    return () => {
      v.destroy();
      viewer.current = null;
    };
  }, [options.source, options.mode, options.firstFolio, options.backCover, options.downloadUrl, JSON.stringify(options.labels ?? null)]);

  return <div ref={host} className={className} style={{ height: '100%', ...style }} />;
});
