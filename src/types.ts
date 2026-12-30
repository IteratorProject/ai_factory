// Domain types. Owned by the lead: workers code against these and do not change them.

export type Provider = 'claude' | 'agy' | 'opencode';
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type Role = 'leader' | 'employee';
export type AgentStatus = 'idle' | 'planning' | 'running' | 'reviewing' | 'blocked' | 'done';

export interface AgentAccess {
  readContext: boolean;   // read the department's shared context
  writeContext: boolean;  // write the department's shared context
  editFiles: boolean;     // edit files in the project folder
}

export interface Agent {
  id: string;              // e.g. 'dev-lead'
  name: string;            // shown in the UI, e.g. 'dev-lead', 'frontend'
  departmentId: string;    // exactly one department
  role: Role;              // exactly one role
  provider: Provider;
  model: string;           // a ModelOption.id
  effort: Effort | null;   // null when the provider has no effort setting (opencode)
  access: AgentAccess;
  instructions: string;
  rolePreset: string | null; // a RolePreset.id, or null when custom
  status: AgentStatus;
}

export interface ContextItem {
  id: string;
  title: string;     // file path, e.g. 'context/pricing-tiers.md'
  author: string;    // agent name or 'you'
  updatedAt: string; // ISO date
  departmentId?: string; // set for project files that belong to one department (e.g. Marketing images)
  path?: string;         // absolute path when the item is a real file on disk (imported projects)
  text?: string;         // the note itself, for notes you write in a department's shared context
}

export interface Department {
  id: string;        // 'business' | 'marketing' | 'dev' for now
  name: string;      // 'BUSINESS'
  short: string;     // 'BIZ'
  leaderId: string;
  employeeIds: string[];
  context: ContextItem[];
  defaults: { provider: Provider; model: string; effort: Effort | null };
}

export type TaskStatus = 'waiting' | 'working' | 'needs_you' | 'done';

export interface Task {
  id: string;
  projectId: string;
  departmentId: string;
  title: string;
  assigneeId: string;  // Agent.id
  status: TaskStatus;
  contentId?: string;  // set when the task writes a ContentPiece
  notes?: string[];    // extra instructions for the next try: your answers, the lead's review
  result?: TaskResult; // what the agent delivered
}

export interface TaskResult { text: string; summary: string; review: string; at: string; model: string; seconds: number }

/** One checked statement about a project. Agents may only publish what is in the facts with use = true. */
export interface Fact {
  id: string;
  section: FactSection;
  text: string;
  source: string;      // "<folder>/<file>" it was read from, or 'you'
  problem?: string;    // why the check failed, e.g. '65k is not in the source'
  use: boolean;
}
export type FactSection = 'what' | 'status' | 'numbers' | 'links' | 'limits';
export interface ProjectFacts { items: Fact[]; status: 'draft' | 'approved'; updatedAt: string } // updatedAt '' = an agent has to read the folder

export type Channel = 'facebook' | 'linkedin' | 'website';
export interface Article { title: string; description: string; tags: string[]; body: string }
/** What one channel gets. facebook and linkedin use body; website uses slug + en + th. */
export interface ContentPart {
  channel: Channel;
  body: string;
  slug?: string;
  en?: Article;
  th?: Article;
  state: 'draft' | 'published' | 'skipped';
  publishedAt?: string;
  commit?: string;     // website: the commit that added the article
  files?: string[];
}
/** One topic written for one or more channels. Nothing leaves the factory until the user approves a part. */
export interface ContentPiece {
  id: string;
  projectId: string;
  taskId: string;
  topic: string;
  channels: Channel[];
  parts: ContentPart[];  // empty until the first draft is ready
  review: string;        // the lead's note about the draft
  createdAt: string;
}

export interface DoneWhenItem { id: string; text: string; done: boolean }

/** One department's part of a project, in order. */
export interface ProjectStep { departmentId: string; summary: string }

