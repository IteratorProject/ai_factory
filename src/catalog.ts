// Fixed option lists. Owned by the lead.
import type { Effort, ModelOption, Provider, RolePreset } from './types';

export const PROVIDERS: { id: Provider; label: string }[] = [
  { id: 'claude', label: 'Claude' },
  { id: 'agy', label: 'Gemini · agy' },
  { id: 'opencode', label: 'OpenCode' },
];

export const MODELS: ModelOption[] = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', provider: 'claude', note: 'deep work' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', provider: 'claude', note: 'balanced' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', provider: 'claude', note: 'fast, cheap' },
  { id: 'claude-fable-5-2', label: 'Claude Fable 5.2', provider: 'claude', note: 'writing' },
  { id: 'gemini-helium', label: 'Gemini Helium', provider: 'agy', note: 'balanced' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', provider: 'agy', note: 'long context' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', provider: 'agy', note: 'tiny, fast' },
  { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', provider: 'opencode', note: 'free' },
  { id: 'big-pickle', label: 'Big Pickle', provider: 'opencode', note: 'free' },
];

export const ALL_EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max'];

/** Efforts each provider supports. Empty = no effort setting (effort must be null). */
export const EFFORTS: Record<Provider, Effort[]> = {
  claude: ['low', 'medium', 'high', 'xhigh', 'max'],
  agy: ['low', 'medium', 'high'],
  opencode: [],
};

export const ROLE_PRESETS: RolePreset[] = [
  { id: 'team-lead', label: 'Team lead', instructions: 'Split the work into tasks, give each to the right employee, check the results, and hand finished work to the next department.' },
  { id: 'frontend', label: 'Frontend dev', instructions: 'Build UI in React + TypeScript. Follow CONTRACT.md and the design tokens.' },
  { id: 'backend', label: 'Backend dev', instructions: 'Build APIs and data models. Write a test for every endpoint.' },
  { id: 'tester', label: 'Tester', instructions: 'Run and write tests. Report each failure with its log and steps to reproduce.' },
  { id: 'reviewer', label: 'Code reviewer', instructions: 'Review every diff for bugs and unclear code. Approve it or ask for changes.' },
  { id: 'researcher', label: 'Researcher', instructions: 'Research markets and competitors. Cite every source.' },
  { id: 'copywriter', label: 'Copywriter', instructions: 'Write headlines and copy in the brand voice.' },
  { id: 'docs', label: 'Docs writer', instructions: 'Keep the README and changelog up to date.' },
];

export const modelLabel = (id: string) => MODELS.find((m) => m.id === id)?.label ?? id;
