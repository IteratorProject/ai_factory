import type { CSSProperties, ReactNode } from 'react';

export interface LabelProps {
  children: ReactNode;
  as?: 'span' | 'h2' | 'h3';
  style?: CSSProperties;
}

export function Label({ children, as = 'span', style }: LabelProps) {
  const Tag = as;
  return (
    <Tag
      style={{
        margin: 0,
        fontFamily: 'var(--font-mono)',
        fontSize: 12,
        fontWeight: 400,
        letterSpacing: '0.16em',
        textTransform: 'uppercase',
        color: 'var(--grey)',
        ...style,
      }}
    >
      {children}
    </Tag>
  );
}
