import { useCallback, useState } from 'react';
import { useFactory } from './store/store';
import Rail from './shell/Rail';
import CommandPalette from './shell/CommandPalette';
import { useGlobalKeys } from './shell/useGlobalKeys';
import Home from './screens/Home';
import NewProject from './screens/NewProject';
import Project from './screens/Project';
import LeadChat from './screens/LeadChat';
import Departments from './screens/Departments';
import ImportProject from './screens/ImportProject';
import ProjectRoom from './screens/ProjectRoom';

function ActiveScreen() {
  const route = useFactory((s) => s.route);
  switch (route.name) {
    case 'home':
      return <Home />;
    case 'new':
      return <NewProject />;
    case 'import':
      return <ImportProject />;
    case 'project':
      return <Project />;
    case 'chat':
      return <LeadChat />;
    case 'room':
      return <ProjectRoom />;
    case 'departments':
      return <Departments />;
  }
}

export default function App() {
  const navigate = useFactory((s) => s.navigate);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const goNew = useCallback(() => navigate({ name: 'new' }), [navigate]);

  useGlobalKeys({
    paletteOpen,
    onOpenPalette: openPalette,
    onClosePalette: closePalette,
    onNewProject: goNew,
  });

  return (
    <div
      className="dots"
      style={{
        height: '100%',
        display: 'flex',
        gap: 16,
        padding: 16,
        boxSizing: 'border-box',
        backgroundColor: 'var(--bg)',
        color: 'var(--fg)',
        overflow: 'hidden',
      }}
    >
      <Rail />
      <main
        style={{
          flex: 1,
          minWidth: 0,
          height: '100%',
          overflowY: 'auto',
          boxSizing: 'border-box',
        }}
      >
        <ActiveScreen />
      </main>
      <CommandPalette open={paletteOpen} onClose={closePalette} />
    </div>
  );
}
