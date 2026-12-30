// What the desktop app starts with: the three departments and their agents, no projects.
import type { Agent } from '../types';
import type { FactoryData } from './api';
import { MOCK_DATA } from './mock';

/** Free OpenCode models may keep what they are sent, so no agent uses them until the user chooses to. */
const paid = (a: Agent): Agent => (a.provider === 'opencode' ? { ...a, provider: 'claude', model: 'claude-haiku-5-5', effort: 'low' } : a);

export const START_DATA: FactoryData = {
  departments: MOCK_DATA.departments.map((d) => ({ ...d, context: [] })),
  agents: MOCK_DATA.agents.map((a) => ({ ...paid(a), access: { ...a.access }, status: 'idle' as const })),
  projects: [], tasks: [], needsYou: [], chats: [], dataRequests: [], rooms: [], content: [],
};
