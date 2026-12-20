import { beforeEach, describe, expect, it } from 'vitest';
import { chatOf } from './selectors';
import { useFactory } from './store';

describe('useFactory store', () => {
  beforeEach(() => {
    useFactory.getState().resetMock();
    useFactory.getState().navigate({ name: 'home' });
  });

  it('navigates between routes', () => {
    useFactory.getState().navigate({ name: 'new' });
    expect(useFactory.getState().route).toEqual({ name: 'new' });
    useFactory.getState().navigate({ name: 'project', projectId: 'papertrade-v2' });
    expect(useFactory.getState().route).toEqual({ name: 'project', projectId: 'papertrade-v2' });
  });

  it('suggestDepartments matches keywords in business, dev, marketing order', () => {
    const res = useFactory.getState().suggestDepartments({
      name: 'Build a landing page and run ads',
      goal: '',
      doneWhen: [],
    });
    expect(res.map((s) => s.departmentId)).toEqual(['dev', 'marketing']);

    const fallback = useFactory.getState().suggestDepartments({
      name: 'Something completely unrelated',
      goal: 'Just do it',
      doneWhen: [],
    });
    expect(fallback).toHaveLength(1);
    expect(fallback[0].departmentId).toBe('dev');

    const all = useFactory.getState().suggestDepartments({
      name: 'Pricing plan',
      goal: 'Build a site',
      doneWhen: ['Launch campaign'],
    });
    expect(all.map((s) => s.departmentId)).toEqual(['business', 'dev', 'marketing']);
  });

  it('createProject adds a project with steps in given order and navigable id', () => {
    const id = useFactory.getState().createProject({
      name: 'New Launch',
      goal: 'Ship a new product.',
      doneWhen: ['Page live', 'Ads running'],
      departmentIds: ['marketing', 'dev'],
      linkedProjectIds: ['papertrade-v1'],
      attachments: ['brief.pdf'],
    });

    const state = useFactory.getState();
    const project = state.projects.find((p) => p.id === id);
    expect(project).toBeDefined();
    expect(project?.steps.map((s) => s.departmentId)).toEqual(['marketing', 'dev']);
    expect(project?.doneWhen).toHaveLength(2);

    const projectTasks = state.tasks.filter((t) => t.projectId === id);
    expect(projectTasks.length).toBeGreaterThanOrEqual(2);
    expect(projectTasks[0].departmentId).toBe('marketing');
    expect(projectTasks[0].status).toBe('working');
    expect(projectTasks.slice(1).every((t) => t.status === 'waiting')).toBe(true);

    expect(chatOf(state, id, 'marketing').messages).toHaveLength(1);
    expect(chatOf(state, id, 'dev').messages).toHaveLength(1);

    state.navigate({ name: 'project', projectId: id });
    expect(useFactory.getState().route).toEqual({ name: 'project', projectId: id });
  });

  it('sendChat appends 2 messages and ignores blank text', () => {
    const before = chatOf(useFactory.getState(), 'papertrade-v2', 'dev').messages.length;
    useFactory.getState().sendChat('papertrade-v2', 'dev', '   ');
    expect(chatOf(useFactory.getState(), 'papertrade-v2', 'dev').messages.length).toBe(before);

    useFactory.getState().sendChat('papertrade-v2', 'dev', 'Please add dark mode.');
    const afterMsgs = chatOf(useFactory.getState(), 'papertrade-v2', 'dev').messages;
    expect(afterMsgs.length).toBe(before + 2);
    expect(afterMsgs[afterMsgs.length - 2].from).toBe('you');
    expect(afterMsgs[afterMsgs.length - 2].text).toBe('Please add dark mode.');
    expect(afterMsgs[afterMsgs.length - 1].from).toBe('lead');
  });

  it('updateAgent switching to opencode sets effort null and never changes departmentId/role', () => {
    useFactory.getState().updateAgent('dev-lead', {
      provider: 'opencode',
      model: 'deepseek-v4.1-flash',
      // Runtime safety check for forbidden fields
      ...({ departmentId: 'marketing', role: 'employee' } as Record<string, unknown>),
    });

    const updated = useFactory.getState().agents.find((a) => a.id === 'dev-lead')!;
    expect(updated.provider).toBe('opencode');
    expect(updated.effort).toBeNull();
    expect(updated.departmentId).toBe('dev');
    expect(updated.role).toBe('leader');

    // Switching back from opencode to agy resets effort to a supported value
    useFactory.getState().updateAgent('dev-lead', {
      provider: 'agy',
      model: 'gemini-4-neon',
      effort: 'xhigh',
    });
    const back = useFactory.getState().agents.find((a) => a.id === 'dev-lead')!;
    expect(back.provider).toBe('agy');
    expect(back.effort).toBe('medium');
  });

  it('addProjectContext refuses an agent from a department not in the project and accepts one that is', () => {
    // freelance-pricing only has 'business'
    const denied = useFactory.getState().addProjectContext('freelance-pricing', 'notes/dev.md', 'dev-lead');
    expect(denied.ok).toBe(false);

    const allowed = useFactory.getState().addProjectContext('freelance-pricing', 'notes/pricing.md', 'analyst');
    expect(allowed.ok).toBe(true);

    const project = useFactory.getState().projects.find((p) => p.id === 'freelance-pricing')!;
    expect(project.context.some((c) => c.title === 'notes/pricing.md' && c.author === 'analyst')).toBe(true);
  });

  it('resolveNeedsYou removes the item and marks the waiting task as working', () => {
    expect(useFactory.getState().needsYou.some((n) => n.id === 'ny-pt2-ads')).toBe(true);
    useFactory.getState().resolveNeedsYou('ny-pt2-ads');

    const state = useFactory.getState();
    expect(state.needsYou.some((n) => n.id === 'ny-pt2-ads')).toBe(false);
    const adsTask = state.tasks.find((t) => t.id === 't-pt2-9')!;
    expect(adsTask.status).toBe('working');
  });
});

