import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes } from 'react';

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
export type ButtonVariant = 'brand' | 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'md' | 'sm' | 'icon' | 'icon-sm';

const VARIANT: Record<ButtonVariant, string> = {
  brand: '',
  primary: 'na-pill--dark',
  secondary: 'na-pill--secondary',
  ghost: 'na-pill--ghost',
};
const SIZE: Record<ButtonSize, string> = {
  md: '',
  sm: 'na-pill--sm',
  icon: 'na-pill--icon',
  'icon-sm': 'na-pill--icon na-pill--sm',
};

/** The class string for a pill, for elements that are not <Button> (a Next <Link>, say). */
export function pillClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra = ''): string {
  return ['na-pill', VARIANT[variant], SIZE[size], extra].filter(Boolean).join(' ');
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', className = '', type = 'button', ...rest },
  ref,
) {
  return <button ref={ref} type={type} className={pillClass(variant, size, className)} {...rest} />;
});

export interface ButtonLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** A link that looks like a button. */
export const ButtonLink = forwardRef<HTMLAnchorElement, ButtonLinkProps>(function ButtonLink(
  { variant = 'primary', size = 'md', className = '', ...rest },
  ref,
) {
  return <a ref={ref} className={pillClass(variant, size, className)} {...rest} />;
});

/** The canonical back control: a round secondary icon button with a left arrow. */
export function NavBackButton({ 'aria-label': label = 'Back', size = 'icon', ...rest }: Omit<ButtonProps, 'variant'>) {
  return (
    <Button variant="secondary" size={size} aria-label={label} {...rest}>
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15.833 10H4.167M10 15.833 4.167 10 10 4.167" />
      </svg>
    </Button>
  );
}
