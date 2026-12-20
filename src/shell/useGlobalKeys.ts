import { useEffect } from 'react';

export interface GlobalKeyOptions {
  paletteOpen: boolean;
  onOpenPalette: () => void;
  onClosePalette: () => void;
  onNewProject: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function useGlobalKeys({
  paletteOpen,
  onOpenPalette,
  onClosePalette,
  onNewProject,
}: GlobalKeyOptions): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        onOpenPalette();
        return;
      }

      if (e.key === 'Escape' && paletteOpen) {
        e.preventDefault();
        onClosePalette();
        return;
      }

      if (
        e.key.toLowerCase() === 'n' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !paletteOpen &&
        !isEditableTarget(e.target)
      ) {
        e.preventDefault();
        onNewProject();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, onOpenPalette, onClosePalette, onNewProject]);
}
