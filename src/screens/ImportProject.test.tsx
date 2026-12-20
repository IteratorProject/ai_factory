import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DispatchPlan, FolderScan } from '../native/import';
import { useFactory } from '../store/store';

const mockCanImport = vi.fn(() => true);
const mockPickFolder = vi.fn<() => Promise<string | null>>(async () => null);
const mockScanFolder = vi.fn<(path: string) => Promise<FolderScan>>();
const mockRunDispatcher = vi.fn<
  (
    scans: FolderScan[],
    departments: unknown[],
    agents: unknown[],
  ) => Promise<DispatchPlan>
>();

vi.mock('../native/import', async () => {
  const actual = await vi.importActual<typeof import('../native/import')>('../native/import');
  return {
    ...actual,
    canImport: () => mockCanImport(),
    pickFolder: () => mockPickFolder(),
    scanFolder: (path: string) => mockScanFolder(path),
    runDispatcher: (scans: FolderScan[], departments: unknown[], agents: unknown[]) =>
      mockRunDispatcher(scans, departments, agents),
  };
});

import ImportProject from './ImportProject';

const MAIN_SCAN: FolderScan = {
  path: '/projects/acme-web',
  name: 'acme-web',
  readme: '# Acme Web',
  agentNotes: null,
  package: { name: 'acme-web', scripts: ['build', 'test'], dependencies: ['react'] },
  git: { remote: 'git@github.com:acme/web.git', branch: 'main', commits: ['feat: init'] },
  topLevel: [{ name: 'src', isDir: true, files: 10 }],
  extCounts: [['.tsx', 10]],
  fileCount: 12,
  images: [],
  docs: ['README.md'],
  skippedSecrets: 2,
  truncated: false,
};

const ASSET_SCAN: FolderScan = {
  path: '/projects/acme-assets',
  name: 'acme-assets',
  readme: null,
  agentNotes: null,
  package: null,
  git: null,
  topLevel: [{ name: 'brand', isDir: true, files: 4 }],
  extCounts: [['.svg', 4]],
  fileCount: 4,
  images: ['brand/logo.svg'],
  docs: [],
  skippedSecrets: 0,
  truncated: false,
};

const PLAN: DispatchPlan = {
  name: 'Acme Web Relaunch',
  goal: 'Refresh the marketing site and ship v2.',
  doneWhen: ['Site builds cleanly', 'Brand assets are wired up'],
  steps: [
    {
      departmentId: 'dev',
      reason: 'Builds the new site.',
      summary: 'Update the React frontend and verify build.',
      tasks: [{ title: 'Upgrade landing page', assigneeId: 'frontend' }],
    },
    {
      departmentId: 'marketing',
      reason: 'Prepares launch assets.',
      summary: 'Organize the brand kit for launch.',
      tasks: [{ title: 'Review brand logo usage', assigneeId: 'copy' }],
    },
  ],
  files: [
    {
      departmentId: 'dev',
      path: 'acme-web/README.md',
      why: 'Explains how to run the repo',
    },
    {
      departmentId: 'marketing',
      path: 'acme-assets/made-up.png',
      why: 'Does not exist in scan',
    },
  ],
};

describe('ImportProject screen', () => {
  beforeEach(() => {
    useFactory.getState().resetMock();
    useFactory.getState().navigate({ name: 'import' });
    mockCanImport.mockReset().mockReturnValue(true);
    mockPickFolder.mockReset().mockResolvedValue(null);
    mockScanFolder.mockReset().mockImplementation(async (path: string) => {
      if (path === MAIN_SCAN.path) return MAIN_SCAN;
      return ASSET_SCAN;
    });
    mockRunDispatcher.mockReset().mockResolvedValue(PLAN);
  });

  it('reads main and asset folders, runs dispatcher, filters hallucinated files, and imports ticked steps', async () => {
    const user = userEvent.setup();
    const initialCount = useFactory.getState().projects.length;
    render(<ImportProject />);

    await user.type(screen.getByLabelText('Main folder'), MAIN_SCAN.path);
    await user.click(screen.getByRole('button', { name: '+ Add folder' }));
    await user.type(screen.getByLabelText('Asset folder 1'), ASSET_SCAN.path);

    await user.click(screen.getByRole('button', { name: /Read the folders/i }));

    expect(await screen.findByDisplayValue('Acme Web Relaunch')).toBeInTheDocument();
    expect(mockScanFolder).toHaveBeenCalledTimes(2);
    expect(mockScanFolder).toHaveBeenNthCalledWith(1, MAIN_SCAN.path);
    expect(mockScanFolder).toHaveBeenNthCalledWith(2, ASSET_SCAN.path);
    expect(mockRunDispatcher).toHaveBeenCalledTimes(1);

    // Valid scanned file is shown; hallucinated file is silently dropped
    expect(screen.getByRole('checkbox', { name: 'acme-web/README.md' })).toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: 'acme-assets/made-up.png' }),
    ).not.toBeInTheDocument();

    // Untick marketing step and start
    const marketingCheckbox = screen.getByRole('checkbox', { name: /Include MARKETING/i });
    expect(marketingCheckbox).toBeChecked();
    await user.click(marketingCheckbox);
    expect(marketingCheckbox).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: /Start project/i }));

    const state = useFactory.getState();
    expect(state.projects).toHaveLength(initialCount + 1);
    const created = state.projects[0];
    expect(created.name).toBe('Acme Web Relaunch');
    expect(created.steps.map((s) => s.departmentId)).toEqual(['dev']);
    expect(created.source?.readOnly).toBe(true);
    expect(created.source?.folders).toEqual([
      { path: MAIN_SCAN.path, role: 'main' },
      { path: ASSET_SCAN.path, role: 'assets' },
    ]);
    expect(created.source?.git).toEqual({
      remote: 'git@github.com:acme/web.git',
      branch: 'main',
    });
    expect(created.context.map((c) => c.title)).toEqual(['acme-web/README.md']);
    expect(state.route).toEqual({ name: 'project', projectId: created.id });
  });

  it('shows error and Try again when runDispatcher rejects', async () => {
    const user = userEvent.setup();
    mockRunDispatcher.mockRejectedValueOnce(new Error('Dispatcher timed out'));
    render(<ImportProject />);

    await user.type(screen.getByLabelText('Main folder'), MAIN_SCAN.path);
    await user.click(screen.getByRole('button', { name: /Read the folders/i }));

    expect(await screen.findByText('Dispatcher timed out')).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: 'Try again' });
    expect(retryBtn).toBeInTheDocument();

    // Retry succeeds
    mockRunDispatcher.mockResolvedValueOnce(PLAN);
    await user.click(retryBtn);
    expect(await screen.findByDisplayValue('Acme Web Relaunch')).toBeInTheDocument();
  });

  it('disables Read the folders and shows alert when canImport is false', async () => {
    const user = userEvent.setup();
    mockCanImport.mockReturnValue(false);
    render(<ImportProject />);

    expect(
      screen.getByText(/Import works in the desktop app\. Start it with pnpm tauri dev\./i),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Main folder'), MAIN_SCAN.path);
    expect(screen.getByRole('button', { name: /Read the folders/i })).toBeDisabled();
  });
});
