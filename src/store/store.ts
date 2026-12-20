// Stub so other modules can compile in wave 1. T2 replaces this file (see CONTRACT.md).
import { create } from 'zustand';
import type { FactoryData, FactoryState } from './api';

export const MOCK_DATA: FactoryData = {
  projects: [], departments: [], agents: [], tasks: [], needsYou: [], chats: [], dataRequests: [],
};

export const useFactory = create<FactoryState>()((set) => ({
  ...MOCK_DATA,
  route: { name: 'home' },
  navigate: (route) => set({ route }),
  suggestDepartments: () => [{ departmentId: 'dev', reason: 'stub' }],
  createProject: () => 'stub',
  sendChat: () => {},
  updateAgent: () => {},
  resolveNeedsYou: () => {},
  addProjectContext: () => ({ ok: false, reason: 'stub' }),
  resetMock: () => set({ ...MOCK_DATA }),
}));
