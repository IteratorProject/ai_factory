import { writeFileSync, readFileSync } from 'node:fs';
import { buildPrompt, planSchema, resolvePlanFile, type FolderScan } from './import';
import { MOCK_DATA } from '../store/store';

const scan: FolderScan = {
  path: '/p/site', name: 'site', readme: '# Site', agentNotes: null,
  package: { name: 'site', scripts: ['dev'], dependencies: ['next'] },
  git: { remote: 'git@x:y/z.git', branch: 'main', commits: ['abc first'] },
  topLevel: [{ name: 'app', isDir: true, files: 3 }], extCounts: [['tsx', 3]], fileCount: 4,
  images: ['assets/logo.png'], docs: ['README.md'], skippedSecrets: 1, truncated: false,
};

test('prompt has the agent roster and scan paths', () => {
  const p = buildPrompt([scan], MOCK_DATA.departments, MOCK_DATA.agents);
  expect(p).toContain('- dev: dev-lead (leader');
  expect(p).toContain('site/assets/logo.png');
  expect(p).toContain('git: remote git@x:y/z.git, branch main');
});

test('schema limits departments to the real ones', () => {
  const s = planSchema(MOCK_DATA.departments) as { properties: { steps: { items: { properties: { departmentId: { enum: string[] } } } } } };
  expect(s.properties.steps.items.properties.departmentId.enum).toEqual(['business', 'marketing', 'dev']);
});

// Manual: AIF_DUMP=dir pnpm vitest run src/native  (reads dir/scan-*.json, writes dir/prompt.txt and dir/schema.json)
test.runIf(!!process.env.AIF_DUMP)('dump prompt', () => {
  const dir = process.env.AIF_DUMP!;
  const scans = ['scan-iterator-project.json', 'scan-IteratorProject.json'].map((f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
  writeFileSync(`${dir}/prompt.txt`, buildPrompt(scans, MOCK_DATA.departments, MOCK_DATA.agents));
  writeFileSync(`${dir}/schema.json`, JSON.stringify(planSchema(MOCK_DATA.departments)));
});

test('resolvePlanFile keeps only scanned files', () => {
  expect(resolvePlanFile([scan], 'site/assets/logo.png')).toBe('/p/site/assets/logo.png');
  expect(resolvePlanFile([scan], 'site/assets/made-up.png')).toBeNull();
  expect(resolvePlanFile([scan], 'other/README.md')).toBeNull();
});
