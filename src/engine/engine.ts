// The factory at work. It watches the store: when a project's run is 'on' it takes the next piece of work, runs an
// agent, checks the result, lets the lead review it and writes the outcome back. One job per project, two at a time.
// Agents never publish: a finished draft becomes a needs-you item, and src/engine/publish.ts acts on the user's click.
import { DISPATCHER } from '../native/import';
import { ask, cancelWork, CANCELLED, readSources, runWork, siteInfo, type WorkResult } from '../native/work';
import { emptyRoom } from '../store/room';
import { leadOf, projectLeads } from '../store/selectors';
import { nextId, setLiveReplies, useFactory } from '../store/store';
import { afterRestart, askUser, chain, editPiece, editProject, editTask, say, setRun, withNewContent } from '../store/work';
import type { FactoryData } from '../store/api';
import type { Agent, AgentStatus, ContentPart, ContentPiece, Effort, Fact, FactSection, Project, Provider, Task } from '../types';
import { parseArticle, SLUG_RE, toSlug } from './article';
import { checkFacts, checkPart } from './guard';
import * as P from './prompts';

const MAX_JOBS = 2;
const ROUNDS = 3;            // first try + two revisions
const WORK_SEC = 900;

class Stopped extends Error {}
interface Job { workId: string | null; stopped: boolean }
const jobs = new Map<string, Job>();   // by project id

const get = () => useFactory.getState();
const patch = (fn: (d: FactoryData) => Partial<FactoryData>) => get().patch(fn);
const now = () => new Date().toISOString();
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 400);

type Runner = Pick<Agent, 'provider' | 'model' | 'effort'>;
const FACTORY_AGENT: Runner = { provider: 'claude', model: DISPATCHER.model, effort: DISPATCHER.effort };
const OPENCODE: Record<string, string> = { 'deepseek-v4.1-flash': 'opencode/deepseek-v4.1-flash-free', 'big-pickle': 'opencode/big-pickle' };

/** The model name agent-run expects. Gemini models carry the effort in their name. */
export function workerModel(provider: Provider, model: string, effort: Effort | null): string {
  if (provider === 'agy') return `${model}-${effort ?? 'medium'}`;
  if (provider === 'opencode') return OPENCODE[model] ?? model;
  return model;
}

// ---------- what is next ----------

export type Action = { kind: 'facts' } | { kind: 'plan' } | { kind: 'task'; task: Task };

export function nextAction(d: FactoryData, p: Project): Action | null {
  if (p.source && !p.facts?.updatedAt) return { kind: 'facts' };
  if (p.needsPlan) return { kind: 'plan' };
  const mine = d.tasks.filter((t) => t.projectId === p.id);
  const content = mine.find((t) => t.contentId && t.status === 'waiting');
  if (content && p.facts?.status === 'approved') return { kind: 'task', task: content };
  for (const step of p.steps) {
    const tasks = mine.filter((t) => t.departmentId === step.departmentId && !t.contentId);
    const task = tasks.find((t) => t.status === 'waiting');
    if (task) return { kind: 'task', task };
    if (tasks.some((t) => t.status !== 'done')) return null; // the next department starts when this one is finished
  }
  return null;
}

let ticking = false;
export function tick(): void {
  if (ticking) return;
  ticking = true;
  try {
    for (const [id, job] of jobs) {
      if (!job.stopped && get().projects.find((p) => p.id === id)?.run !== 'on') {
        job.stopped = true;
        if (job.workId) void cancelWork(job.workId);
      }
    }
    for (const p of get().projects) {
      if (p.run !== 'on' || jobs.has(p.id)) continue;
      const action = nextAction(get(), p);
      if (!action) {
        const waits = get().needsYou.some((n) => n.projectId === p.id) || get().tasks.some((t) => t.projectId === p.id && t.status !== 'done');
        if (!waits) patch((d) => setRun(d, p.id, 'off'));
        else if (p.activity) patch((d) => editProject(d, p.id, (x) => ({ ...x, activity: undefined })));
        continue;
      }
      if (jobs.size < MAX_JOBS) void start(p.id, action);
    }
  } finally {
    ticking = false;
  }
}

