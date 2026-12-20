import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useFactory } from '../store/store';
import type { Route } from '../types';

interface Command {
  id: string;
  label: string;
  route: Route;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export default function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const projects = useFactory((s) => s.projects);
  const navigate = useFactory((s) => s.navigate);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands = useMemo<Command[]>(() => {
    const base: Command[] = [
      { id: 'home', label: 'Go home', route: { name: 'home' } },
      { id: 'new', label: 'New project', route: { name: 'new' } },
      { id: 'import', label: 'Import a folder', route: { name: 'import' } },
      { id: 'departments', label: 'Departments', route: { name: 'departments' } },
    ];
    const projectItems: Command[] = projects.map((p) => ({
      id: `project-${p.id}`,
      label: `Open ${p.name}`,
      route: { name: 'project', projectId: p.id },
    }));
    return [...base, ...projectItems];
  }, [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((cmd) => cmd.label.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const runCommand = (cmd: Command | undefined) => {
    if (!cmd) return;
    navigate(cmd.route);
    onClose();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelectedIndex((i) => (i + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelectedIndex((i) => (i - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runCommand(filtered[selectedIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.7)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '14vh',
        zIndex: 1000,
      }}
    >
      <div
        role="dialog"
        aria-label="Commands"
        aria-modal="true"
        style={{
          width: 'min(560px, calc(100vw - 32px))',
          background: 'var(--s1)',
          borderRadius: 20,
          border: '1px solid var(--s4)',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          boxSizing: 'border-box',
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a command..."
          aria-label="Search commands"
          style={{
            width: '100%',
            background: 'var(--s2)',
            border: 'none',
            borderLeft: '3px solid var(--red)',
            borderRadius: 8,
            padding: '14px 16px',
            fontFamily: 'var(--font-mono)',
            fontSize: 15,
            color: 'var(--fg)',
            outline: 'none',
            boxSizing: 'border-box',
          }}
        />

        <div
          role="listbox"
          aria-label="Command list"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            maxHeight: 320,
            overflowY: 'auto',
          }}
        >
          {filtered.length === 0 ? (
            <div
              style={{
                padding: '12px 14px',
                fontFamily: 'var(--font-mono)',
                fontSize: 13,
                color: 'var(--grey)',
              }}
            >
              No matching commands
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const selected = idx === selectedIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => runCommand(cmd)}
                  style={{
                    width: '100%',
                    minHeight: 40,
                    textAlign: 'left',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 14,
                    padding: '8px 14px',
                    borderRadius: 10,
                    border: 'none',
                    background: selected ? 'var(--s3)' : 'transparent',
                    color: selected ? 'var(--fg)' : 'var(--fg2)',
                  }}
                >
                  {cmd.label}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
