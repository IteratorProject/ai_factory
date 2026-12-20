// Store contract. Owned by the lead. T2 implements it in store.ts; screens use only this API.
import type {
  Agent, DataRequest, Department, LeadChat, NeedsYou, Project, ProjectRoom, ProjectSource, Route, Task,
} from '../types';

export interface NewProjectInput {
  name: string;
  goal: string;
  doneWhen: string[];          // one checkable item each, non-empty strings
  departmentIds: string[];     // in order; becomes project.steps
  linkedProjectIds: string[];
  attachments: string[];
}

/** A project imported from local folders, after the user reviewed the dispatcher's plan. */
export interface ImportProjectInput {
  name: string;
  goal: string;
  doneWhen: string[];
  steps: { departmentId: string; summary: string; tasks: { title: string; assigneeId: string }[] }[]; // in order
  files: { departmentId: string; title: string; path: string }[];  // title "folder/rel/path", path absolute
  source: Omit<ProjectSource, 'kind' | 'readOnly' | 'importedAt'>;
}

export interface DepartmentSuggestion { departmentId: string; reason: string }

export type WriteResult = { ok: true } | { ok: false; reason: string };

export interface FactoryData {
  projects: Project[];
  departments: Department[];
  agents: Agent[];
  tasks: Task[];
  needsYou: NeedsYou[];
  chats: LeadChat[];
  dataRequests: DataRequest[];
  rooms: ProjectRoom[];          // projects without an entry have an empty room (see roomOf)
}

export interface FactoryState extends FactoryData {
  route: Route;
  navigate(route: Route): void;

  /** Mock dispatcher: keyword rules over name + goal + doneWhen. Always returns at least one department. */
  suggestDepartments(brief: { name: string; goal: string; doneWhen: string[] }): DepartmentSuggestion[];
  /** Creates the project, one step per department, 1–2 'waiting' tasks per step (first step's first task 'working'),
   *  an opening lead message in each department's chat. Returns the new project id. */
  createProject(input: NewProjectInput): string;

  /** Creates an imported project: steps and tasks from the plan (an assignee outside the department becomes its lead;
   *  unknown departments and empty steps are dropped), files as project context with author = that department's lead,
   *  source.readOnly = true, the first task 'working', an opening lead message per step. Returns the new project id. */
  importProject(input: ImportProjectInput): string;

  /** Appends the user's message and a mock reply from that department's lead. Ignores blank text. */
  sendChat(projectId: string, departmentId: string, text: string): void;

  /** Patch an agent. Enforces: departmentId and role never change; effort is null when the provider has no efforts,
   *  and is reset to a supported value when the provider changes. */
  updateAgent(agentId: string, patch: Partial<Omit<Agent, 'id' | 'departmentId' | 'role'>>): void;

  /** Removes the item and marks the task that waited on it as 'working'. */
  resolveNeedsYou(id: string): void;

  /** Write to a project's context. Allowed only for agents of that project
   *  (agent.departmentId is one of project.steps). Anyone else gets { ok: false }. */
  addProjectContext(projectId: string, title: string, byAgentId: string): WriteResult;

  /** Project room. Appends the user's message; then only the affected leads reply (leads @mentioned by name, else
   *  leads whose department the text is about, else the first step's lead). If the text asks for a change of
   *  direction (want / change / instead / focus / pivot / direction / goal / should / stop), or askProposal is true,
   *  the leads post a DirectionProposal (one open proposal at most; a new one replaces the open one). */
  sendRoom(projectId: string, text: string, opts?: { askProposal?: boolean }): void;

  /** Apply an open proposal: project goal + done-when change (kept items keep their done flag), each impact's
   *  addTasks become 'waiting' tasks and dropTaskIds are removed, step summaries become the impact text,
   *  a DirectionVersion is added, each affected lead's LeadChat gets a lead message about it, and the room gets a
   *  system message. */
  applyProposal(projectId: string, proposalId: string): void;

  /** Close an open proposal without changes (status 'kept'), with a system message. */
  keepDirection(projectId: string, proposalId: string): void;

  /** Restore the mock data. */
  resetMock(): void;
}