async function start(projectId: string, action: Action): Promise<void> {
  const job: Job = { workId: null, stopped: false };
  jobs.set(projectId, job);
  try {
    if (action.kind === 'facts') await readFacts(job, projectId);
    else if (action.kind === 'plan') await plan(job, projectId);
    else if (action.task.contentId) await writeContent(job, projectId, action.task.id);
    else await doTask(job, projectId, action.task.id);
  } catch (e) {
    if (!(e instanceof Stopped)) failed(projectId, action, errorText(e));
  } finally {
    // Whatever happened, nothing of this project is running any more.
    patch((d) => chain(d,
      (x) => ({ tasks: x.tasks.map((t) => (t.projectId === projectId && t.status === 'working' ? { ...t, status: 'waiting' } : t)) }),
      (x) => editProject(x, projectId, (p) => ({ ...p, activity: undefined }))));
    jobs.delete(projectId);
    tick();
  }
}

/** A failure stops the project: with a broken CLI or an empty quota every next task would fail too. */
function failed(projectId: string, action: Action, reason: string): void {
  patch((d) => {
    const p = d.projects.find((x) => x.id === projectId);
    if (!p) return {};
    const task = action.kind === 'task' ? d.tasks.find((t) => t.id === action.task.id) : undefined;
    const departmentId = task?.departmentId ?? p.steps[0]?.departmentId ?? 'dev';
    const what = task ? `"${task.title}"` : action.kind === 'facts' ? 'reading the project folder' : 'writing the plan';
    return chain(d,
      (x) => (task ? editTask(x, task.id, (t) => ({ ...t, status: 'needs_you' })) : {}),
      (x) => askUser(x, {
        id: nextId('need'), projectId, departmentId, agentId: task?.assigneeId ?? leadOf(d, departmentId).id, action: 'retry', taskId: task?.id,
        text: `I could not finish ${what}. ${reason}`,
      }),
      (x) => setRun(x, projectId, 'off'));
  });
}

// ---------- running agents ----------

function current(job: Job, projectId: string): { d: FactoryData; p: Project } {
  const d = get();
  const p = d.projects.find((x) => x.id === projectId);
  if (job.stopped || !p) throw new Stopped();
  return { d, p };
}

const doing = (projectId: string, activity: string) => patch((d) => editProject(d, projectId, (p) => ({ ...p, activity })));
const spend = (projectId: string, usd: number) => { if (usd > 0) patch((d) => editProject(d, projectId, (p) => ({ ...p, spentUsd: (p.spentUsd ?? 0) + usd }))); };
const mood = (agentId: string, status: AgentStatus) => patch((d) => ({ agents: d.agents.map((a) => (a.id === agentId ? { ...a, status } : a)) }));

const runFolder = (p: Project) => `aif-${toSlug(p.name).slice(0, 40) || 'project'}-${p.id.split('-').slice(-2).join('')}`;

async function work(job: Job, p: Project, runner: Runner, name: string, brief: string, files: string[]): Promise<WorkResult> {
  // A new id per try, so files of an earlier try can never be read as new work.
  const id = `${name}-${Date.now().toString(36)}`;
  job.workId = id;
  const r = await runWork({
    id, run: runFolder(p), worker: runner.provider, model: workerModel(runner.provider, runner.model, runner.effort),
    effort: runner.provider === 'claude' ? runner.effort : null,
    cwd: p.source?.folders[0]?.path ?? null, brief, files, timeoutSec: WORK_SEC,
  });
  job.workId = null;
  spend(p.id, r.costUsd);
  if (job.stopped || r.status === CANCELLED) throw new Stopped();
  return r;
}

export function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
  return JSON.parse(t);
}

