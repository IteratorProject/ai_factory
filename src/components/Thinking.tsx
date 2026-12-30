/** One line that says who is thinking, with the pulsing red dot. */
export function Thinking({ children }: { children: string }) {
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--grey)' }}>
      <span className="live" aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--red)' }} />
      {children}
    </div>
  );
}