describe('importProject', () => {
  beforeEach(() => useFactory.getState().resetMock());

  it('creates a read-only imported project from the reviewed plan', () => {
    const id = useFactory.getState().importProject({
      name: 'The Iterator Project',
      goal: 'A learning site.',
      doneWhen: ['Site builds', ' '],
      steps: [
        { departmentId: 'dev', summary: 'Fix the build.', tasks: [{ title: 'Run the build', assigneeId: 'frontend' }, { title: 'Write tests', assigneeId: 'copy' }] },
        { departmentId: 'marketing', summary: 'Post the article.', tasks: [{ title: 'Write the post', assigneeId: 'copy' }] },
        { departmentId: 'nope', summary: 'x', tasks: [{ title: 'y', assigneeId: 'z' }] },
      ],
      files: [
        { departmentId: 'marketing', title: 'IteratorProject/cover.png', path: '/home/u/Pictures/IteratorProject/cover.png' },
        { departmentId: 'business', title: 'x.md', path: '/x.md' },
      ],
      source: { folders: [{ path: '/home/u/Projects/iterator-project', role: 'main' }], dispatcher: { model: 'claude-sonnet-5-5', effort: 'medium' } },
    });
    const s = useFactory.getState();
    const p = s.projects.find((x) => x.id === id)!;
    expect(p.steps.map((x) => x.departmentId)).toEqual(['dev', 'marketing']);
    expect(p.doneWhen).toHaveLength(1);
    expect(p.source?.readOnly).toBe(true);
    expect(p.context).toHaveLength(1);
    expect(p.context[0]).toMatchObject({ departmentId: 'marketing', author: 'mkt-lead' });
    const tasks = s.tasks.filter((t) => t.projectId === id);
    expect(tasks.map((t) => [t.assigneeId, t.status])).toEqual([
      ['frontend', 'working'], ['dev-lead', 'waiting'], ['copy', 'waiting'],
    ]);
    expect(s.chats.filter((c) => c.projectId === id)).toHaveLength(2);
  });
});
