// Store contract. Owned by the lead. T2 implements it in store.ts; screens use only this API.
import type {
  Agent, DataRequest, Department, LeadChat, NeedsYou, Project, Route, Task,
} from '../types';

export interface NewProjectInput {
  name: string;
  goal: string;
  doneWhen: string[];          // one checkable item each, non-empty strings
  departmentIds: string[];     // in order; becomes project.steps
  linkedProjectIds: string[];
  attachments: string[];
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
}

export interface FactoryState extends FactoryData {
  route: Route;
  navigate(route: Route): void;

  /** Mock dispatcher: keyword rules over name + goal + doneWhen. Always returns at least one department. */
  suggestDepartments(brief: { name: string; goal: string; doneWhen: string[] }): DepartmentSuggestion[];
  /** Creates the project, one step per department, 1–2 'waiting' tasks per step (first step's first task 'working'),
   *  an opening lead message in each department's chat. Returns the new project id. */
  createProject(input: NewProjectInput): string;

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

  /** Restore the mock data. */
  resetMock(): void;
}
