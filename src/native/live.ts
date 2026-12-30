// Live = the desktop app, where agents really work and data is saved on disk.
// Not live = a plain browser (pnpm dev, the web preview) and the UI tests: mock data in localStorage.
import { isTauri } from '@tauri-apps/api/core';

let forced: boolean | null = null;
export const isLive = (): boolean => forced ?? isTauri();
/** Tests only. */
export const forceLive = (on: boolean | null) => { forced = on; };
