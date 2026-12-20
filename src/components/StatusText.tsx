import type { TaskStatus } from '../types';

export interface StatusTextProps {
  status: TaskStatus | 'done';
}

const TEXT_MAP: Record<TaskStatus, { label: string; color: string }> = {
  done: { label: 'DONE', color: 'var(--green)' },
  working: { label: 'WORKING', color: 'var(--fg)' },
  needs_you: { label: 'NEEDS YOU', color: 'var(--red-text)' },
  waiting: { label: 'WAITING', color: 'var(--grey)' },
};

export function StatusText({ status }: StatusTextProps) {
  const { label, color } = TEXT_MAP[status];
  return (
    <span
      style={{
        fontFamily: 'var(--font-mono)',
        fontSize: 12,
        letterSpacing: '0.12em',
        textTransform: 'uppercase',
        color,
      }}
    >
      {label}
    </span>
  );
}
