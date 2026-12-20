// Web preview only: if the build ships a seed.json (a saved scan + dispatcher plan from the desktop app), import it once,
// through the same importProject as the Import screen. The desktop app has no seed.json, so this does nothing there.
import { resolvePlanFile, DISPATCHER, type DispatchPlan, type FolderScan } from './native/import';
import type { ImportProjectInput } from './store/api';
import { useFactory } from './store/store';

export interface Seed { scans: FolderScan[]; roles: ('main' | 'assets')[]; plan: DispatchPlan }

export function seedToInput(seed: Seed): ImportProjectInput {
  const { scans, plan } = seed;
  const main = scans[0];
  return {
    name: plan.name,
    goal: plan.goal,
    doneWhen: plan.doneWhen,
    steps: plan.steps.map((s) => ({ departmentId: s.departmentId, summary: s.summary, tasks: s.tasks })),
    files: plan.files.flatMap((f) => {
      const path = resolvePlanFile(scans, f.path);
      return path ? [{ departmentId: f.departmentId, title: f.path, path }] : [];
    }),
    source: {
      folders: scans.map((s, i) => ({ path: s.path, role: seed.roles[i] ?? (i === 0 ? 'main' : 'assets') })),
      git: main.git ? { remote: main.git.remote ?? undefined, branch: main.git.branch ?? undefined } : undefined,
      dispatcher: { model: DISPATCHER.model, effort: DISPATCHER.effort },
    },
  };
}

export async function loadSeed(): Promise<void> {
  let seed: Seed;
  try {
    const res = await fetch('./seed.json');
    if (!res.ok) return;
    seed = (await res.json()) as Seed;
  } catch {
    return;
  }
  const s = useFactory.getState();
  const mainPath = seed.scans[0]?.path;
  if (!mainPath || s.projects.some((p) => p.source?.folders[0]?.path === mainPath)) return;
  s.importProject(seedToInput(seed));
}