/** Asks an agent one question. Claude models answer without any tools; the other providers write answer.json. */
export async function askAgent<T>(job: Job | null, p: Project, runner: Runner, name: string, system: string, prompt: string, schema: object): Promise<T> {
  const id = `${name}-${Date.now().toString(36)}`;
  if (runner.provider === 'claude') {
    if (job) job.workId = id;
    try {
      const r = await ask<T>({ id, system, prompt, schema, model: runner.model, effort: runner.effort ?? 'medium' });
      spend(p.id, r.costUsd);
      if (job?.stopped) throw new Stopped();
      return r.output;
    } catch (e) {
      if (String(e) === CANCELLED || job?.stopped) throw new Stopped();
      throw e;
    } finally {
      if (job) job.workId = null;
    }
  }
  const brief = `## Goal\n${system}\nWrite your answer as \`answer.json\` in the artifacts directory. Do not read other files.\n\n## Context\n${prompt}\n\n## Done when\n\`answer.json\` is valid JSON for this schema:\n${JSON.stringify(schema)}`;
  const r = await work(job ?? { workId: null, stopped: false }, p, runner, name, brief, ['answer.json']);
  if (!r.files['answer.json']) throw new Error(r.summary || 'The model gave no answer.');
  const answer = parseJson(r.files['answer.json']) as Record<string, unknown>;
  const missing = ((schema as { required?: string[] }).required ?? []).filter((k) => !(k in (answer ?? {})));
  if (missing.length) throw new Error(`The answer is missing: ${missing.join(', ')}`);
  return answer as T;
}

const problemOf = (r: WorkResult) => r.status === 'timeout' ? `It took longer than ${WORK_SEC / 60} minutes.` : r.summary || `The agent stopped (${r.status}). Log: ${r.log}`;

// ---------- facts ----------

const SECTION_IDS = P.SECTIONS.map((s) => s.id);

export function parseFacts(text: string): Fact[] {
  const raw = parseJson(text) as { facts?: { section?: string; text?: string; source?: string }[] };
  return (Array.isArray(raw?.facts) ? raw.facts : [])
    .filter((f) => typeof f?.text === 'string' && f.text.trim() && typeof f.source === 'string')
    .slice(0, 40)
    .map((f) => ({
      id: nextId('fact'), section: (SECTION_IDS.includes(f.section as FactSection) ? f.section : 'what') as FactSection,
      text: f.text!.replace(/\s+/g, ' ').trim(), source: f.source!.trim(), use: true,
    }));
}

async function readFacts(job: Job, projectId: string): Promise<void> {
  const { p } = current(job, projectId);
  doing(projectId, 'Reading the project folder to write its facts.');
  const r = await work(job, p, FACTORY_AGENT, 'facts', P.factsBrief(p), ['facts.json']);
  if (!r.files['facts.json']) throw new Error(problemOf(r));
  const found = parseFacts(r.files['facts.json']);
  if (!found.length) throw new Error('The agent found no facts in the folder.');
  const texts = await readSources(p.source!.folders.map((f) => f.path), [...new Set(found.map((f) => f.source))]);
  const checked = checkFacts(found, texts);
  current(job, projectId);
  patch((d) => {
    const departmentId = p.steps[0]?.departmentId ?? 'dev';
    const bad = checked.filter((f) => f.problem).length;
    return chain(d,
      (x) => editProject(x, projectId, (q) => ({
        ...q, facts: { status: 'draft', updatedAt: now(), items: [...(q.facts?.items.filter((f) => f.source === 'you') ?? []), ...checked] },
      })),
      (x) => askUser(x, {
        id: nextId('need'), projectId, departmentId, agentId: leadOf(d, departmentId).id, action: 'facts',
        text: `I read the project and wrote ${checked.length} facts${bad ? `; ${bad} did not pass the source check` : ''}. Please check them: posts and articles may only use this list.`,
      }));
  });
}

// ---------- plan ----------

