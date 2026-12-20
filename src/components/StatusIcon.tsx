import type { TaskStatus } from '../types';

export interface StatusIconProps {
  status: TaskStatus;
}

const ICON_MAP: Record<TaskStatus, { glyph: string; color: string }> = {
  done: { glyph: '✓', color: 'var(--green)' },
  working: { glyph: '●', color: 'var(--fg)' },
  needs_you: { glyph: '!', color: 'var(--red-text)' },
  waiting: { glyph: '○', color: 'var(--grey)' },
};

export function StatusIcon({ status }: StatusIconProps) {
  const { glyph, color } = ICON_MAP[status];
  return (
    <span
      aria-hidden="true"
      style={{
        fontFamily: 'var(--font-mono)',
        color,
        display: 'inline-block',
        textAlign: 'center',
      }}
    >
      {glyph}
    </span>
  );
}
