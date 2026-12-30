// Bridge to the Rust commands that run agents, keep data on disk and publish articles (src-tauri/src/lib.rs).
import { invoke } from '@tauri-apps/api/core';

export interface Doctor { missing: string[]; dataDir: string }
export interface AskSpec { id: string; prompt: string; system: string; schema: object; model: string; effort: string }
export interface Answer<T> { output: T; costUsd: number }
export interface WorkSpec {
  id: string; run: string; worker: string; model: string; effort: string | null; cwd: string | null;
  brief: string; files: string[]; timeoutSec: number;
}
export interface WorkResult {
  status: string;   // done | blocked | failed | timeout | cancelled | unparsed
  summary: string; questions: string[]; files: Record<string, string>; costUsd: number; seconds: number; log: string;
}
export interface SiteInfo {
  isSite: boolean; branch: string | null; remote: string | null; ahead: number | null; image: string | null; slugs: string[];
}
export interface Published { commit: string; branch: string; files: string[] }
export const CANCELLED = 'cancelled';

export const doctor = () => invoke<Doctor>('doctor');
export const loadState = () => invoke<{ json: string | null; warning: string | null }>('state_load');
export const saveState = (json: string) => invoke<void>('state_save', { json });
export const writeContext = (files: [string, string][]) => invoke<string>('context_write', { files });
export const ask = <T>(s: AskSpec) => invoke<Answer<T>>('ask', { spec: { ...s, schema: JSON.stringify(s.schema) } });
export const runWork = (spec: WorkSpec) => invoke<WorkResult>('work_run', { spec });
export const cancelWork = (id: string) => invoke<void>('work_cancel', { id });
export const readSources = (folders: string[], sources: string[]) =>
  invoke<Record<string, string>>('read_sources', { folders, sources });
export const siteInfo = (root: string) => invoke<SiteInfo>('site_info', { root });
export const publishArticle = (root: string, slug: string, files: { lang: 'en' | 'th'; text: string }[], message: string) =>
  invoke<Published>('publish_article', { root, slug, files, message });