async function plan(job: Job, projectId: string): Promise<void> {
  const { d, p } = current(job, projectId);
  doing(projectId, 'The dispatcher is writing the plan.');
  const a = await askAgent<{ steps: { departmentId: string; summary: string; tasks: { title: string; assigneeId: string }[] }[] }>(
    job, p, FACTORY_AGENT, 'plan', P.PLAN_SYSTEM, P.planPrompt(d, p), P.planSchema(p));
  patch((x) => {
    const steps = p.steps.map((s) => ({ ...s, summary: a.steps.find((y) => y.departmentId === s.departmentId)?.summary ?? s.summary }));
    const tasks: Task[] = a.steps.flatMap((s) => (p.steps.some((y) => y.departmentId === s.departmentId) ? s.tasks : []).filter((t) => t.title.trim()).map((t) => ({
      id: nextId('task'), projectId, departmentId: s.departmentId, title: t.title.trim(), status: 'waiting' as const,
      assigneeId: assignee(x, s.departmentId, t.assigneeId),
    })));
    if (!tasks.length) return {};
    return { ...editProject(x, projectId, (q) => ({ ...q, needsPlan: false, steps })), tasks: [...x.tasks, ...tasks] };
  });
  if (get().projects.find((x) => x.id === projectId)?.needsPlan) throw new Error('The dispatcher wrote no tasks.');
}

const assignee = (d: FactoryData, departmentId: string, id: string) =>
  d.agents.some((a) => a.id === id && a.departmentId === departmentId) ? id : leadOf(d, departmentId).id;

// ---------- a normal task: result.md, reviewed by the lead ----------

const agentOf = (d: FactoryData, t: Task): Agent => d.agents.find((a) => a.id === t.assigneeId) ?? leadOf(d, t.departmentId);

async function doTask(job: Job, projectId: string, taskId: string): Promise<void> {
  const agent = agentOf(get(), get().tasks.find((t) => t.id === taskId)!);
  const lead = leadOf(get(), agent.departmentId);
  try {
    for (let round = 1; ; round += 1) {
      const { d, p } = current(job, projectId);
      const task = d.tasks.find((t) => t.id === taskId);
      if (!task) throw new Stopped();
      patch((x) => editTask(x, taskId, (t) => ({ ...t, status: 'working' })));
      mood(agent.id, 'running');
      doing(projectId, `${agent.name} is working on "${task.title}"${round > 1 ? ` (try ${round})` : ''}.`);
      const r = await work(job, p, agent, taskId, P.taskBrief(d, p, task, agent), ['result.md']);
      const text = r.files['result.md'];
      if (r.status === 'blocked' && (r.questions.length || !text)) {
        const question = r.questions.join(' ') || r.summary;
        patch((x) => chain(x,
          (y) => editTask(y, taskId, (t) => ({ ...t, status: 'needs_you' })),
          (y) => askUser(y, { id: nextId('need'), projectId, departmentId: agent.departmentId, agentId: agent.id, action: 'reply', taskId, text: question }),
          (y) => say(y, projectId, agent.departmentId, 'lead', `${agent.name} needs an answer for "${task.title}": ${question}`, nextId('msg'), now())));
        return;
      }
      if (!text) throw new Error(problemOf(r));
      mood(agent.id, 'idle');
      const review = agent.id === lead.id
        ? { verdict: 'pass' as const, notes: '', summary: r.summary }
        : await leadReview(job, p, lead, task.title, text);
      const result = { text, summary: review.summary, review: review.notes, at: now(), model: agent.model, seconds: r.seconds };
      if (review.verdict === 'revise' && round < ROUNDS) {
        patch((x) => editTask(x, taskId, (t) => ({ ...t, result, notes: [...(t.notes ?? []), `${lead.name}: ${review.notes}`] })));
        continue;
      }
      const ok = review.verdict === 'pass';
      patch((x) => chain(x,
        (y) => editTask(y, taskId, (t) => ({ ...t, result, status: ok ? 'done' : 'needs_you', notes: ok ? undefined : t.notes })),
        (y) => (ok
          ? say(y, projectId, agent.departmentId, 'lead', `"${task.title}" is done. ${review.summary}`, nextId('msg'), now())
          : askUser(y, {
            id: nextId('need'), projectId, departmentId: agent.departmentId, agentId: lead.id, action: 'review', taskId,
            text: `After ${ROUNDS} tries I am still not happy with "${task.title}": ${review.notes}`,
          }))));
      return;
    }
  } finally {
    mood(agent.id, 'idle');
    mood(lead.id, 'idle');
  }
}

