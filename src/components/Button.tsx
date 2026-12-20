import type { ButtonHTMLAttributes, CSSProperties } from 'react';

export type ButtonVariant = 'primary' | 'outline' | 'dashed' | 'ghost';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_STYLES: Record<ButtonVariant, CSSProperties> = {
  primary: {
    background: 'var(--fg)',
    color: 'var(--bg)',
    border: 'none',
    fontWeight: 700,
  },
  outline: {
    background: 'transparent',
    color: 'var(--fg)',
    border: '1px solid var(--s4)',
    fontWeight: 400,
  },
  dashed: {
    background: 'transparent',
    color: 'var(--fg)',
    border: '1px dashed var(--mute)',
    fontWeight: 400,
  },
  ghost: {
    background: 'transparent',
    color: 'var(--fg2)',
    border: 'none',
    fontWeight: 400,
  },
};

const SIZE_STYLES: Record<ButtonSize, CSSProperties> = {
  md: {
    minHeight: 44,
    padding: '0 20px',
    fontSize: 13,
    letterSpacing: '0.04em',
  },
  sm: {
    minHeight: 36,
    padding: '0 14px',
    fontSize: 12,
    letterSpacing: '0.02em',
  },
};

export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled,
  style,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 'var(--r-pill)',
        fontFamily: 'var(--font-mono)',
        whiteSpace: 'nowrap',
        opacity: disabled ? 0.5 : 1,
        ...SIZE_STYLES[size],
        ...VARIANT_STYLES[variant],
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
