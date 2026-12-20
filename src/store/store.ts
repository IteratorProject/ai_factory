import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { EFFORTS } from '../catalog';
import type { Agent, Effort, LeadChat, Project, Task } from '../types';
import type { DepartmentSuggestion, FactoryData, FactoryState, ImportProjectInput, NewProjectInput, WriteResult } from './api';
import { MOCK_DATA } from './mock';
import { withAppliedProposal, withKeptDirection, withRoomMessage } from './room';

export { MOCK_DATA } from './mock';

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

function cloneData(data: FactoryData): FactoryData {
  return JSON.parse(JSON.stringify(data)) as FactoryData;
}

const LEAD_REPLY = 'Got it. I will update the plan and tell the team.';

export const useFactory = create<FactoryState>()(
  persist(
    (set, get) => ({
      ...cloneData(MOCK_DATA),
      route: { name: 'home' },

      navigate: (route) => set({ route }),

      suggestDepartments: (brief) => {
        const text = [brief.name, brief.goal, ...brief.doneWhen].join(' ').toLowerCase();
        const suggestions: DepartmentSuggestion[] = [];

        if (/\b(price|pricing|market|research|plan|offer)\b/.test(text)) {
          suggestions.push({
            departmentId: 'business',
            reason: 'Covers pricing, research, or planning.',
          });
        }
        if (/\b(page|app|api|code|build|site|form|bug)\b/.test(text)) {
          suggestions.push({
            departmentId: 'dev',
            reason: 'Builds the page, app, or API.',
          });
        }
        if (/\b(ad|ads|campaign|social|brand|launch|copy)\b/.test(text)) {
          suggestions.push({
            departmentId: 'marketing',
            reason: 'Handles ads, copy, or launch marketing.',
          });
        }

        if (suggestions.length === 0) {
          suggestions.push({
            departmentId: 'dev',
            reason: 'General work starts in Dev.',
          });
        }

        return suggestions;
      },

      createProject: (input: NewProjectInput) => {
        const state = get();
        const projectId = nextId('proj');
        const now = new Date().toISOString();

        const deptIds = input.departmentIds.length > 0 ? input.departmentIds : ['dev'];
        const doneWhen = input.doneWhen
          .map((t) => t.trim())
          .filter(Boolean)
          .map((text) => ({ id: nextId('dw'), text, done: false }));

        const newProject: Project = {
          id: projectId,
          name: input.name.trim(),
          goal: input.goal.trim(),
          doneWhen,
          steps: deptIds.map((departmentId, idx) => {
            const lead = state.agents.find((a) => a.departmentId === departmentId && a.role === 'leader');
            const leadName = lead ? lead.name : `${departmentId}-lead`;
            return {
              departmentId,
              summary:
                idx === 0
                  ? `${leadName} is kicking off the first tasks.`
                  : `Waiting for the previous step before ${leadName} starts.`,
            };
          }),
          linkedProjectIds: [...input.linkedProjectIds],
          attachments: [...input.attachments],
          context: [],
          createdAt: now,
        };

        const newTasks: Task[] = [];
        const newChats: LeadChat[] = [];

        deptIds.forEach((departmentId, stepIdx) => {
          const dept = state.departments.find((d) => d.id === departmentId);
          const lead = state.agents.find((a) => a.departmentId === departmentId && a.role === 'leader');
          const firstEmp = state.agents.find((a) => a.departmentId === departmentId && a.role === 'employee');
          const deptLabel = dept ? dept.name.charAt(0) + dept.name.slice(1).toLowerCase() : departmentId;

          newTasks.push({
            id: nextId('task'),
            projectId,
            departmentId,
            title: `Plan ${deptLabel} work`,
            assigneeId: lead ? lead.id : `${departmentId}-lead`,
            status: stepIdx === 0 ? 'working' : 'waiting',
          });

          if (firstEmp) {
            newTasks.push({
              id: nextId('task'),
              projectId,
              departmentId,
              title: `Start ${deptLabel} execution`,
              assigneeId: firstEmp.id,
              status: 'waiting',
            });
          }

          newChats.push({
            projectId,
            departmentId,
            messages: [
              {
                id: nextId('msg'),
                from: 'lead',
                text:
                  stepIdx === 0
                    ? `We received "${newProject.name}" and started planning.`
                    : `We are lined up for "${newProject.name}" once the previous step finishes.`,
                at: now,
              },
            ],
          });
        });

        set((prev) => ({
          projects: [...prev.projects, newProject],
          tasks: [...prev.tasks, ...newTasks],
          chats: [...prev.chats, ...newChats],
        }));

        return projectId;
      },

      importProject: (input: ImportProjectInput) => {
        const state = get();
        const projectId = nextId('proj');
        const now = new Date().toISOString();
        const leadOfDept = (id: string) => state.agents.find((a) => a.departmentId === id && a.role === 'leader');
        const steps = input.steps.filter(
          (s) => state.departments.some((d) => d.id === s.departmentId) && s.tasks.some((t) => t.title.trim()),
        );
        const tasks: Task[] = [];
        const chats: LeadChat[] = [];
        steps.forEach((step, stepIdx) => {
          const lead = leadOfDept(step.departmentId);
          step.tasks.filter((t) => t.title.trim()).forEach((t, i) => {
            const agent = state.agents.find((a) => a.id === t.assigneeId && a.departmentId === step.departmentId);
            tasks.push({
              id: nextId('task'),
              projectId,
              departmentId: step.departmentId,
              title: t.title.trim(),
              assigneeId: agent ? agent.id : lead ? lead.id : t.assigneeId,
              status: stepIdx === 0 && i === 0 ? 'working' : 'waiting',
            });
          });
          chats.push({
            projectId,
            departmentId: step.departmentId,
            messages: [{
              id: nextId('msg'),
              from: 'lead',
              text: stepIdx === 0
                ? `I read the scan of the project folder. First: ${step.summary}`
                : `I read the scan. When the step before me is done: ${step.summary}`,
              at: now,
            }],
          });
        });
        const project: Project = {
          id: projectId,
          name: input.name.trim(),
          goal: input.goal.trim(),
          doneWhen: input.doneWhen.map((t) => t.trim()).filter(Boolean).map((text) => ({ id: nextId('dw'), text, done: false })),
          steps: steps.map((s) => ({ departmentId: s.departmentId, summary: s.summary.trim() })),
          linkedProjectIds: [],
          attachments: [],
          context: input.files
            .filter((f) => steps.some((s) => s.departmentId === f.departmentId))
            .map((f) => ({
              id: nextId('ctx'),
              title: f.title,
              path: f.path,
              departmentId: f.departmentId,
              author: leadOfDept(f.departmentId)?.name ?? f.departmentId,
              updatedAt: now,
            })),
          createdAt: now,
          source: { kind: 'folders', ...input.source, readOnly: true, importedAt: now },
        };
        set((prev) => ({ projects: [project, ...prev.projects], tasks: [...prev.tasks, ...tasks], chats: [...prev.chats, ...chats] }));
        return projectId;
      },

      sendChat: (projectId, departmentId, text) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        const now = new Date().toISOString();
        const youMsg = { id: nextId('msg'), from: 'you' as const, text: trimmed, at: now };
        const leadMsg = { id: nextId('msg'), from: 'lead' as const, text: LEAD_REPLY, at: now };

        set((prev) => {
          const exists = prev.chats.some(
            (c) => c.projectId === projectId && c.departmentId === departmentId,
          );
          if (!exists) {
            return {
              chats: [
                ...prev.chats,
                { projectId, departmentId, messages: [youMsg, leadMsg] },
              ],
            };
          }
          return {
            chats: prev.chats.map((c) =>
              c.projectId === projectId && c.departmentId === departmentId
                ? { ...c, messages: [...c.messages, youMsg, leadMsg] }
                : c,
            ),
          };
        });
      },

      updateAgent: (agentId, patch) => {
        set((prev) => ({
          agents: prev.agents.map((agent) => {
            if (agent.id !== agentId) return agent;

            // Enforce domain rule: id, departmentId, role never change.
            const {
              id: _ignoreId,
              departmentId: _ignoreDept,
              role: _ignoreRole,
              ...safePatch
            } = patch as Partial<Agent>;

            const nextProvider = safePatch.provider ?? agent.provider;
            const allowedEfforts = EFFORTS[nextProvider];
            let nextEffort: Effort | null;

            if (allowedEfforts.length === 0) {
              nextEffort = null;
            } else if (safePatch.effort !== undefined) {
              if (safePatch.effort !== null && allowedEfforts.includes(safePatch.effort)) {
                nextEffort = safePatch.effort;
              } else {
                nextEffort = allowedEfforts.includes('medium') ? 'medium' : allowedEfforts[0];
              }
            } else if (agent.effort !== null && allowedEfforts.includes(agent.effort)) {
              nextEffort = agent.effort;
            } else {
              nextEffort = allowedEfforts.includes('medium') ? 'medium' : allowedEfforts[0];
            }

            return {
              ...agent,
              ...safePatch,
              id: agent.id,
              departmentId: agent.departmentId,
              role: agent.role,
              provider: nextProvider,
              effort: nextEffort,
            };
          }),
        }));
      },

      resolveNeedsYou: (id) => {
        set((prev) => {
          const item = prev.needsYou.find((n) => n.id === id);
          if (!item) return prev;

          const remaining = prev.needsYou.filter((n) => n.id !== id);
          let matched = false;
          const updatedTasks = prev.tasks.map((task) => {
            if (
              !matched &&
              task.projectId === item.projectId &&
              task.departmentId === item.departmentId &&
              task.assigneeId === item.agentId &&
              task.status === 'needs_you'
            ) {
              matched = true;
              return { ...task, status: 'working' as const };
            }
            return task;
          });

          return {
            needsYou: remaining,
            tasks: updatedTasks,
          };
        });
      },

      addProjectContext: (projectId, title, byAgentId): WriteResult => {
        const state = get();
        const project = state.projects.find((p) => p.id === projectId);
        if (!project) {
          return { ok: false, reason: 'Project not found.' };
        }
        const agent = state.agents.find((a) => a.id === byAgentId);
        if (!agent) {
          return { ok: false, reason: 'Agent not found.' };
        }
        const inProject = project.steps.some((s) => s.departmentId === agent.departmentId);
        if (!inProject) {
          return {
            ok: false,
            reason: `${agent.name} belongs to ${agent.departmentId}, which is not in this project.`,
          };
        }

        const item = {
          id: nextId('ctx'),
          title: title.trim(),
          author: agent.name,
          updatedAt: new Date().toISOString(),
        };

        set((prev) => ({
          projects: prev.projects.map((p) =>
            p.id === projectId ? { ...p, context: [...p.context, item] } : p,
          ),
        }));

        return { ok: true };
      },

      sendRoom: (projectId, text, opts) =>
        set((prev) => withRoomMessage(prev, projectId, text, !!opts?.askProposal, nextId, new Date().toISOString())),

      applyProposal: (projectId, proposalId) =>
        set((prev) => withAppliedProposal(prev, projectId, proposalId, nextId, new Date().toISOString()) ?? {}),

      keepDirection: (projectId, proposalId) =>
        set((prev) => withKeptDirection(prev, projectId, proposalId, nextId, new Date().toISOString()) ?? {}),

      resetMock: () => set({ ...cloneData(MOCK_DATA) }),
    }),
    {
      name: 'ai-factory-v1',
      partialize: (state) => ({
        projects: state.projects,
        departments: state.departments,
        agents: state.agents,
        tasks: state.tasks,
        needsYou: state.needsYou,
        chats: state.chats,
        dataRequests: state.dataRequests,
        rooms: state.rooms,
        route: state.route,
      }),
    },
  ),
);
