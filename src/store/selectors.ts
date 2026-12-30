import type { Agent, DataRequest, DirectionProposal, LeadChat, Progress, ProjectRoom, ProjectState, Task, TaskStatus } from '../types';
import { emptyRoom } from './room';
import type { FactoryData } from './api';

function computeProgress(tasks: Task[]): Progress {
  let done = 0;
  let working = 0;
  let needsYou = 0;
  let waiting = 0;
  for (const t of tasks) {
    if (t.status === 'done') done++;
    else if (t.status === 'working') working++;
    else if (t.status === 'needs_you') needsYou++;
    else waiting++;
  }
  const total = tasks.length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return { done, working, needsYou, waiting, total, pct };
}

export function projectProgress(d: FactoryData, projectId: string): Progress {
  return computeProgress(d.tasks.filter((t) => t.projectId === projectId));
}

export function departmentProgress(d: FactoryData, projectId: string, departmentId: string): Progress {
  return computeProgress(d.tasks.filter((t) => t.projectId === projectId && t.departmentId === departmentId));
}

export function stepState(d: FactoryData, projectId: string, departmentId: string): TaskStatus {
  const tasks = d.tasks.filter((t) => t.projectId === projectId && t.departmentId === departmentId);
  if (tasks.some((t) => t.status === 'needs_you')) return 'needs_you';
  if (tasks.length > 0 && tasks.every((t) => t.status === 'done')) return 'done';
  if (tasks.some((t) => t.status === 'working' || t.status === 'done')) return 'working';
  return 'waiting';
}

export function projectState(d: FactoryData, projectId: string): ProjectState {
  const project = d.projects.find((p) => p.id === projectId);
  const tasks = d.tasks.filter((t) => t.projectId === projectId);
  const hasBlockingNeedsYou = d.needsYou.some(
    (n) => n.projectId === projectId && n.action !== 'review',
  );
  if (hasBlockingNeedsYou || tasks.some((t) => t.status === 'needs_you')) {
    return 'needs_you';
  }
  const allTasksDone = tasks.length > 0 && tasks.every((t) => t.status === 'done');
  if (allTasksDone) {
    const allDoneWhen = project ? project.doneWhen.every((dw) => dw.done) : true;
    return allDoneWhen ? 'done' : 'review';
  }
  if (!tasks.some((t) => t.status === 'working' || t.status === 'done')) {
    return 'planning';
  }
  return 'working';
}

export function projectHeadline(d: FactoryData, projectId: string): string {
  const project = d.projects.find((p) => p.id === projectId);
  if (!project) return '';
  if (project.run) {
    if (project.activity) return project.activity;
    const asks = d.needsYou.filter((n) => n.projectId === projectId).length;
    if (asks) return asks === 1 ? 'One thing is waiting for you.' : `${asks} things are waiting for you.`;
    if (project.run === 'off' && (project.needsPlan || (project.source && !project.facts?.updatedAt) || d.tasks.some((t) => t.projectId === projectId && t.status !== 'done')))
      return 'Work is stopped.';
  }

  const parts: string[] = [];
  const waitingDepts: string[] = [];

  for (const step of project.steps) {
    const st = stepState(d, projectId, step.departmentId);
    const dept = d.departments.find((x) => x.id === step.departmentId);
    const deptLabel = dept ? dept.name.charAt(0) + dept.name.slice(1).toLowerCase() : step.departmentId;
    if (st === 'working' && step.summary.trim()) {
      parts.push(step.summary.trim());
    } else if (st === 'needs_you') {
      waitingDepts.push(deptLabel);
    }
  }

  for (const name of waitingDepts) {
    parts.push(`${name} is waiting for you.`);
  }

  if (parts.length > 0) {
    return parts.join(' ');
  }

  const state = projectState(d, projectId);
  if (state === 'review') {
    return 'All tasks are done. Waiting for your review.';
  }
  if (state === 'done') {
    return 'All tasks are done.';
  }
  const firstSummary = project.steps.find((s) => s.summary.trim())?.summary.trim();
  return firstSummary ?? 'Planning is underway.';
}

export function leadOf(d: FactoryData, departmentId: string): Agent {
  const dept = d.departments.find((x) => x.id === departmentId);
  const lead = dept
    ? d.agents.find((a) => a.id === dept.leaderId)
    : d.agents.find((a) => a.departmentId === departmentId && a.role === 'leader');
  if (!lead) {
    throw new Error(`No leader found for department "${departmentId}"`);
  }
  return lead;
}

export function projectLeads(d: FactoryData, projectId: string): Agent[] {
  const project = d.projects.find((p) => p.id === projectId);
  if (!project) return [];
  return project.steps.map((step) => leadOf(d, step.departmentId));
}

export function chatOf(d: FactoryData, projectId: string, departmentId: string): LeadChat {
  return (
    d.chats.find((c) => c.projectId === projectId && c.departmentId === departmentId) ?? {
      projectId,
      departmentId,
      messages: [],
    }
  );
}

export function dataRequestsFor(d: FactoryData, projectId: string): DataRequest[] {
  return d.dataRequests.filter((r) => r.fromProjectId === projectId);
}

/** The project's room; an empty room (v1 = the project's goal and done-when) when none is stored. */
export function roomOf(d: FactoryData, projectId: string): ProjectRoom {
  return d.rooms.find((r) => r.projectId === projectId) ?? emptyRoom(d, projectId);
}

/** The open direction proposal of a project, if any. */
export function openProposal(d: FactoryData, projectId: string): DirectionProposal | undefined {
  return roomOf(d, projectId).proposals.find((p) => p.status === 'open');
}

export { affectedLeads, roomLeads } from './room';
