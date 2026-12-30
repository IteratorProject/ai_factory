import { useEffect, useState } from 'react';
import { Card } from '../components';
import { isLive } from '../native/live';
import { doctor } from '../native/work';
import { health, watchHealth } from '../store/storage';

const HELP: Record<string, string> = {
  claude: 'Claude Code (claude) is not installed or not in your PATH. Agents cannot work without it.',
  'agent-run': 'agent-run is not in ~/.local/bin. Agents cannot read project folders without it.',
  git: 'git is not installed. Articles cannot be committed to your site.',
};

/** Shown only when something stops the factory from working or saving. */
export default function HealthBanner() {
  const [, draw] = useState(0);
  const [missing, setMissing] = useState<string[]>([]);
  useEffect(() => {
    watchHealth(() => draw((n) => n + 1));
    if (isLive()) doctor().then((d) => setMissing(d.missing)).catch(() => {});
    return () => watchHealth(() => {});
  }, []);
  const lines = [health.error, health.warning, ...missing.map((m) => HELP[m])].filter(Boolean);
  if (!lines.length) return null;
  return (
    <div role="alert" style={{ maxWidth: 1120, margin: '0 auto 12px' }}>
      <Card tone="alert" padding="14px 20px">{lines.map((l) => <p key={l} style={{ margin: '4px 0', fontSize: 15 }}>{l}</p>)}</Card>
    </div>
  );
}
