import { describe, expect, it } from 'vitest';
import { MOCK_DATA } from './mock';
import {
  chatOf,
  dataRequestsFor,
  departmentProgress,
  leadOf,
  projectHeadline,
  projectLeads,
  projectProgress,
  projectState,
  stepState,
} from './selectors';

describe('selectors', () => {
  it('computes projectProgress for papertrade-v2', () => {
    expect(projectProgress(MOCK_DATA, 'papertrade-v2')).toEqual({
      done: 4,
      working: 3,
      needsYou: 1,
      waiting: 2,
      total: 10,
      pct: 40,
    });
  });

  it('returns 0 pct when project has no tasks', () => {
    expect(projectProgress(MOCK_DATA, 'does-not-exist')).toEqual({
      done: 0,
      working: 0,
      needsYou: 0,
      waiting: 0,
      total: 0,
      pct: 0,
    });
  });

  it('computes departmentProgress for papertrade-v2 steps', () => {
    expect(departmentProgress(MOCK_DATA, 'papertrade-v2', 'business')).toEqual({
      done: 3,
      working: 0,
      needsYou: 0,
      waiting: 0,
      total: 3,
      pct: 100,
    });
    expect(departmentProgress(MOCK_DATA, 'papertrade-v2', 'dev')).toEqual({
      done: 1,
      working: 2,
      needsYou: 0,
      waiting: 1,
      total: 4,
      pct: 25,
    });
    expect(departmentProgress(MOCK_DATA, 'papertrade-v2', 'marketing')).toEqual({
      done: 0,
      working: 1,
      needsYou: 1,
      waiting: 1,
      total: 3,
      pct: 0,
    });
  });

  it('computes stepState values for papertrade-v2', () => {
    expect(stepState(MOCK_DATA, 'papertrade-v2', 'business')).toBe('done');
    expect(stepState(MOCK_DATA, 'papertrade-v2', 'dev')).toBe('working');
    expect(stepState(MOCK_DATA, 'papertrade-v2', 'marketing')).toBe('needs_you');
  });

  it('computes projectState for all 4 projects', () => {
    expect(projectState(MOCK_DATA, 'papertrade-v2')).toBe('needs_you');
    expect(projectState(MOCK_DATA, 'turbo-tails')).toBe('review');
    expect(projectState(MOCK_DATA, 'freelance-pricing')).toBe('planning');
    expect(projectState(MOCK_DATA, 'papertrade-v1')).toBe('done');
  });

  it('builds projectHeadline for papertrade-v2', () => {
    const headline = projectHeadline(MOCK_DATA, 'papertrade-v2');
    expect(headline).toContain('Building the landing page and the waitlist form.');
    expect(headline).toContain('Marketing is waiting for you.');
  });

  it('returns leadOf and projectLeads in step order', () => {
    expect(leadOf(MOCK_DATA, 'dev').id).toBe('dev-lead');
    expect(projectLeads(MOCK_DATA, 'papertrade-v2').map((a) => a.id)).toEqual([
      'biz-lead',
      'dev-lead',
      'mkt-lead',
    ]);
  });

  it('returns empty chat when none exists', () => {
    expect(chatOf(MOCK_DATA, 'papertrade-v1', 'dev')).toEqual({
      projectId: 'papertrade-v1',
      departmentId: 'dev',
      messages: [],
    });
  });

  it('returns dataRequestsFor papertrade-v2', () => {
    const reqs = dataRequestsFor(MOCK_DATA, 'papertrade-v2');
    expect(reqs).toHaveLength(3);
    expect(reqs.map((r) => r.requestedBy)).toEqual(['dev-lead', 'analyst', 'mkt-lead']);
    expect(reqs.map((r) => r.status)).toEqual(['shared', 'shared', 'waiting']);
  });
});