async function leadReview(job: Job, p: Project, lead: Agent, title: string, text: string): Promise<P.Review> {
  mood(lead.id, 'reviewing');
  doing(p.id, `${lead.name} is reviewing "${title}".`);
  const r = await askAgent<P.Review>(job, p, lead, 'review', P.reviewSystem(lead), P.reviewPrompt(get(), p, lead, title, text), P.reviewSchema);
  mood(lead.id, 'idle');
  return r;
}

// ---------- content: drafts for each channel, checked against the facts, reviewed, then the user decides ----------

export function partsFrom(piece: ContentPiece, files: Record<string, string>, takenSlugs: string[]): { parts: ContentPart[]; problems: string[] } {
  const problems: string[] = [];
  const parts = piece.channels.map((channel): ContentPart => {
    const missing = P.CHANNEL_FILES[channel].filter((f) => !files[f]);
    if (missing.length) problems.push(`${missing.join(' and ')} ${missing.length > 1 ? 'were' : 'was'} not written.`);
    if (channel !== 'website') return { channel, body: (files[P.CHANNEL_FILES[channel][0]] ?? '').trim(), state: 'draft' };
    const en = parseArticle(files['article.en.md'] ?? '');
    const th = parseArticle(files['article.th.md'] ?? '');
    if (!missing.length) {
      if (en.problem) problems.push(`article.en.md ${en.problem}.`);
      if (th.problem) problems.push(`article.th.md ${th.problem}.`);
    }
    let slug = SLUG_RE.test(en.slug ?? '') ? en.slug! : toSlug(en.article.title) || toSlug(piece.topic) || 'article';
    for (let n = 2; takenSlugs.includes(slug); n += 1) slug = `${slug.replace(/-\d+$/, '')}-${n}`;
    return { channel, body: '', slug, en: en.article, th: th.article, state: 'draft' };
  });
  return { parts, problems };
}

async function writeContent(job: Job, projectId: string, taskId: string): Promise<void> {
  const writer = agentOf(get(), get().tasks.find((t) => t.id === taskId)!);
  const lead = leadOf(get(), writer.departmentId);
  const site = get().projects.find((p) => p.site)?.source?.folders[0]?.path;
  const taken = site ? (await siteInfo(site).catch(() => null))?.slugs ?? [] : [];
  try {
    for (let round = 1; ; round += 1) {
      const { d, p } = current(job, projectId);
      const task = d.tasks.find((t) => t.id === taskId);
      const piece = d.content.find((c) => c.id === task?.contentId);
      if (!task || !piece) throw new Stopped();
      // Parts that are already out (or skipped) stay as they are.
      const closed = piece.parts.filter((x) => x.state !== 'draft');
      const open: ContentPiece = { ...piece, channels: piece.channels.filter((c) => !closed.some((x) => x.channel === c)), parts: piece.parts.filter((x) => x.state === 'draft') };
      patch((x) => editTask(x, taskId, (t) => ({ ...t, status: 'working' })));
      mood(writer.id, 'running');
      doing(projectId, `${writer.name} is writing "${piece.topic}"${round > 1 ? ` (try ${round})` : ''}.`);
      const r = await work(job, p, writer, taskId, P.contentBrief(d, p, open, task, writer), P.filesFor(open));
      mood(writer.id, 'idle');
      if (r.status === 'blocked' && !Object.keys(r.files).length) throw new Error(r.questions.join(' ') || problemOf(r));
      if (!Object.keys(r.files).length) throw new Error(problemOf(r));

      const { parts, problems } = partsFrom(open, r.files, taken);
      const facts = P.factsText(d, p);
      for (const part of parts) {
        const bad = checkPart(part, facts);
        if (bad.length) problems.push(`${P.CHANNEL_FILES[part.channel].join(' / ')}: not in the facts: ${bad.join(', ')}. Remove it or use what the facts say.`);
      }
      patch((x) => editPiece(x, piece.id, (c) => ({
        ...c, parts: c.channels.map((ch) => c.parts.find((y) => y.channel === ch && y.state !== 'draft') ?? parts.find((y) => y.channel === ch)!),
      })));
      if (problems.length && round < ROUNDS) {
        patch((x) => editTask(x, taskId, (t) => ({ ...t, notes: [...(t.notes ?? []), ...problems] })));
        continue;
      }
      const review = await leadReview(job, p, lead, piece.topic, P.draftText({ ...open, parts }));
      if (review.verdict === 'revise' && round < ROUNDS) {
        patch((x) => editTask(x, taskId, (t) => ({ ...t, notes: [...(t.notes ?? []), `${lead.name}: ${review.notes}`] })));
        continue;
      }
      patch((x) => chain(x,
        (y) => editPiece(y, piece.id, (c) => ({ ...c, review: review.verdict === 'pass' ? review.summary : `Not fully happy: ${review.notes}` })),
        (y) => editTask(y, taskId, (t) => ({ ...t, status: 'needs_you', notes: undefined })),
        (y) => askUser(y, {
          id: nextId('need'), projectId, departmentId: writer.departmentId, agentId: lead.id, action: 'content', taskId, contentId: piece.id,
          text: `The draft "${piece.topic}" is ready. Nothing goes out until you approve it.`,
        })));
      return;
    }
  } finally {
    mood(writer.id, 'idle');
    mood(lead.id, 'idle');
  }
}