export interface Project {
  id: string;
  name: string;
  goal: string;
  doneWhen: DoneWhenItem[];
  steps: ProjectStep[];          // departments in order
  linkedProjectIds: string[];    // projects whose data this one may read
  attachments: string[];         // file names
  context: ContextItem[];        // project files; only this project's agents may write
  createdAt: string;             // ISO date
  source?: ProjectSource;        // set when the project was imported from local folders
  // Real work (desktop app). All of these are unset on mock projects.
  run?: 'on' | 'off';            // on = agents may work on it
  activity?: string;             // what is happening right now, one sentence
  needsPlan?: boolean;           // the dispatcher still has to write the tasks
  facts?: ProjectFacts;
  link?: string;                 // public address; replaces {URL} in drafts
  site?: boolean;                // main folder is a website that takes articles (articles/*.en.md + *.th.md)
  spentUsd?: number;             // Claude cost at list price
}

/** Where an imported project lives on disk. Agents only read it. The app itself adds an approved article (Project.site). */
export interface ProjectSource {
  kind: 'folders';
  folders: { path: string; role: 'main' | 'assets' }[]; // first is the main (code) folder
  readOnly: true;
  git?: { remote?: string; branch?: string };
  dispatcher: { model: string; effort: string };     // who wrote the plan
  importedAt: string;
}

export type NeedsYouAction = 'upload' | 'reply' | 'review'
  | 'retry'      // a task failed: try again
  | 'facts'      // check the project facts
  | 'content';   // a draft waits for your approval

/** Something an agent is waiting on the user for. */
export interface NeedsYou {
  id: string;
  projectId: string;
  departmentId: string;
  agentId: string;
  text: string;          // written by the agent, first person: 'I need your logo…'
  action: NeedsYouAction;
  taskId?: string;
  contentId?: string;
}

export interface ChatMessage {
  id: string;
  from: 'you' | 'lead' | 'event';
  text: string;
  at: string;                         // ISO date
  eventStatus?: DataRequestStatus;    // only for from === 'event'
}

export interface LeadChat { projectId: string; departmentId: string; messages: ChatMessage[] }

export type DataRequestStatus = 'waiting' | 'shared' | 'declined';

/** One version of a project's direction (goal + done-when). v1 is what the project started with. */
export interface DirectionVersion { version: number; goal: string; doneWhen: string[]; at: string; note: string }

/** The leads' proposal for a new direction. Nothing changes until the user applies it. */
export interface DirectionProposal {
  id: string;
  version: number;                                        // the version it would become
  goal: string;
  doneWhen: { text: string; change: 'keep' | 'add' | 'remove' }[];
  impacts: { departmentId: string; text: string; addTasks: string[]; dropTaskIds: string[] }[];
  status: 'open' | 'applied' | 'kept';
  at: string;
}

/** A message in the project room. from = 'you', an agent id (a lead), or 'system'. */
export interface RoomMessage { id: string; from: string; text: string; at: string; proposalId?: string }

/** The project room: the user and every lead of the project talk about direction. One per project. */
export interface ProjectRoom {
  projectId: string;
  history: DirectionVersion[];   // oldest first; the last one is the current direction
  messages: RoomMessage[];
  proposals: DirectionProposal[];
}

/**
 * An agent in fromProject asks toProject for data.
 * Rule: the lead of toProject decides what to share; shared items are READ-ONLY for fromProject.
 * Nobody outside a project may write that project's context.
 */
export interface DataRequest {
  id: string;
  fromProjectId: string;
  toProjectId: string;
  requestedBy: string;   // Agent.id (an agent of fromProject)
  what: string;          // 'its analytics event list'
  status: DataRequestStatus;
  sharedItemIds: string[]; // ContextItem ids of toProject, read-only
}

export type Route =
  | { name: 'home' }
  | { name: 'new' }
  | { name: 'import' }
  | { name: 'project'; projectId: string }
  | { name: 'chat'; projectId: string; departmentId: string }
  | { name: 'room'; projectId: string }
  | { name: 'facts'; projectId: string }
  | { name: 'content'; projectId: string }
  | { name: 'draft'; projectId: string; contentId: string }
  | { name: 'task'; projectId: string; taskId: string }
  | { name: 'departments'; departmentId?: string; agentId?: string };

/** Derived (selectors), never stored. */
export interface Progress { done: number; working: number; needsYou: number; waiting: number; total: number; pct: number }
export type ProjectState = 'planning' | 'working' | 'needs_you' | 'review' | 'done';

export interface ModelOption { id: string; label: string; provider: Provider; note: string }
export interface RolePreset { id: string; label: string; instructions: string }
