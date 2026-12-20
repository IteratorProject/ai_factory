import { useEffect, useState, type ReactNode } from 'react';
import { useFactory } from '../store/store';
import type { Route } from '../types';

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function formatClock(now: Date): { hh: string; mm: string; day: string } {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const day = `${DAYS[now.getDay()]} ${now.getDate()}`;
  return { hh, mm, day };
}

interface NavItemProps {
  label: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}

function NavItem({ label, active, onClick, children }: NavItemProps) {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: 44,
        height: 44,
        minHeight: 44,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 22,
        border: 'none',
        padding: 0,
        background: active ? 'var(--fg)' : hovered ? 'var(--s3)' : 'transparent',
        color: active ? 'var(--bg)' : hovered ? 'var(--fg)' : 'var(--grey)',
      }}
    >
      {children}
    </button>
  );
}

export default function Rail() {
  const route = useFactory((s) => s.route);
  const navigate = useFactory((s) => s.navigate);
  const [clock, setClock] = useState(() => formatClock(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(formatClock(new Date()));
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const go = (next: Route) => () => navigate(next);

  return (
    <nav
      aria-label="Main"
      style={{
        flex: '0 0 var(--rail-w)',
        width: 'var(--rail-w)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        background: 'var(--s1)',
        borderRadius: 36,
        padding: '16px 0',
        gap: 10,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      <svg
        width="34"
        height="34"
        viewBox="0 0 34 34"
        aria-hidden="true"
        style={{ marginBottom: 14, flexShrink: 0 }}
      >
        <circle
          cx="17"
          cy="17"
          r="14"
          fill="none"
          stroke="var(--fg)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray="0 5.5"
        />
        <circle cx="17" cy="17" r="3.2" fill="var(--fg)" />
      </svg>

      <NavItem label="Home" active={route.name === 'home'} onClick={go({ name: 'home' })}>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      </NavItem>

      <NavItem label="New project" active={route.name === 'new'} onClick={go({ name: 'new' })}>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </NavItem>

      <NavItem
        label="Departments"
        active={route.name === 'departments'}
        onClick={go({ name: 'departments' })}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      </NavItem>

      <div style={{ flexGrow: 1 }} />

      <div
        aria-label={`${clock.hh}:${clock.mm}`}
        style={{
          fontFamily: 'var(--font-dot)',
          fontWeight: 900,
          fontSize: 22,
          lineHeight: 1,
          textAlign: 'center',
          color: 'var(--fg)',
        }}
      >
        {clock.hh}
        <br />
        {clock.mm}
      </div>
      <div
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 10,
          letterSpacing: '.12em',
          color: 'var(--grey)',
          marginBottom: 4,
        }}
      >
        {clock.day}
      </div>
    </nav>
  );
}
