import * as react from 'react';
import { ButtonHTMLAttributes, AnchorHTMLAttributes, HTMLAttributes, ElementType, ReactNode, CSSProperties } from 'react';
import { BookViewerOptions, BookViewer as BookViewer$1 } from '../book-viewer/index.js';
export { BookSource, BookViewerState, imageSource, pdfSource } from '../book-viewer/index.js';

/**
 * The one button set. Every button is a pill.
 *
 *   brand      blue. The ONE call to action on a screen (save, the next page).
 *   primary    ink. A decisive action inside a section (fetch, confirm). The website kit's "primary".
 *   secondary  white with a hairline. Navigation and utility: back, cover, full screen, download.
 *   ghost      no fill. Quiet header links, cancel.
 *
 * Never put navigation (back, close, previous) on blue: keeping blue for the one
 * real call to action is what keeps the eye on it.
 */
type ButtonVariant = 'brand' | 'primary' | 'secondary' | 'ghost';
type ButtonSize = 'md' | 'sm' | 'icon' | 'icon-sm';
/** The class string for a pill, for elements that are not <Button> (a Next <Link>, say). */
declare function pillClass(variant?: ButtonVariant, size?: ButtonSize, extra?: string): string;
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
}
declare const Button: react.ForwardRefExoticComponent<ButtonProps & react.RefAttributes<HTMLButtonElement>>;
interface ButtonLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
}
/** A link that looks like a button. */
declare const ButtonLink: react.ForwardRefExoticComponent<ButtonLinkProps & react.RefAttributes<HTMLAnchorElement>>;
/** The canonical back control: a round secondary icon button with a left arrow. */
declare function NavBackButton({ 'aria-label': label, size, ...rest }: Omit<ButtonProps, 'variant'>): react.JSX.Element;

interface CardProps extends HTMLAttributes<HTMLElement> {
    as?: ElementType;
    /**
     * marketing (default): floats on a soft shadow, 16px radius.
     * flat: the app's data surface; shadows are for state, not decoration.
     * section: flat, 12px radius, the default section unit inside the app.
     */
    tone?: 'marketing' | 'flat' | 'section';
    href?: string;
}
declare function Card({ as, tone, className, ...rest }: CardProps): react.JSX.Element;
type BadgeVariant = 'neutral' | 'success' | 'warning' | 'error' | 'brand';
/** Status pill. Status colours are for outcomes only: accepted, pending, denied. */
declare function Badge({ variant, className, ...rest }: HTMLAttributes<HTMLSpanElement> & {
    variant?: BadgeVariant;
}): react.JSX.Element;
/** The grey tag above a card title. */
declare function Tag({ className, ...rest }: HTMLAttributes<HTMLSpanElement>): react.JSX.Element;
/** KPI tile: a muted label over a large figure in figure blue. Numbers are sans, never serif. */
declare function MetricCard({ label, value, icon, hint }: {
    label: ReactNode;
    value: ReactNode;
    icon?: ReactNode;
    hint?: ReactNode;
}): react.JSX.Element;
/** A titled container for a table or a list. */
declare function SectionCard({ title, action, className, bodyClassName, children, }: {
    title?: ReactNode;
    action?: ReactNode;
    className?: string;
    bodyClassName?: string;
    children?: ReactNode;
}): react.JSX.Element;
/** 11px uppercase eyebrow: the only capitals in the interface. */
declare function Eyebrow({ className, ...rest }: HTMLAttributes<HTMLSpanElement>): react.JSX.Element;
/** Libre Baskerville display heading. Wrap ONE word in <Accent>. */
declare function Display({ size, className, ...rest }: HTMLAttributes<HTMLHeadingElement> & {
    size?: 'lg' | 'sm';
}): react.JSX.Element;
declare function Accent({ className, ...rest }: HTMLAttributes<HTMLSpanElement>): react.JSX.Element;

/**
 * Graph paper lit from the sides: the ground a booklet sits on. Fixed, behind
 * everything, pure CSS gradients (brand.css .na-bg). Motion stops for anyone
 * who asked for reduced motion.
 */
declare function Background(): react.JSX.Element;
interface ChromeProps {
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
declare function Chrome({ right, title, home, logoSrc }: ChromeProps): react.JSX.Element;

interface BookViewerProps extends BookViewerOptions {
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
declare const BookViewer: react.ForwardRefExoticComponent<BookViewerProps & react.RefAttributes<BookViewer$1 | null>>;

export { Accent, Background, Badge, type BadgeVariant, BookViewer, BookViewer$1 as BookViewerHandle, type BookViewerProps, Button, ButtonLink, type ButtonProps, type ButtonSize, type ButtonVariant, Card, type CardProps, Chrome, type ChromeProps, Display, Eyebrow, MetricCard, NavBackButton, SectionCard, Tag, pillClass };