// ---------- answers to the user ----------

export async function suggestTopics(projectId: string): Promise<P.Topic[]> {
  const d = get();
  const p = d.projects.find((x) => x.id === projectId);
  if (!p) return [];
  const lead = leadOf(d, 'marketing');
  const r = await askAgent<{ topics: P.Topic[] }>(null, p, lead, 'topics', P.topicsSystem(lead), P.topicsPrompt(d, p, lead), P.topicsSchema);
  return r.topics;
}

async function answerChat(projectId: string, departmentId: string): Promise<void> {
  const key = `chat:${projectId}:${departmentId}`;
  if (get().busy[key]) return;
  get().setBusy(key, true);
  const seen = () => get().chats.find((c) => c.projectId === projectId && c.departmentId === departmentId)?.messages.filter((m) => m.from === 'you').length ?? 0;
  const before = seen();
  try {
    const d = get();
    const p = d.projects.find((x) => x.id === projectId);
    if (!p) return;
    const lead = leadOf(d, departmentId);
    const team = d.agents.filter((a) => a.departmentId === departmentId);
    const a = await askAgent<P.ChatAnswer>(null, p, lead, 'chat', P.chatSystem(lead, team), P.chatPrompt(d, p, lead), P.chatSchema);
    patch((x) => {
      if (!x.projects.some((q) => q.id === projectId)) return {};
      const drop = new Set(a.dropTaskIds);
      const added: Task[] = a.addTasks.filter((t) => t.title.trim()).map((t) => ({
        id: nextId('task'), projectId, departmentId, title: t.title.trim(), assigneeId: assignee(x, departmentId, t.assigneeId), status: 'waiting',
      }));
      const steps: ((y: FactoryData) => Partial<FactoryData>)[] = [
        (y) => say(y, projectId, departmentId, 'lead', a.reply, nextId('msg'), now()),
        (y) => ({ tasks: [...y.tasks.filter((t) => !(drop.has(t.id) && t.projectId === projectId && t.departmentId === departmentId && t.status === 'waiting' && !t.contentId)), ...added] }),
      ];
      if (departmentId === 'marketing') for (const c of a.newContent ?? []) steps.push((y) => withNewContent(y, projectId, c.topic, [...new Set(c.channels)], nextId, now()).change);
      if (a.pause) steps.push((y) => setRun(y, projectId, 'off'));
      return chain(x, ...steps);
    });
  } catch (e) {
    patch((x) => say(x, projectId, departmentId, 'event', `No answer: ${errorText(e)}. Send your message again to retry.`, nextId('msg'), now()));
  } finally {
    get().setBusy(key, false);
  }
  if (seen() > before) void answerChat(projectId, departmentId); // the user wrote again while the lead was thinking
}

