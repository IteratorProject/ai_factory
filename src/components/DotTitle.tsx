import type { ReactNode } from 'react';

export interface DotTitleProps {
  children: ReactNode;
  size?: number;
  as?: 'h1' | 'h2';
  muted?: boolean;
}

export function DotTitle({ children, size = 52, as = 'h1', muted = false }: DotTitleProps) {
  const Tag = as;
  return (
    <Tag
      style={{
        margin: 0,
        fontFamily: 'var(--font-dot)',
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.05,
        letterSpacing: '0.02em',
        textTransform: 'uppercase',
        color: muted ? 'var(--grey)' : 'var(--fg)',
      }}
    >
      {children}
    </Tag>
  );
}
