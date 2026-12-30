// Real work: pure changes to FactoryData. store.ts wires them to actions, src/engine calls them while agents run.
import type { Agent, Channel, ContentPart, ContentPiece, Fact, NeedsYou, Project, Task } from '../types';
import type { FactoryData } from './api';

export type Ids = (prefix: string) => string;
export type Change = Partial<FactoryData>;

export const CHANNEL_NAME: Record<Channel, string> = { facebook: 'Facebook', linkedin: 'LinkedIn', website: 'Website' };
export const MARKETING = 'marketing';

export const editProject = (d: FactoryData, id: string, fn: (p: Project) => Project): Change =>
  ({ projects: d.projects.map((p) => (p.id === id ? fn(p) : p)) });
export const editTask = (d: FactoryData, id: string, fn: (t: Task) => Task): Change =>
  ({ tasks: d.tasks.map((t) => (t.id === id ? fn(t) : t)) });
export const editPiece = (d: FactoryData, id: string, fn: (c: ContentPiece) => ContentPiece): Change =>
  ({ content: d.content.map((c) => (c.id === id ? fn(c) : c)) });

/** Runs several changes one after the other, each on the result of the one before. */
export function chain(d: FactoryData, ...steps: ((d: FactoryData) => Change)[]): Change {
  let all: Change = {};
  for (const s of steps) all = { ...all, ...s({ ...d, ...all }) };
  return all;
}

export function copywriter(d: FactoryData): Agent | undefined {
  const team = d.agents.filter((a) => a.departmentId === MARKETING);
  return team.find((a) => a.role === 'employee' && a.rolePreset === 'copywriter') ?? team.find((a) => a.role === 'employee') ?? team[0];
}

/** One open needs-you item per task or fact check: a new one replaces the old one. */
export const askUser = (d: FactoryData, item: NeedsYou): Change => ({
  needsYou: [...d.needsYou.filter((n) => !(n.projectId === item.projectId && n.action === item.action && n.taskId === item.taskId)), item],
});
export const clearTaskAsks = (d: FactoryData, taskId: string): Change => ({ needsYou: d.needsYou.filter((n) => n.taskId !== taskId) });

export const say = (d: FactoryData, projectId: string, departmentId: string, from: 'you' | 'lead' | 'event', text: string, id: string, at: string): Change => {
  const msg = { id, from, text, at };
  const has = d.chats.some((c) => c.projectId === projectId && c.departmentId === departmentId);
  return {
    chats: has
      ? d.chats.map((c) => (c.projectId === projectId && c.departmentId === departmentId ? { ...c, messages: [...c.messages, msg] } : c))
      : [...d.chats, { projectId, departmentId, messages: [msg] }],
  };
};

/** Back to the queue, with an optional note for the next try. */
export const requeue = (d: FactoryData, taskId: string, note?: string): Change => chain(d,
  (x) => editTask(x, taskId, (t) => ({ ...t, status: 'waiting', notes: note ? [...(t.notes ?? []), note] : t.notes })),
  (x) => clearTaskAsks(x, taskId));

export const setRun = (d: FactoryData, projectId: string, run: 'on' | 'off'): Change =>
  editProject(d, projectId, (p) => ({ ...p, run, activity: undefined }));

export function withNewContent(d: FactoryData, projectId: string, topic: string, channels: Channel[], ids: Ids, now: string): { id: string; change: Change } {
  const id = ids('content');
  const taskId = ids('task');
  const task: Task = {
    id: taskId, projectId, departmentId: MARKETING, title: `Write: ${topic}`, assigneeId: copywriter(d)?.id ?? 'copy', status: 'waiting', contentId: id,
  };
  const piece: ContentPiece = { id, projectId, taskId, topic, channels, parts: [], review: '', createdAt: now };
  return {
    id,
    change: chain(d,
      (x) => editProject(x, projectId, (p) => ({
        ...p, run: 'on',
        steps: p.steps.some((s) => s.departmentId === MARKETING) ? p.steps : [...p.steps, { departmentId: MARKETING, summary: 'Writes posts and articles about the project.' }],
      })),
      (x) => ({ tasks: [...x.tasks, task], content: [piece, ...x.content] })),
  };
}

/** Changes one part. When every part is published or skipped, the piece's task is done. */
export function withPart(d: FactoryData, contentId: string, channel: Channel, patch: Partial<ContentPart>): Change {
  const piece = d.content.find((c) => c.id === contentId);
  if (!piece) return {};
  return chain(d,
    (x) => editPiece(x, contentId, (c) => ({ ...c, parts: c.parts.map((p) => (p.channel === channel ? { ...p, ...patch } : p)) })),
    (x) => {
      const now = x.content.find((c) => c.id === contentId)!;
      if (!now.parts.length || now.parts.some((p) => p.state === 'draft')) return {};
      return chain(x, (y) => editTask(y, piece.taskId, (t) => ({ ...t, status: 'done' })), (y) => clearTaskAsks(y, piece.taskId));
    });
}

export function withoutProject(d: FactoryData, id: string): Change {
  const keep = <T extends { projectId: string }>(list: T[]) => list.filter((x) => x.projectId !== id);
  return {
    projects: d.projects.filter((p) => p.id !== id).map((p) => ({ ...p, linkedProjectIds: p.linkedProjectIds.filter((l) => l !== id) })),
    tasks: keep(d.tasks), needsYou: keep(d.needsYou), chats: keep(d.chats), rooms: keep(d.rooms), content: keep(d.content),
    dataRequests: d.dataRequests.filter((r) => r.fromProjectId !== id && r.toProjectId !== id),
  };
}

export const userFact = (text: string, id: string): Fact => ({ id, section: 'what', text, source: 'you', use: true });

/** A project without a folder has nothing to read: its brief is its facts. */
export const factsFromBrief = (p: Pick<Project, 'name' | 'goal'>, ids: Ids, now: string): Project['facts'] => ({
  status: 'approved', updatedAt: now, items: [p.name, p.goal].filter(Boolean).map((t) => userFact(t, ids('fact'))),
});

/** After a restart nothing is running: put interrupted tasks back in the queue and stop every project. */
export function afterRestart(d: FactoryData): Change {
  return {
    projects: d.projects.map((p) => (p.run ? { ...p, run: 'off', activity: undefined } : p)),
    tasks: d.tasks.map((t) => (t.status === 'working' ? { ...t, status: 'waiting' } : t)),
    agents: d.agents.map((a) => ({ ...a, status: 'idle' })),
  };
}
