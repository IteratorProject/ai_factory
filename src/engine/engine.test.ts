import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forceLive } from '../native/live';
import * as native from '../native/work';
import { START_DATA } from '../store/defaults';
import { projectHeadline } from '../store/selectors';
import { useFactory } from '../store/store';
import type { Project } from '../types';
import { contextFiles } from './context';
import { startEngine, workerModel } from './engine';
import { publishToSite } from './publish';

vi.mock('../native/work', async (orig) => ({
  ...(await orig<typeof import('../native/work')>()),
  runWork: vi.fn(), ask: vi.fn(), cancelWork: vi.fn(async () => {}), readSources: vi.fn(), siteInfo: vi.fn(), publishArticle: vi.fn(),
  saveState: vi.fn(async () => {}), writeContext: vi.fn(async () => ''),
}));
const n = vi.mocked(native);
const s = () => useFactory.getState();
const done = (files: Record<string, string>, extra: Partial<native.WorkResult> = {}): native.WorkResult =>
  ({ status: 'done', summary: 'ok', questions: [], files, costUsd: 0.01, seconds: 5, log: '/log', ...extra });
const pass = { output: { verdict: 'pass', notes: '', summary: 'Good.' }, costUsd: 0.02 };
const revise = { output: { verdict: 'revise', notes: 'Shorter.', summary: 'Long.' }, costUsd: 0.02 };
const FACTS = JSON.stringify({ facts: [{ section: 'what', text: 'Compares 65,000 sites.', source: 'app/README.md' }, { section: 'numbers', text: 'It has 900 users.', source: 'app/README.md' }] });
const art = (t: string) => `---\ntitle: ${t}\ndescription: d\ntags: [a]\nslug: my-post\n---\ntext with {URL}`;

let stop: () => void;
beforeEach(() => {
  forceLive(true);
  vi.clearAllMocks();
  n.runWork.mockResolvedValue(done({ 'result.md': 'the result' }));
  n.ask.mockResolvedValue(pass as never);
  n.readSources.mockResolvedValue({ 'app/README.md': 'It compares 65,000 sites.' });
  n.siteInfo.mockResolvedValue({ isSite: true, branch: 'main', remote: null, ahead: 0, image: 'a.png', slugs: [] });
  useFactory.setState({ ...structuredClone(START_DATA), busy: {}, route: { name: 'home' } });
  stop = startEngine();
});
afterEach(() => { stop(); forceLive(null); });

const importApp = (over: { site?: boolean; tasks?: string[] } = {}) => s().importProject({
  name: 'Signal App', goal: 'Compare signal.', doneWhen: ['Live'], files: [], site: over.site ?? true,
  steps: [{ departmentId: 'dev', summary: 'Reviews the code.', tasks: (over.tasks ?? ['Review the code']).map((title) => ({ title, assigneeId: 'frontend' })) }],
  source: { folders: [{ path: '/home/me/app', role: 'main' }], dispatcher: { model: 'm', effort: 'low' } },
});
const project = (id: string): Project => s().projects.find((p) => p.id === id)!;
const task = (id: string) => s().tasks.find((t) => t.projectId === id)!;
const facts = (r = done({ 'facts.json': FACTS })) => n.runWork.mockResolvedValueOnce(r);
/** A project with approved facts and no open work. */
async function ready(over = {}) {
  facts();
  const id = importApp(over);
  await vi.waitFor(() => expect(task(id).status).toBe('done'));
  s().approveFacts(id);
  n.runWork.mockClear();
  n.ask.mockClear();
  return id;
}

