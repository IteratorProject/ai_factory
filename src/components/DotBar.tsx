import type { Progress } from '../types';

export interface DotBarProps {
  progress: Progress;
  dots?: number;
  size?: number;
}

export function DotBar({ progress, dots = 30, size = 6 }: DotBarProps) {
  const colors: string[] = [];
  const total = progress.total;

  if (total > 0) {
    const segments: [number, string][] = [
      [progress.done, 'var(--green)'],
      [progress.working, 'var(--fg)'],
      [progress.needsYou, 'var(--red-text)'],
    ];
    for (const [count, color] of segments) {
      const n = Math.round((count / total) * dots);
      for (let i = 0; i < n && colors.length < dots; i++) {
        colors.push(color);
      }
    }
  }

  while (colors.length < dots) {
    colors.push('var(--s4)');
  }

  return (
    <span
      role="img"
      aria-label={`${progress.done} of ${progress.total} tasks done`}
      style={{ display: 'flex', alignItems: 'center', gap: 3, width: '100%' }}
    >
      {colors.map((color, i) => (
        <span
          key={i}
          style={{
            flex: '1 1 0',
            maxWidth: size,
            height: size,
            borderRadius: '50%',
            background: color,
          }}
        />
      ))}
    </span>
  );
}
