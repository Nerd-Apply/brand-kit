import type { ElementType, HTMLAttributes, ReactNode } from 'react';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  /**
   * marketing (default): floats on a soft shadow, 16px radius.
   * flat: the app's data surface; shadows are for state, not decoration.
   * section: flat, 12px radius, the default section unit inside the app.
   */
  tone?: 'marketing' | 'flat' | 'section';
  href?: string;
}

export function Card({ as, tone = 'marketing', className, ...rest }: CardProps) {
  const Tag = as ?? (rest.href ? 'a' : 'div');
  return (
    <Tag
      className={cx('na-card', tone === 'flat' && 'na-card--flat', tone === 'section' && 'na-card--flat na-card--section', className)}
      {...rest}
    />
  );
}

export type BadgeVariant = 'neutral' | 'success' | 'warning' | 'error' | 'brand';

/** Status pill. Status colours are for outcomes only: accepted, pending, denied. */
export function Badge({ variant = 'neutral', className, ...rest }: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return <span className={cx('na-badge', variant !== 'neutral' && `na-badge--${variant}`, className)} {...rest} />;
}

/** The grey tag above a card title. */
export function Tag({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cx('na-tag', className)} {...rest} />;
}

/** KPI tile: a muted label over a large figure in figure blue. Numbers are sans, never serif. */
export function MetricCard({ label, value, icon, hint }: { label: ReactNode; value: ReactNode; icon?: ReactNode; hint?: ReactNode }) {
  return (
    <Card tone="flat" className="na-metric">
      <span className="na-metric__label">
        {icon}
        {label}
      </span>
      <p className="na-metric__value">{value}</p>
      {hint ? <span className="na-metric__hint">{hint}</span> : null}
    </Card>
  );
}

/** A titled container for a table or a list. */
export function SectionCard({
  title,
  action,
  className,
  bodyClassName,
  children,
}: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children?: ReactNode;
}) {
  return (
    <Card tone="section" className={cx('na-section-card', className)}>
      {title || action ? (
        <div className="na-section-card__head">
          {title ? <h3 className="na-section-card__title">{title}</h3> : <span />}
          {action}
        </div>
      ) : null}
      <div className={cx('na-section-card__body', bodyClassName)}>{children}</div>
    </Card>
  );
}

/** 11px uppercase eyebrow: the only capitals in the interface. */
export function Eyebrow({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <span className={cx('na-eyebrow', className)} {...rest} />;
}

/** Libre Baskerville display heading. Wrap ONE word in <Accent>. */
export function Display({ size = 'lg', className, ...rest }: HTMLAttributes<HTMLHeadingElement> & { size?: 'lg' | 'sm' }) {
  return <h1 className={cx('na-display', size === 'sm' && 'na-display--sm', className)} {...rest} />;
}

export function Accent({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) {
  return <em className={cx('na-accent', className)} {...rest} />;
}
