// Bridge to the Rust import commands (src-tauri/src/import.rs). Owned by the lead.
// The scanner only reads folders and never opens secret files. The dispatcher is a Claude model with no tools:
// it sees only the text built here.
import { CAN_DO } from '../engine/prompts';
import { invoke, isTauri } from '@tauri-apps/api/core';
import type { Agent, Department } from '../types';
import { ask } from './work';

export interface FolderScan {
  path: string;
  name: string;
  readme: string | null;
  agentNotes: string | null;
  package: { name: string | null; scripts: string[]; dependencies: string[] } | null;
  git: { remote: string | null; branch: string | null; commits: string[] } | null;
  topLevel: { name: string; isDir: boolean; files: number }[];
  extCounts: [string, number][];
  fileCount: number;
  images: string[];   // paths relative to the folder
  docs: string[];     // .md / .mdx paths relative to the folder
  skippedSecrets: number;
  truncated: boolean;
}

export interface PlanTask { title: string; assigneeId: string }
export interface PlanStep { departmentId: string; reason: string; summary: string; tasks: PlanTask[] }
export interface PlanFile { departmentId: string; path: string; why: string }
export interface DispatchPlan {
  name: string;
  goal: string;
  doneWhen: string[];
  steps: PlanStep[];
  files: PlanFile[];   // files from the scan worth sharing, path as "<folder name>/<relative path>"
}

export const DISPATCHER = { model: 'claude-sonnet-5-5', effort: 'medium' } as const;

/** True inside the desktop app. In a plain browser (`pnpm dev`) import is not available. */
export const canImport = () => isTauri();

export async function pickFolder(): Promise<string | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const picked = await open({ directory: true, multiple: false, title: 'Choose a project folder' });
  return typeof picked === 'string' ? picked : null;
}

export function scanFolder(path: string): Promise<FolderScan> {
  return invoke<FolderScan>('scan_folder', { path });
}

const SYSTEM = [
  'You are the dispatcher of an AI factory. Departments: business, marketing, dev. Each has one leader and employees.',
  'You get a read-only scan of an existing project (one main folder, maybe asset folders).',
  'Write a short, plain-English brief and a first plan. Rules:',
  '- name: short project name a person would use. goal: one or two sentences, why the project exists.',
  '- doneWhen: 2 to 5 items, each checkable with a yes or no (e.g. "Site builds with npm run build and no errors").',
  `- ${CAN_DO}`,
  '- So a dev task is a review, an audit or a written plan, never "fix", "run" or "deploy". doneWhen is what the user',
  '  wants in the end and may be about any of that.',
  '- steps: only the departments that have real work, in the order they should work. Each step: reason (one sentence,',
  '  why this department), summary (one sentence, what it will do first), 1 to 4 tasks with an assigneeId taken ONLY',
  '  from that department\'s agent list.',
  '- files: up to 12 files from the scan worth sharing with a department (docs, articles, brand images).',
  '  Use the path exactly as listed in the scan. Images in asset folders go to marketing.',
  'Never invent files, tools or facts that are not in the scan. Answer only with the JSON.',
].join('\n');

export function buildPrompt(scans: FolderScan[], departments: Department[], agents: Agent[]): string {
  const roster = departments.map((d) => {
    const list = agents.filter((a) => a.departmentId === d.id)
      .map((a) => `${a.id} (${a.role}${a.rolePreset ? `, ${a.rolePreset}` : ''})`).join(', ');
    return `- ${d.id}: ${list}`;
  }).join('\n');
  const parts = scans.map((s, i) => {
    const lines = [
      `## Folder ${i + 1}${i === 0 ? ' (main)' : ' (assets)'}: ${s.name}`,
      `files: ${s.fileCount}${s.truncated ? ' (scan stopped early)' : ''}`,
      `types: ${s.extCounts.map(([e, n]) => `${e} ${n}`).join(', ')}`,
      `top level: ${s.topLevel.map((t) => (t.isDir ? `${t.name}/ (${t.files})` : t.name)).join(', ')}`,
    ];
    if (s.git) lines.push(`git: remote ${s.git.remote ?? 'none'}, branch ${s.git.branch ?? '?'}`, 'recent commits:', ...s.git.commits.map((c) => `  ${c}`));
    if (s.package) lines.push(`package.json: ${s.package.name ?? ''}; scripts: ${s.package.scripts.join(', ')}; deps: ${s.package.dependencies.join(', ')}`);
    if (s.docs.length) lines.push('docs:', ...s.docs.map((d) => `  ${s.name}/${d}`));
    if (s.images.length) lines.push('images:', ...s.images.slice(0, 40).map((d) => `  ${s.name}/${d}`));
    if (s.readme) lines.push('README:', s.readme);
    if (s.agentNotes) lines.push('AGENTS/CLAUDE notes:', s.agentNotes);
    return lines.join('\n');
  });
  return `# Agents\n${roster}\n\n# Scan\n${parts.join('\n\n')}\n`;
}

export function planSchema(departments: Department[]): object {
  const dept = { type: 'string', enum: departments.map((d) => d.id) };
  const str = { type: 'string' };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['name', 'goal', 'doneWhen', 'steps', 'files'],
    properties: {
      name: str,
      goal: str,
      doneWhen: { type: 'array', items: str, minItems: 1, maxItems: 6 },
      steps: {
        type: 'array', minItems: 1, maxItems: departments.length,
        items: {
          type: 'object', additionalProperties: false, required: ['departmentId', 'reason', 'summary', 'tasks'],
          properties: {
            departmentId: dept, reason: str, summary: str,
            tasks: {
              type: 'array', minItems: 1, maxItems: 5,
              items: { type: 'object', additionalProperties: false, required: ['title', 'assigneeId'], properties: { title: str, assigneeId: str } },
            },
          },
        },
      },
      files: {
        type: 'array', maxItems: 16,
        items: { type: 'object', additionalProperties: false, required: ['departmentId', 'path', 'why'], properties: { departmentId: dept, path: str, why: str } },
      },
    },
  };
}

export async function runDispatcher(scans: FolderScan[], departments: Department[], agents: Agent[]): Promise<DispatchPlan> {
  const answer = await ask<DispatchPlan>({
    id: `import-${Date.now().toString(36)}`,
    prompt: buildPrompt(scans, departments, agents),
    system: SYSTEM,
    schema: planSchema(departments),
    model: DISPATCHER.model,
    effort: DISPATCHER.effort,
  });
  return answer.output;
}

/** Turns a plan path "<folder name>/<relative path>" into an absolute path, only if the scan listed that file.
 *  Returns null for paths the dispatcher made up. */
export function resolvePlanFile(scans: FolderScan[], planPath: string): string | null {
  for (const s of scans) {
    const prefix = `${s.name}/`;
    if (!planPath.startsWith(prefix)) continue;
    const rel = planPath.slice(prefix.length);
    if (s.docs.includes(rel) || s.images.includes(rel)) return `${s.path}/${rel}`;
  }
  return null;
}
