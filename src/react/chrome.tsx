import type { ReactNode } from 'react';

/**
 * Graph paper lit from the sides: the ground a booklet sits on. Fixed, behind
 * everything, pure CSS gradients (brand.css .na-bg). Motion stops for anyone
 * who asked for reduced motion.
 */
export function Background() {
  return (
    <div className="na-bg" aria-hidden="true">
      <div className="na-bg__grid" />
      <div className="na-bg__washes">
        <div className="na-bg__wash na-bg__wash--blue-soft" />
        <div className="na-bg__wash na-bg__wash--gold" />
        <div className="na-bg__wash na-bg__wash--blue" />
        <div className="na-bg__wash na-bg__wash--blue-soft" />
        <div className="na-bg__wash na-bg__wash--blue" />
        <div className="na-bg__wash na-bg__wash--blue" />
        <div className="na-bg__wash na-bg__wash--gold" />
      </div>
      <div className="na-bg__veil" />
    </div>
  );
}

export interface ChromeProps {
  /** What sits on the right of the bar. */
  right?: ReactNode;
  /** A product or report name after the wordmark. */
  title?: string;
  /** Where the wordmark links; null for no link. */
  home?: string | null;
  /** Where the one-line wordmark is served. Copy it with `brand-kit copy-assets`. */
  logoSrc?: string;
}

/** The fixed top bar: wordmark, optional title, a slot on the right. */
export function Chrome({ right, title, home = '/', logoSrc = '/brand/one-line-logo.png' }: ChromeProps) {
  const mark = <img src={logoSrc} alt="Nerd Apply" width={174} height={20} />;
  return (
    <header className="na-chrome">
      {home ? (
        <a className="na-chrome__logo" href={home} aria-label="Nerd Apply home">
          {mark}
        </a>
      ) : (
        <span className="na-chrome__logo">{mark}</span>
      )}
      {title ? <span className="na-chrome__title">{title}</span> : null}
      <div className="na-chrome__right">{right}</div>
    </header>
  );
}
