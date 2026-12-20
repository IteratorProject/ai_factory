import { beforeEach, describe, expect, it } from 'vitest';
import { useFactory } from './store';
import { affectedLeads, openProposal, roomOf } from './selectors';

const st = () => useFactory.getState();

describe('project room', () => {
  beforeEach(() => st().resetMock());

  it('a project without a stored room starts at v1 from its goal', () => {
    const r = roomOf(st(), 'freelance-pricing');
    expect(r.history).toHaveLength(1);
    expect(r.history[0].goal).toBe(st().projects.find((p) => p.id === 'freelance-pricing')!.goal);
    expect(r.messages).toEqual([]);
  });

  it('only affected leads reply; @mention picks one lead', () => {
    expect(affectedLeads(st(), 'papertrade-v2', 'Is the checkout page working?').map((a) => a.id)).toEqual(['dev-lead']);
    expect(affectedLeads(st(), 'papertrade-v2', '@mkt-lead what do you think?').map((a) => a.id)).toEqual(['mkt-lead']);
    expect(affectedLeads(st(), 'papertrade-v2', 'hello').map((a) => a.id)).toEqual(['biz-lead']);
  });

  it('a plain question gets replies but no proposal', () => {
    st().sendRoom('freelance-pricing', 'How is the pricing research going?');
    const r = roomOf(st(), 'freelance-pricing');
    expect(r.messages.map((m) => m.from)).toEqual(['you', 'biz-lead']);
    expect(openProposal(st(), 'freelance-pricing')).toBeUndefined();
  });

  it('asking for a change makes one open proposal, replacing the old one', () => {
    st().sendRoom('papertrade-v2', 'I want to focus on the app instead of ads');
    const r = roomOf(st(), 'papertrade-v2');
    expect(r.proposals.filter((p) => p.status === 'open')).toHaveLength(1);
    expect(r.proposals.find((p) => p.id === 'prop-1')!.status).toBe('kept');
    expect(openProposal(st(), 'papertrade-v2')!.version).toBe(2);
  });

  it('applying a proposal changes goal, done-when, tasks, chats and history', () => {
    const before = st().tasks.length;
    st().applyProposal('papertrade-v2', 'prop-1');
    const s = st();
    const p = s.projects.find((x) => x.id === 'papertrade-v2')!;
    expect(p.goal).toContain('small trading clubs');
    expect(p.doneWhen.map((x) => [x.text, x.done])).toEqual([
      ['Pricing tiers approved and shared with Dev and Marketing', true],
      ['Landing page and waitlist API live with passing tests', false],
      ['20 trading clubs contacted and 5 on a Team trial', false],
    ]);
    expect(s.tasks.some((t) => t.id === 't-pt2-10')).toBe(false);
    expect(s.tasks.length).toBe(before - 1 + 4);
    expect(roomOf(s, 'papertrade-v2').history.map((h) => h.version)).toEqual([1, 2]);
    expect(openProposal(s, 'papertrade-v2')).toBeUndefined();
    const devChat = s.chats.find((c) => c.projectId === 'papertrade-v2' && c.departmentId === 'dev')!;
    expect(devChat.messages.at(-1)!.text).toContain('Direction v2 is applied');
  });

  it('keeping the direction changes nothing but closes the proposal', () => {
    const goal = st().projects.find((x) => x.id === 'papertrade-v2')!.goal;
    st().keepDirection('papertrade-v2', 'prop-1');
    expect(st().projects.find((x) => x.id === 'papertrade-v2')!.goal).toBe(goal);
    expect(openProposal(st(), 'papertrade-v2')).toBeUndefined();
    expect(roomOf(st(), 'papertrade-v2').messages.at(-1)!.text).toBe('You kept direction v1.');
  });

  it('askProposal makes a proposal for every lead even without direction words', () => {
    st().sendRoom('papertrade-v1', 'Let us review this', { askProposal: true });
    const prop = openProposal(st(), 'papertrade-v1')!;
    expect(prop.impacts.map((i) => i.departmentId)).toEqual(['dev', 'marketing']);
  });
});