async function answerRoom(projectId: string, askProposal: boolean): Promise<void> {
  const key = `room:${projectId}`;
  if (get().busy[key]) return;
  get().setBusy(key, true);
  const post = (msgs: { from: string; text: string; proposalId?: string }[], change: (r: ReturnType<typeof emptyRoom>) => Partial<ReturnType<typeof emptyRoom>> = () => ({})) => patch((d) => {
    if (!d.projects.some((x) => x.id === projectId)) return {};
    const room = d.rooms.find((r) => r.projectId === projectId) ?? emptyRoom(d, projectId);
    const next = { ...room, ...change(room), messages: [...room.messages, ...msgs.map((m) => ({ id: nextId('rm'), at: now(), ...m }))] };
    return { rooms: [...d.rooms.filter((r) => r.projectId !== projectId), next] };
  });
  try {
    const d = get();
    const p = d.projects.find((x) => x.id === projectId);
    const leads = projectLeads(d, projectId);
    if (!p || !leads.length) return;
    const a = await askAgent<P.RoomAnswer>(null, p, leads[0], 'room', P.roomSystem(leads, d.departments), P.roomPrompt(d, p, askProposal), P.roomSchema(leads));
    const known = a.replies.filter((r) => leads.some((l) => l.id === r.leadId)).map((r) => ({ from: r.leadId, text: r.text }));
    if (!a.proposal) { post(known); return; }
    const prop = a.proposal;
    const fresh = get();
    const live = fresh.projects.find((x) => x.id === projectId);
    if (!live) return;
    const id = nextId('prop');
    const waiting = new Set(fresh.tasks.filter((t) => t.projectId === projectId && t.status === 'waiting' && !t.contentId).map((t) => t.id));
    const texts = new Set(live.doneWhen.map((x) => x.text));
    // Every current item stays unless the leads clearly remove it; "keep" or "remove" of an unknown text means it is new or nonsense.
    const doneWhen = [
      ...live.doneWhen.map((x) => ({ text: x.text, change: (prop.doneWhen.some((y) => y.text === x.text && y.change === 'remove') ? 'remove' : 'keep') as 'keep' | 'remove' })),
      ...prop.doneWhen.filter((x) => !texts.has(x.text) && x.change === 'add').map((x) => ({ text: x.text, change: 'add' as const })),
    ];
    const impacts = prop.impacts.filter((i) => leads.some((l) => l.departmentId === i.departmentId))
      .map((i) => ({ ...i, text: i.text.replace(/\.\s*$/, ''), dropTaskIds: i.dropTaskIds.filter((t) => waiting.has(t)) }));
    const version = (fresh.rooms.find((r) => r.projectId === projectId) ?? emptyRoom(fresh, projectId)).history.slice(-1)[0].version + 1;
    post([...known, { from: known[0]?.from ?? leads[0].id, text: `We wrote a proposal for direction v${version}. Nothing changes until you apply it.`, proposalId: id }],
      (room) => ({
        proposals: [...room.proposals.map((x) => (x.status === 'open' ? { ...x, status: 'kept' as const } : x)),
          { id, version, goal: prop.goal, doneWhen, impacts, status: 'open', at: now() }],
      }));
  } catch (e) {
    post([{ from: 'system', text: `No answer: ${errorText(e)}. Send your message again to retry.` }]);
  } finally {
    get().setBusy(key, false);
  }
}

// ---------- start ----------

/** Starts the factory. Call once, after the saved data is loaded. Returns a function that stops it (tests). */
export function startEngine(): () => void {
  patch(afterRestart);
  setLiveReplies({ chat: (p, d) => void answerChat(p, d), room: (p, a) => void answerRoom(p, a) });
  const off = useFactory.subscribe(() => tick());
  tick();
  return () => { off(); setLiveReplies(null); jobs.clear(); };
}
