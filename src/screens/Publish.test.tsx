// The pages where the user decides: facts, drafts and results.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copyText } from '../native/clipboard';
import { forceLive } from '../native/live';
import * as native from '../native/work';
import { START_DATA } from '../store/defaults';
import { useFactory } from '../store/store';
import type { ContentPart, Project } from '../types';
import Content from './Content';
import Draft from './Draft';
import Facts from './Facts';
import Home from './Home';
import ProjectScreen from './Project';
import TaskResult from './TaskResult';

vi.mock('../native/clipboard', () => ({ copyText: vi.fn(async () => {}) }));
vi.mock('../native/work', async (orig) => ({
  ...(await orig<typeof import('../native/work')>()),
  siteInfo: vi.fn(async () => ({ isSite: true, branch: 'main', remote: null, ahead: 1, image: 'a.png', slugs: [] })),
  publishArticle: vi.fn(async () => ({ commit: 'abc1234', branch: 'main', files: [] })), saveState: vi.fn(async () => {}),
}));

const s = () => useFactory.getState();
const art = (t: string) => ({ title: t, description: 'd', tags: ['a'], body: 'See {URL}' });
const parts: ContentPart[] = [
  { channel: 'facebook', body: 'เทียบ 65,000 จุด {URL}', state: 'draft' },
  { channel: 'website', body: '', slug: 'my-post', en: art('English'), th: art('ไทย'), state: 'draft' },
];
const project: Project = {
  id: 'p', name: 'Signal', goal: 'Compare signal.', doneWhen: [{ id: 'd', text: 'Live', done: false }], steps: [{ departmentId: 'marketing', summary: 'Posts.' }],
  linkedProjectIds: [], attachments: [], context: [], createdAt: '', run: 'off', link: 'https://signal.example.com', site: true,
  source: { kind: 'folders', readOnly: true, folders: [{ path: '/home/me/app', role: 'main' }], dispatcher: { model: 'claude-sonnet-5-5', effort: 'medium' }, importedAt: '2026-12-22T00:00:00Z' },
  facts: { status: 'approved', updatedAt: 'x', items: [{ id: 'f', section: 'numbers', text: '65,000 sites', source: 'app/a.md', use: true }, { id: 'g', section: 'numbers', text: '900 users', source: 'app/a.md', use: false, problem: '900 is not in the source' }] },
};
beforeEach(() => {
  forceLive(true);
  vi.clearAllMocks();
  useFactory.setState({
    ...structuredClone(START_DATA), busy: {}, projects: [structuredClone(project)],
    content: [{ id: 'c', projectId: 'p', taskId: 't', topic: 'Signal maps', channels: ['facebook', 'website'], parts: structuredClone(parts), createdAt: '2026-12-22', review: 'Reads well.' }],
    tasks: [{ id: 't', projectId: 'p', departmentId: 'marketing', title: 'Write: Signal maps', assigneeId: 'copy', status: 'needs_you', contentId: 'c' }],
    needsYou: [{ id: 'n', projectId: 'p', departmentId: 'marketing', agentId: 'mkt-lead', text: 'The draft is ready.', action: 'content', taskId: 't', contentId: 'c' }],
    route: { name: 'draft', projectId: 'p', contentId: 'c' },
  });
});
afterEach(() => { cleanup(); forceLive(null); });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('Draft', () => {
  it('copies the post with the real link, and commits the article', async () => {
    render(<Draft />);
    click('Approve and copy');
    await waitFor(() => expect(s().content[0].parts[0].state).toBe('published'));
    expect(copyText).toHaveBeenCalledWith('เทียบ 65,000 จุด https://signal.example.com');
    expect(native.publishArticle).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Approve and commit' })).toBeEnabled());
    click('Approve and commit');
    await screen.findByText(/Committed abc1234.*git -C \/home\/me\/app push \(1 commit not pushed\)/);
    expect(s().needsYou).toEqual([]);
    expect(s().tasks[0].status).toBe('done');
  });

  it('warns about a number the user typed that is not in the facts, but lets the user decide', () => {
    render(<Draft />);
    fireEvent.change(screen.getByLabelText('Facebook text'), { target: { value: 'เทียบ 99,000 จุด' } });
    expect(screen.getByText(/Not in the project facts: 99,000/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve and copy' })).toBeEnabled();
  });

  it('needs the public link before anything goes out', () => {
    s().setLink('p', '');
    render(<Draft />);
    expect(screen.getByRole('button', { name: 'Approve and copy' })).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('https://…'), { target: { value: 'signal.example.com' } });
    click('Save link');
    expect(s().projects[0].link).toBe('https://signal.example.com');
    expect(screen.getByRole('button', { name: 'Approve and copy' })).toBeEnabled();
  });

  it('shows the reason when the commit fails', async () => {
    vi.mocked(native.publishArticle).mockRejectedValueOnce('articles/my-post.en.md already exists');
    render(<Draft />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Approve and commit' })).toBeEnabled());
    click('Approve and commit');
    expect(await screen.findByText(/already exists/)).toBeInTheDocument();
    expect(s().content[0].parts[1].state).toBe('draft');
  });

  it('is locked while the agent rewrites it', () => {
    render(<Draft />);
    fireEvent.change(screen.getByPlaceholderText('Tell the writer what to change'), { target: { value: 'Shorter' } });
    click('Ask for changes');
    expect(screen.getByLabelText('Facebook text')).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Approve/ })).toBeNull();
    expect(s().tasks[0]).toMatchObject({ status: 'waiting', notes: ['The user read the draft and asks: Shorter'] });
  });
});