describe('engine', () => {
  it('reads the folder first, checks each fact and asks the user, then does the tasks', async () => {
    facts();
    const id = importApp();
    await vi.waitFor(() => expect(task(id).status).toBe('done'));
    expect(project(id).facts!.items.map((f) => [f.use, f.problem])).toEqual([[true, undefined], [false, '900 is not in the source']]);
    expect(s().needsYou).toMatchObject([{ action: 'facts', projectId: id }]);
    const [first, second] = n.runWork.mock.calls.map((c) => c[0]);
    expect(first).toMatchObject({ files: ['facts.json'], cwd: '/home/me/app' });
    expect(second.brief).toContain('Compares 65,000 sites.');
    expect(second.brief).not.toContain('900 users'); // failed facts never reach an agent
    expect(task(id).result).toMatchObject({ text: 'the result', summary: 'Good.' });
    expect(project(id).spentUsd).toBeCloseTo(0.04);
    expect(project(id).activity).toBeUndefined();
  });

  it('sends work back when the lead is not happy, and asks the user after three tries', async () => {
    n.ask.mockResolvedValue(revise as never);
    facts();
    const id = importApp();
    await vi.waitFor(() => expect(task(id).status).toBe('needs_you'));
    expect(n.runWork).toHaveBeenCalledTimes(4); // facts + 3 tries
    expect(n.runWork.mock.calls[2][0].brief).toContain('dev-lead: Shorter.');
    expect(s().needsYou.find((x) => x.action === 'review')?.text).toContain('Shorter.');
    s().acceptTask(task(id).id);
    expect(task(id).status).toBe('done');
    expect(s().needsYou.map((x) => x.action)).toEqual(['facts']);
  });

  it('a failure stops the project, and Try again continues it', async () => {
    facts();
    n.runWork.mockResolvedValueOnce(done({}, { status: 'failed', summary: 'usage limit reached' }));
    const id = importApp({ tasks: ['One', 'Two'] });
    await vi.waitFor(() => expect(project(id).run).toBe('off'));
    expect(n.runWork).toHaveBeenCalledTimes(2); // task Two was not started
    const need = s().needsYou.find((x) => x.action === 'retry')!;
    expect(need.text).toContain('usage limit reached');
    s().resolveNeedsYou(need.id);
    await vi.waitFor(() => expect(s().tasks.every((t) => t.status === 'done')).toBe(true));
    expect(s().needsYou.some((x) => x.action === 'retry')).toBe(false);
  });

  it('a failed folder read can be tried again', async () => {
    n.runWork.mockRejectedValueOnce('agent-run was not found');
    const id = importApp();
    await vi.waitFor(() => expect(project(id).run).toBe('off'));
    facts();
    s().resolveNeedsYou(s().needsYou[0].id);
    await vi.waitFor(() => expect(project(id).facts?.items).toHaveLength(2));
  });

  it('Stop cancels the running agent and keeps the task for later', async () => {
    facts();
    let finish!: (r: native.WorkResult) => void;
    n.runWork.mockImplementationOnce(() => new Promise((r) => { finish = r; }));
    const id = importApp();
    await vi.waitFor(() => expect(task(id).status).toBe('working'));
    expect(projectHeadline(s(), id)).toContain('frontend is working on');
    s().stopWork(id);
    expect(n.cancelWork).toHaveBeenCalledOnce();
    finish(done({ 'result.md': 'late' }, { status: 'cancelled' }));
    await vi.waitFor(() => expect(task(id).status).toBe('waiting'));
    expect(task(id).result).toBeUndefined();
    expect(s().needsYou.some((x) => x.action === 'retry')).toBe(false);
    s().startWork(id);
    await vi.waitFor(() => expect(task(id).status).toBe('done'));
  });

  it('removing a project while an agent works leaves nothing behind', async () => {
    let finish!: (r: native.WorkResult) => void;
    n.runWork.mockImplementationOnce(() => new Promise((r) => { finish = r; }));
    const id = importApp();
    await vi.waitFor(() => expect(n.runWork).toHaveBeenCalled());
    s().removeProject(id);
    expect(n.cancelWork).toHaveBeenCalled();
    finish(done({ 'facts.json': FACTS }));
    await new Promise((r) => setTimeout(r, 10));
    expect([s().projects, s().tasks, s().needsYou, s().chats]).toEqual([[], [], [], []]);
  });

  it('an agent question goes to the user, and the answer goes into the next try', async () => {
    facts();
    n.runWork.mockResolvedValueOnce(done({}, { status: 'blocked', questions: ['Which plan?'] }));
    const id = importApp();
    await vi.waitFor(() => expect(s().needsYou.some((x) => x.action === 'reply')).toBe(true));
    n.ask.mockResolvedValueOnce({ output: { reply: 'Thanks.', addTasks: [], dropTaskIds: [], pause: false }, costUsd: 0 } as never);
    s().sendChat(id, 'dev', 'The free plan');
    await vi.waitFor(() => expect(task(id).status).toBe('done'));
    expect(n.runWork.mock.calls.at(-1)![0].brief).toContain('The user answered: The free plan');
    expect(s().chats[0].messages.some((m) => m.text === 'Thanks.')).toBe(true);
  });

  it('after a restart nothing runs by itself', () => {
    stop();
    useFactory.setState({ projects: [{ id: 'p', name: 'P', goal: '', doneWhen: [], steps: [{ departmentId: 'dev', summary: '' }], linkedProjectIds: [], attachments: [], context: [], createdAt: '', run: 'on', activity: 'x' }], tasks: [{ id: 't', projectId: 'p', departmentId: 'dev', title: 'T', assigneeId: 'frontend', status: 'working' }] });
    stop = startEngine();
    expect(n.runWork).not.toHaveBeenCalled();
    expect(task('p').status).toBe('waiting');
    expect(projectHeadline(s(), 'p')).toBe('Work is stopped.');
  });

  it('starts at most two projects at once', async () => {
    n.runWork.mockImplementation(() => new Promise(() => {}));
    importApp(); importApp(); importApp();
    await new Promise((r) => setTimeout(r, 10));
    expect(n.runWork).toHaveBeenCalledTimes(2);
  });

  it('a brief without a folder gets its tasks from the dispatcher', async () => {
    n.ask.mockResolvedValueOnce({ output: { steps: [{ departmentId: 'business', summary: 'Looks at prices.', tasks: [{ title: 'Price list', assigneeId: 'nobody' }] }] }, costUsd: 0 } as never);
    const id = s().createProject({ name: 'Pricing', goal: 'Set prices.', doneWhen: ['Done'], departmentIds: ['business'], linkedProjectIds: [], attachments: [] });
    await vi.waitFor(() => expect(s().tasks[0]?.status).toBe('done'));
    expect(task(id)).toMatchObject({ title: 'Price list', assigneeId: 'biz-lead' });
    expect(n.runWork.mock.calls[0][0].cwd).toBeNull();
  });
});

