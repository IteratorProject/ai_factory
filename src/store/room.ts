// Project room logic (mock replies). Pure functions over FactoryData; store.ts wires them in. Owned by the lead.
import type { Agent, DirectionProposal, ProjectRoom, RoomMessage, Task } from '../types';
import type { FactoryData } from './api';

const DEPT_WORDS: Record<string, RegExp> = {
  business: /\b(price|pricing|paid|money|revenue|market|audience|customer|plan|offer|business)\b/i,
  marketing: /\b(ad|ads|campaign|social|brand|launch|post|copy|audience|marketing)\b/i,
  dev: /\b(page|app|api|code|build|site|form|bug|login|payment|checkout|feature|dev)\b/i,
};
const DIRECTION_WORDS = /\b(want|change|instead|focus|pivot|direction|goal|should|stop|rather|not only)\b/i;

const REPLY: Record<string, (t: string) => string> = {
  business: (t) => `From the business side: "${t}" changes who we serve and what we charge. I would check pricing and the target user first.`,
  marketing: (t) => `For marketing: "${t}" means a new message. I would hold the launch posts until the new direction is agreed.`,
  dev: (t) => `For dev: most of the current build work still helps. "${t}" adds some features; I will list them in the proposal.`,
};

export const shortText = (t: string, n = 60) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

export function emptyRoom(d: FactoryData, projectId: string): ProjectRoom {
  const p = d.projects.find((x) => x.id === projectId);
  return {
    projectId,
    history: p ? [{ version: 1, goal: p.goal, doneWhen: p.doneWhen.map((x) => x.text), at: p.createdAt, note: 'Project started' }] : [],
    messages: [],
    proposals: [],
  };
}

export const roomLeads = (d: FactoryData, projectId: string): Agent[] => {
  const p = d.projects.find((x) => x.id === projectId);
  if (!p) return [];
  return p.steps.flatMap((s) => d.agents.filter((a) => a.departmentId === s.departmentId && a.role === 'leader'));
};

/** Which leads answer a room message. */
export function affectedLeads(d: FactoryData, projectId: string, text: string): Agent[] {
  const leads = roomLeads(d, projectId);
  const mentioned = leads.filter((l) => text.toLowerCase().includes(`@${l.name.toLowerCase()}`));
  if (mentioned.length) return mentioned;
  const byTopic = leads.filter((l) => DEPT_WORDS[l.departmentId]?.test(text));
  if (byTopic.length) return byTopic;
  return leads.slice(0, 1);
}

export const asksForDirection = (text: string) => DIRECTION_WORDS.test(text);

export function makeProposal(
  d: FactoryData, room: ProjectRoom, text: string, leads: Agent[], id: string, at: string,
): DirectionProposal {
  const p = d.projects.find((x) => x.id === room.projectId)!;
  const current = room.history[room.history.length - 1];
  const topic = shortText(text.replace(/@\S+/g, '').trim(), 80);
  const depts = leads.length ? leads.map((l) => l.departmentId) : p.steps.map((s) => s.departmentId);
  const openDone = p.doneWhen.filter((x) => !x.done);
  return {
    id,
    version: (current?.version ?? 1) + 1,
    goal: `${p.goal.replace(/\s*New focus:.*$/, '')} New focus: ${topic}`,
    doneWhen: [
      ...p.doneWhen.map((x) => ({
        text: x.text,
        change: (!x.done && openDone.length > 1 && x === openDone[openDone.length - 1] ? 'remove' : 'keep') as 'keep' | 'remove',
      })),
      { text: `The new focus works: ${topic}`, change: 'add' as const },
    ],
    impacts: depts.map((departmentId) => {
      const waiting = d.tasks.find((t) => t.projectId === p.id && t.departmentId === departmentId && t.status === 'waiting');
      return {
        departmentId,
        text: `Re-plan around the new focus: ${topic}`,
        addTasks: [`Plan the work for: ${shortText(topic, 50)}`],
        dropTaskIds: waiting ? [waiting.id] : [],
      };
    }),
    status: 'open',
    at,
  };
}

