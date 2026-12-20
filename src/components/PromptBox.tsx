import type { ReactNode } from 'react';

export interface PromptBoxProps {
  children: ReactNode;
  footer?: ReactNode;
}

export function PromptBox({ children, footer }: PromptBoxProps) {
  return (
    <div
      style={{
        background: 'var(--s2)',
        borderLeft: '3px solid var(--red)',
        padding: '12px 14px 12px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      {children}
      {footer != null && (
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            color: 'var(--grey)',
          }}
        >
          {footer}
        </div>
      )}
    </div>
  );
}