describe('content', () => {
  const files = { 'facebook.md': 'ดู 65,000 จุดที่ {URL}', 'article.en.md': art('English'), 'article.th.md': art('ไทย') };

  it('waits for approved facts', async () => {
    facts();
    const id = importApp({ tasks: [] as string[] });
    s().createContent(id, 'Topic', ['facebook']);
    await vi.waitFor(() => expect(project(id).facts?.items).toHaveLength(2));
    expect(n.runWork).toHaveBeenCalledTimes(1);
    s().stopWork(id); // approving starts the waiting topic, even when work was stopped
    n.runWork.mockResolvedValueOnce(done(files));
    s().approveFacts(id);
    await vi.waitFor(() => expect(s().content[0].parts).toHaveLength(1));
  });

  it('sends an invented number back before the lead sees it, then publishes only on approval', async () => {
    const id = await ready();
    n.runWork.mockResolvedValueOnce(done({ ...files, 'facebook.md': 'มี 99,000 จุด' })).mockResolvedValueOnce(done(files));
    const c = s().createContent(id, 'Signal maps', ['facebook', 'website']);
    await vi.waitFor(() => expect(s().needsYou.some((x) => x.action === 'content')).toBe(true));
    expect(n.runWork.mock.calls[1][0].brief).toContain('not in the facts: 99,000');
    expect(n.ask).toHaveBeenCalledTimes(1);
    expect(n.publishArticle).not.toHaveBeenCalled();

    await expect(publishToSite(c)).rejects.toThrow('public link');
    expect(s().setLink(id, 'not a link').ok).toBe(false);
    expect(s().setLink(id, 'signal.example.com').ok).toBe(true);
    n.publishArticle.mockResolvedValueOnce({ commit: 'abc1234', branch: 'main', files: ['articles/my-post.en.md'] });
    await publishToSite(c);
    const [root, slug, out] = n.publishArticle.mock.calls[0];
    expect([root, slug]).toEqual(['/home/me/app', 'my-post']);
    expect(out[0].text).toContain('text with https://signal.example.com');
    expect(out[0].text).toContain('image: a.png');
    const t = () => s().tasks.find((x) => x.contentId === c)!;
    expect(t().status).toBe('needs_you'); // facebook is still open
    s().updatePart(c, 'facebook', { state: 'skipped' });
    expect(t().status).toBe('done');
    expect(s().needsYou.some((x) => x.contentId === c)).toBe(false);
    await expect(publishToSite(c)).rejects.toThrow('no longer open');
    expect(contextFiles(s())[1][1]).toContain('Website: Signal maps');
  });

  it('asking for changes keeps parts that are already out', async () => {
    const id = await ready();
    n.runWork.mockResolvedValueOnce(done(files));
    const c = s().createContent(id, 'Topic', ['facebook', 'website']);
    await vi.waitFor(() => expect(s().needsYou.some((x) => x.action === 'content')).toBe(true));
    s().updatePart(c, 'facebook', { state: 'published' });
    n.runWork.mockResolvedValueOnce(done({ 'article.en.md': art('New'), 'article.th.md': art('ใหม่') }));
    s().requestChanges(c, 'Better title');
    await vi.waitFor(() => expect(s().content[0].parts[1].en?.title).toBe('New'));
    expect(n.runWork.mock.calls.at(-1)![0].files).toEqual(['article.en.md', 'article.th.md']);
    expect(n.runWork.mock.calls.at(-1)![0].brief).toContain('Better title');
    expect(s().content[0].parts[0]).toMatchObject({ channel: 'facebook', state: 'published', body: files['facebook.md'] });
  });

  it('a failed publish changes nothing', async () => {
    const id = await ready();
    n.runWork.mockResolvedValueOnce(done(files));
    const c = s().createContent(id, 'Topic', ['website']);
    await vi.waitFor(() => expect(s().needsYou.some((x) => x.action === 'content')).toBe(true));
    s().setLink(id, 'a.example.com');
    n.publishArticle.mockRejectedValueOnce('articles/my-post.en.md already exists');
    await expect(publishToSite(c)).rejects.toBe('articles/my-post.en.md already exists');
    expect(s().content[0].parts[0].state).toBe('draft');
  });
});