/** The data after sending a room message. nextId makes ids; now is the ISO time. */
export function withRoomMessage(
  d: FactoryData, projectId: string, text: string, askProposal: boolean, nextId: (p: string) => string, now: string,
): Pick<FactoryData, 'rooms'> {
  const body = text.trim();
  if (!body || !d.projects.some((p) => p.id === projectId)) return { rooms: d.rooms };
  const room: ProjectRoom = structuredClone(d.rooms.find((r) => r.projectId === projectId) ?? emptyRoom(d, projectId));
  const leads = affectedLeads(d, projectId, body);
  const msgs: RoomMessage[] = [{ id: nextId('rm'), from: 'you', text: body, at: now }];
  for (const l of leads) msgs.push({ id: nextId('rm'), from: l.id, text: (REPLY[l.departmentId] ?? REPLY.dev)(shortText(body)), at: now });
  if (askProposal || asksForDirection(body)) {
    room.proposals = room.proposals.map((x) => (x.status === 'open' ? { ...x, status: 'kept' as const } : x));
    const prop = makeProposal(d, room, body, askProposal && !asksForDirection(body) ? roomLeads(d, projectId) : leads, nextId('prop'), now);
    room.proposals.push(prop);
    const who = leads.map((l) => l.name).join(', ');
    msgs.push({ id: nextId('rm'), from: leads[0]?.id ?? 'system', text: `We wrote a proposal for direction v${prop.version} (${who}). Nothing changes until you apply it.`, at: now, proposalId: prop.id });
  }
  room.messages.push(...msgs);
  const others = d.rooms.filter((r) => r.projectId !== projectId);
  return { rooms: [...others, room] };
}

export function withAppliedProposal(
  d: FactoryData, projectId: string, proposalId: string, nextId: (p: string) => string, now: string,
): Pick<FactoryData, 'rooms' | 'projects' | 'tasks' | 'chats'> | null {
  const roomSrc = d.rooms.find((r) => r.projectId === projectId);
  const prop = roomSrc?.proposals.find((x) => x.id === proposalId && x.status === 'open');
  const project = d.projects.find((p) => p.id === projectId);
  if (!roomSrc || !prop || !project) return null;
  const room = structuredClone(roomSrc);
  const doneByText = new Map(project.doneWhen.map((x) => [x.text, x]));
  const nextDone = prop.doneWhen.filter((x) => x.change !== 'remove').map((x) =>
    doneByText.get(x.text) ?? { id: nextId('dw'), text: x.text, done: false });
  const drop = new Set(prop.impacts.flatMap((i) => i.dropTaskIds));
  const added: Task[] = prop.impacts.flatMap((i) => {
    const lead = d.agents.find((a) => a.departmentId === i.departmentId && a.role === 'leader');
    return i.addTasks.map((title) => ({ id: nextId('task'), projectId, departmentId: i.departmentId, title, assigneeId: lead?.id ?? '', status: 'waiting' as const }));
  });
  const impactOf = new Map(prop.impacts.map((i) => [i.departmentId, i]));
  room.proposals = room.proposals.map((x) => (x.id === proposalId ? { ...x, status: 'applied' as const } : x));
  room.history.push({ version: prop.version, goal: prop.goal, doneWhen: nextDone.map((x) => x.text), at: now, note: 'Applied from the room' });
  room.messages.push({ id: nextId('rm'), from: 'system', text: `You applied direction v${prop.version}. Every lead re-plans from it.`, at: now, proposalId });
  const chats = d.chats.map((c) => c);
  for (const i of prop.impacts) {
    const msg = { id: nextId('msg'), from: 'lead' as const, text: `Direction v${prop.version} is applied. ${i.text}.`, at: now };
    const idx = chats.findIndex((c) => c.projectId === projectId && c.departmentId === i.departmentId);
    if (idx >= 0) chats[idx] = { ...chats[idx], messages: [...chats[idx].messages, msg] };
    else chats.push({ projectId, departmentId: i.departmentId, messages: [msg] });
  }
  return {
    rooms: d.rooms.map((r) => (r.projectId === projectId ? room : r)),
    projects: d.projects.map((p) => (p.id !== projectId ? p : {
      ...p,
      goal: prop.goal,
      doneWhen: nextDone,
      steps: p.steps.map((s) => (impactOf.has(s.departmentId) ? { ...s, summary: impactOf.get(s.departmentId)!.text + '.' } : s)),
    })),
    tasks: [...d.tasks.filter((t) => !(t.projectId === projectId && drop.has(t.id))), ...added],
    chats,
  };
}

export function withKeptDirection(
  d: FactoryData, projectId: string, proposalId: string, nextId: (p: string) => string, now: string,
): Pick<FactoryData, 'rooms'> | null {
  const room = d.rooms.find((r) => r.projectId === projectId);
  const prop = room?.proposals.find((x) => x.id === proposalId && x.status === 'open');
  if (!room || !prop) return null;
  const cur = room.history[room.history.length - 1]?.version ?? 1;
  const next: ProjectRoom = {
    ...room,
    proposals: room.proposals.map((x) => (x.id === proposalId ? { ...x, status: 'kept' as const } : x)),
    messages: [...room.messages, { id: nextId('rm'), from: 'system', text: `You kept direction v${cur}.`, at: now, proposalId }],
  };
  return { rooms: d.rooms.map((r) => (r.projectId === projectId ? next : r)) };
}
