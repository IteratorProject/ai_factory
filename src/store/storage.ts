// Where the store is saved. Desktop app: state.json through Rust. Browser and tests: localStorage.
import type { StateStorage } from 'zustand/middleware';
import { isLive } from '../native/live';
import { loadState, saveState } from '../native/work';

export interface StorageHealth { error: string | null; warning: string | null }
export const health: StorageHealth = { error: null, warning: null };
let onHealth: () => void = () => {};
export const watchHealth = (fn: () => void) => { onHealth = fn; };

let loaded = false;           // never save before a successful load: it would replace the user's data with an empty factory
let next: string | null = null;
let saving: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

async function drain(): Promise<void> {
  while (next !== null) {
    const json = next;
    next = null;
    try {
      await saveState(json);
      if (health.error) { health.error = null; onHealth(); }
    } catch (e) {
      health.error = `Your changes are not being saved: ${String(e)}`;
      onHealth();
      if (next === null) next = json; // keep it for the next try
      return;
    }
  }
}

/** Writes what is waiting now. Call before the window closes. */
export async function flush(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (saving) await saving;
  saving = drain().finally(() => { saving = null; });
  await saving;
}

async function loadFromDisk(): Promise<string | null> {
  try {
    const r = await loadState();
    loaded = true;
    if (r.warning) { health.warning = r.warning; onHealth(); }
    return r.json;
  } catch (e) {
    health.error = `The saved data could not be read, so nothing will be saved: ${String(e)}`;
    onHealth();
    return null;
  }
}

export const storage: StateStorage = {
  getItem: (name) => (isLive() ? loadFromDisk() : localStorage.getItem(name)),
  setItem: (name, value) => {
    if (!isLive()) { localStorage.setItem(name, value); return; }
    if (!loaded) return;
    next = value;
    if (!timer) timer = setTimeout(() => { timer = null; void flush(); }, 300);
  },
  removeItem: (name) => { if (!isLive()) localStorage.removeItem(name); },
};
