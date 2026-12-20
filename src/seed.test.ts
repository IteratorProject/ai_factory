import { seedToInput, type Seed } from './seed';

test('seedToInput keeps scanned files only and sets the folders', () => {
  const scan = {
    path: '/p/site', name: 'site', readme: null, agentNotes: null, package: null,
    git: { remote: 'r', branch: 'main', commits: [] }, topLevel: [], extCounts: [], fileCount: 1,
    images: ['a.png'], docs: [], skippedSecrets: 0, truncated: false,
  };
  const seed: Seed = {
    scans: [scan], roles: ['main'],
    plan: {
      name: 'Site', goal: 'g', doneWhen: ['x'],
      steps: [{ departmentId: 'dev', reason: 'r', summary: 's', tasks: [{ title: 't', assigneeId: 'frontend' }] }],
      files: [{ departmentId: 'dev', path: 'site/a.png', why: 'w' }, { departmentId: 'dev', path: 'site/b.png', why: 'w' }],
    },
  };
  const input = seedToInput(seed);
  expect(input.files).toEqual([{ departmentId: 'dev', title: 'site/a.png', path: '/p/site/a.png' }]);
  expect(input.source.folders).toEqual([{ path: '/p/site', role: 'main' }]);
  expect(input.source.git).toEqual({ remote: 'r', branch: 'main' });
});