describe('chat and room', () => {
  it('the lead can change its own waiting tasks only', async () => {
    const id = await ready();
    s().stopWork(id);
    useFactory.setState((x) => ({ tasks: [...x.tasks, { id: 'w', projectId: id, departmentId: 'dev', title: 'Old', assigneeId: 'frontend', status: 'waiting' }, { id: 'm', projectId: id, departmentId: 'marketing', title: 'Other', assigneeId: 'copy', status: 'waiting' }] }));
    n.ask.mockResolvedValueOnce({ output: { reply: 'Changed.', addTasks: [{ title: 'New', assigneeId: 'copy' }], dropTaskIds: ['w', 'm'], pause: false }, costUsd: 0 } as never);
    s().sendChat(id, 'dev', 'Drop the old one');
    await vi.waitFor(() => expect(s().tasks.some((t) => t.title === 'New')).toBe(true));
    expect(s().tasks.map((t) => t.title)).toEqual(['Review the code', 'Other', 'New']);
    expect(s().tasks.at(-1)!.assigneeId).toBe('dev-lead'); // copy is not in dev
    expect(s().busy).toEqual({});
  });

  it('says so when there is no answer', async () => {
    const id = await ready();
    n.ask.mockRejectedValueOnce('no network');
    s().sendChat(id, 'dev', 'Hi');
    await vi.waitFor(() => expect(s().chats[0].messages.at(-1)?.text).toContain('No answer: no network'));
    expect(s().busy).toEqual({});
  });

  it('a room proposal keeps every item the leads did not remove, and applies', async () => {
    const id = await ready();
    n.ask.mockResolvedValueOnce({ output: {
      replies: [{ leadId: 'dev-lead', text: 'Fine.' }, { leadId: 'ghost', text: 'x' }],
      proposal: { goal: 'New goal.', doneWhen: [{ text: 'App is fast', change: 'add' }], impacts: [{ departmentId: 'dev', text: 'Measures speed.', addTasks: ['Measure'], dropTaskIds: ['nope'] }] },
    }, costUsd: 0 } as never);
    s().sendRoom(id, 'Focus on speed');
    await vi.waitFor(() => expect(s().rooms[0]?.proposals).toHaveLength(1));
    const prop = s().rooms[0].proposals[0];
    expect(prop.doneWhen).toEqual([{ text: 'Live', change: 'keep' }, { text: 'App is fast', change: 'add' }]);
    expect(prop.version).toBe(2);
    expect(project(id).goal).toBe('Compare signal.');
    s().applyProposal(id, prop.id);
    expect(project(id)).toMatchObject({ goal: 'New goal.', steps: [{ departmentId: 'dev', summary: 'Measures speed.' }] });
    expect(s().tasks.some((t) => t.title === 'Measure')).toBe(true);
  });
});

it('names models the way agent-run expects', () => {
  expect(workerModel('agy', 'gemini-4-neon', 'low')).toBe('gemini-4-neon-low');
  expect(workerModel('opencode', 'big-pickle', null)).toBe('opencode/big-pickle');
  expect(workerModel('claude', 'claude-haiku-5-5', 'high')).toBe('claude-haiku-5-5');
});
