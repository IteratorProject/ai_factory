import type { CSSProperties, ReactNode } from 'react';

export interface CardProps {
  tone?: 'default' | 'alert';
  padding?: number | string;
  style?: CSSProperties;
  children: ReactNode;
}

export function Card({ tone = 'default', padding = 24, style, children }: CardProps) {
  const isAlert = tone === 'alert';
  return (
    <div
      style={{
        background: isAlert ? 'var(--red-bg)' : 'var(--s1)',
        border: isAlert ? '1px solid var(--red)' : undefined,
        borderRadius: 'var(--r-card-lg)',
        padding,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
