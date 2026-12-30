import { useCallback, useLayoutEffect, useRef, useState } from 'react';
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
import Facts from './screens/Facts';
import Content from './screens/Content';
import Draft from './screens/Draft';
import TaskResult from './screens/TaskResult';
import HealthBanner from './shell/HealthBanner';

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
    case 'facts':
      return <Facts />;
    case 'content':
      return <Content />;
    case 'draft':
      return <Draft key={route.contentId} />;
    case 'task':
      return <TaskResult />;
    case 'departments':
      return <Departments />;
  }
}

export default function App() {
  const navigate = useFactory((s) => s.navigate);
  const route = useFactory((s) => s.route);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  // A new page starts at its top. Chats scroll to their end after this.
  const page = JSON.stringify(route);
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [page]);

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
        ref={mainRef}
        style={{
          flex: 1,
          minWidth: 0,
          height: '100%',
          overflowY: 'auto',
          boxSizing: 'border-box',
        }}
      >
        <HealthBanner />
        <ActiveScreen />
      </main>
      <CommandPalette open={paletteOpen} onClose={closePalette} />
    </div>
  );
}