describe('Facts', () => {
  beforeEach(() => { s().navigate({ name: 'facts', projectId: 'p' }); });
  it('shows why a fact failed, and an edited fact is the user\'s own', () => {
    render(<Facts />);
    expect(screen.getByText(/900 is not in the source/)).toBeInTheDocument();
    click('Edit: 900 users');
    fireEvent.change(screen.getByLabelText('Fact'), { target: { value: '12 users' } });
    click('Save');
    expect(s().projects[0].facts!.items[1]).toMatchObject({ text: '12 users', source: 'you', use: true });
    expect(s().projects[0].facts!.status).toBe('approved'); // the user's own edit needs no second approval
  });
});

describe('Home, Project, Content and Task', () => {
  it('Home leads to the draft', () => {
    render(<Home />);
    click('Read draft');
    expect(s().route).toEqual({ name: 'draft', projectId: 'p', contentId: 'c' });
  });
  it('the project page can start work, tick an item and remove the project in two steps', () => {
    s().navigate({ name: 'project', projectId: 'p' });
    render(<ProjectScreen />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Live' }));
    expect(s().projects[0].doneWhen[0].done).toBe(true);
    click('Project settings');
    click('Remove from the factory…');
    expect(s().projects).toHaveLength(1);
    click('Remove project');
    expect(s().projects).toHaveLength(0);
    expect(s().route).toEqual({ name: 'home' });
  });
  it('a topic starts a draft', () => {
    s().navigate({ name: 'content', projectId: 'p' });
    render(<Content />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'New topic' } });
    click('Write it');
    expect(s().content.map((c) => c.topic)).toContain('New topic');
    expect(s().projects[0].run).toBe('on');
  });
  it('a result can be accepted by hand', () => {
    useFactory.setState({ content: [], tasks: [{ id: 't', projectId: 'p', departmentId: 'marketing', title: 'Plan', assigneeId: 'copy', status: 'needs_you', result: { text: 'the plan', summary: 'A plan.', review: '', at: '2026-12-22T00:00:00Z', model: 'm', seconds: 3 } }],
      needsYou: [{ id: 'n', projectId: 'p', departmentId: 'marketing', agentId: 'mkt-lead', text: 'Not happy.', action: 'review', taskId: 't' }], route: { name: 'task', projectId: 'p', taskId: 't' } });
    render(<TaskResult />);
    expect(screen.getByText('the plan')).toBeInTheDocument();
    click('Accept it as it is');
    expect(s().tasks[0].status).toBe('done');
    expect(s().needsYou).toEqual([]);
  });
});
