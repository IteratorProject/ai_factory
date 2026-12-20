export interface KeyHintProps {
  keys: string;
  label: string;
}

export function KeyHint({ keys, label }: KeyHintProps) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        fontFamily: 'var(--font-mono)',
        fontSize: 12,
        color: 'var(--grey)',
      }}
    >
      <span style={{ color: 'var(--fg)' }}>{keys}</span>
      <span>{label}</span>
    </span>
  );
}
