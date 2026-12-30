import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme/tokens.css';
import App from './App';
import { keepContextFiles } from './engine/context';
import { startEngine } from './engine/engine';
import { isLive } from './native/live';
import { loadSeed } from './seed';
import { flush } from './store/storage';
import { useFactory } from './store/store';

async function start() {
  // Nothing may touch the store before the saved data is in it.
  if (!useFactory.persist.hasHydrated()) await new Promise<void>((done) => { useFactory.persist.onFinishHydration(() => done()); });
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  if (!isLive()) { void loadSeed(); return; }
  startEngine();
  keepContextFiles();
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  // Save what is still waiting before the window goes away, but never keep the user from closing it.
  await getCurrentWindow().onCloseRequested(async () => { await Promise.race([flush(), new Promise((r) => setTimeout(r, 2000))]); });
}

void start();
