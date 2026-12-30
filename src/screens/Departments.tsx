import { useEffect, useState } from 'react';
import {
  ALL_EFFORTS,
  EFFORTS,
  MODELS,
  PROVIDERS,
  ROLE_PRESETS,
  modelLabel,
} from '../catalog';
import { Button, Card, DotTitle, Label, RobotAvatar } from '../components';
import type { RobotMood } from '../components';
import { leadOf } from '../store/selectors';
import { isLive } from '../native/live';
import { useFactory } from '../store/store';
import type { Agent, AgentAccess, AgentStatus, Effort, Provider } from '../types';
import { field } from './shared';

interface AgentDraft {
  provider: Provider;
  model: string;
  effort: Effort | null;
  access: AgentAccess;
  rolePreset: string | null;
  instructions: string;
}

const EFFORT_DOTS = ['●○○○○', '●●○○○', '●●●○○', '●●●●○', '●●●●●'];

const EFFORT_NOTES: Record<Provider, string> = {
  claude: 'Higher effort thinks longer and uses more tokens.',
  agy: 'Gemini via agy: low, medium or high.',
  opencode: 'Free OpenCode models have no effort setting. They may keep what they are sent: not for private projects.',
};

function agentMood(status: AgentStatus): RobotMood {
  switch (status) {
    case 'running':
    case 'planning':
    case 'reviewing':
      return 'working';
    case 'done':
      return 'done';
    case 'blocked':
      return 'blocked';
    case 'idle':
    default:
      return 'idle';
  }
}

function agentStatusColor(status: AgentStatus): string {
  switch (status) {
    case 'blocked':
      return 'var(--red-text)';
    case 'done':
      return 'var(--green)';
    case 'running':
    case 'planning':
    case 'reviewing':
      return 'var(--fg)';
    case 'idle':
    default:
      return 'var(--grey)';
  }
}

function draftFromAgent(agent: Agent): AgentDraft {
  return {
    provider: agent.provider,
    model: agent.model,
    effort: agent.effort,
    access: { ...agent.access },
    rolePreset: agent.rolePreset,
    instructions: agent.instructions,
  };
}

function formatModelLine(agent: Agent): string {
  const label = modelLabel(agent.model);
  return agent.effort ? `${label} · ${agent.effort}` : label;
}

function formatContextDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function defaultEffortFor(provider: Provider): Effort | null {
  const supported = EFFORTS[provider];
  if (supported.length === 0) return null;
  return supported.includes('medium') ? 'medium' : supported[0];
}

export default function Departments() {
  const departments = useFactory((s) => s.departments);
  const agents = useFactory((s) => s.agents);
  const route = useFactory((s) => s.route);
  const navigate = useFactory((s) => s.navigate);
  const updateAgent = useFactory((s) => s.updateAgent);
  const data = useFactory((s) => s);

  const routeDeptId = route.name === 'departments' ? route.departmentId : undefined;
  const routeAgentId = route.name === 'departments' ? route.agentId : undefined;

  const activeDept =
    departments.find((d) => d.id === routeDeptId) ?? departments[0];

  const leader = activeDept ? leadOf(data, activeDept.id) : undefined;
  const employees = activeDept
    ? activeDept.employeeIds
        .map((id) => agents.find((a) => a.id === id))
        .filter((a): a is Agent => Boolean(a))
    : [];

  const allDeptAgents = leader ? [leader, ...employees] : employees;
  const selectedAgent =
    allDeptAgents.find((a) => a.id === routeAgentId) ?? leader ?? allDeptAgents[0];

  const [draft, setDraft] = useState<AgentDraft | null>(() =>
    selectedAgent ? draftFromAgent(selectedAgent) : null,
  );
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState<{ id?: string; title: string; text: string } | null>(null);
  const saveNote = useFactory((s) => s.saveNote);
  const removeNote = useFactory((s) => s.removeNote);

  useEffect(() => {
    if (selectedAgent) {
      setDraft(draftFromAgent(selectedAgent));
    } else {
      setDraft(null);
    }
    setSaved(false);
  }, [selectedAgent?.id]);

  if (!activeDept || !selectedAgent || !draft) {
    return null;
  }

  const providerModels = MODELS.filter((m) => m.provider === draft.provider);
  const supportedEfforts = EFFORTS[draft.provider];

  const patchDraft = (patch: Partial<AgentDraft>) => {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
    setSaved(false);
  };

  const handleProviderChange = (provider: Provider) => {
    const firstModel = MODELS.find((m) => m.provider === provider)?.id ?? '';
    patchDraft({
      provider,
      model: firstModel,
      effort: defaultEffortFor(provider),
    });
  };

  const handleReset = () => {
    setDraft(draftFromAgent(selectedAgent));
    setSaved(false);
  };

  const handleSave = () => {
    updateAgent(selectedAgent.id, {
      provider: draft.provider,
      model: draft.model,
      effort: draft.effort,
      access: { ...draft.access },
      rolePreset: draft.rolePreset,
      instructions: draft.instructions,
    });
    setSaved(true);
  };

  const renderAgentCard = (agent: Agent, isLeader: boolean) => {
    const isSelected = agent.id === selectedAgent.id;
    return (
      <button
        key={agent.id}
        type="button"
        aria-pressed={isSelected}
        onClick={() =>
          navigate({
            name: 'departments',
            departmentId: activeDept.id,
            agentId: agent.id,
          })
        }
        style={{
          width: isLeader ? 300 : undefined,
          maxWidth: isLeader ? '100%' : undefined,
          textAlign: 'left',
          background: 'var(--s2)',
          color: 'var(--fg)',
          border: `1px solid ${isSelected ? 'var(--red-text)' : 'var(--s4)'}`,
          borderRadius: isLeader ? 20 : 18,
          padding: isLeader ? '16px 18px' : '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: isLeader ? 6 : 5,
          fontFamily: 'var(--font-mono)',
          fontSize: isLeader ? 12 : 11,
        }}
      >
        <span
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            width: '100%',
            fontSize: 10,
            letterSpacing: isLeader ? '0.16em' : '0.14em',
            color: 'var(--grey)',
          }}
        >
          <span>{isLeader ? 'LEADER' : 'EMPLOYEE'}</span>
          <span style={{ color: agentStatusColor(agent.status), textTransform: 'uppercase' }}>
            {agent.status}
          </span>
        </span>
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: isLeader ? 12 : 10,
            fontFamily: 'var(--font-ui)',
            fontSize: isLeader ? 20 : 17,
          }}
        >
          <RobotAvatar
            size={isLeader ? 44 : 36}
            mood={agentMood(agent.status)}
            leader={isLeader}
          />
          {agent.name}
        </span>
        <span>{formatModelLine(agent)}</span>
      </button>
    );
  };

  return (
    <div
      style={{
        maxWidth: 1120,
        margin: '0 auto',
        padding: '16px 8px 24px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 20,
        }}
      >
        <DotTitle size={44}>DEPARTMENTS</DotTitle>
        <div
          role="group"
          aria-label="Department"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
            background: 'var(--s1)',
            borderRadius: 'var(--r-pill)',
            padding: 6,
          }}
        >
          {departments.map((dept) => {
            const active = dept.id === activeDept.id;
            return (
              <button
                key={dept.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  navigate({ name: 'departments', departmentId: dept.id })
                }
                style={{
                  minHeight: 44,
                  padding: '0 22px',
                  borderRadius: 'var(--r-pill)',
                  border: 'none',
                  background: active ? 'var(--fg)' : 'transparent',
                  color: active ? 'var(--bg)' : 'var(--fg3)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 13,
                  letterSpacing: '0.16em',
                }}
              >
                {dept.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main two-column layout */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
          alignItems: 'flex-start',
        }}
      >
        {/* Left column */}
        <section
          style={{
            flex: '999 1 520px',
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <Card
            padding={24}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <div
              style={{
                alignSelf: 'stretch',
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: 18,
              }}
            >
              <Label>{activeDept.name} · ORG</Label>
              <Label>{allDeptAgents.length} AGENTS</Label>
            </div>

            {leader && renderAgentCard(leader, true)}

            <div style={{ height: 28, borderLeft: '2px dotted var(--mute)' }} />
            <div
              style={{
                alignSelf: 'stretch',
                borderTop: '2px dotted var(--mute)',
                margin: '0 8%',
              }}
            />

            <div
              style={{
                alignSelf: 'stretch',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                gap: 12,
                marginTop: 16,
              }}
            >
              {employees.map((emp) => renderAgentCard(emp, false))}
            </div>
          </Card>

          <Card
            padding="20px 22px"
            style={{
              borderRadius: 'var(--r-card)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Label as="h2" style={{ textTransform: 'none', letterSpacing: '0.12em' }}>
                SHARED CONTEXT · every agent in {activeDept.name} reads this
              </Label>
              <Button variant="ghost" size="sm" onClick={() => setNote({ title: '', text: '' })}>
                + add note
              </Button>
            </div>
            {note && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input aria-label="Note title" placeholder="Title, for example: Brand voice" value={note.title} onChange={(e) => setNote({ ...note, title: e.target.value })} style={field} />
                <textarea aria-label="Note text" rows={6} placeholder="What should every agent here know?" value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} style={{ ...field, resize: 'vertical' }} />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
                  {note.id && <Button size="sm" variant="ghost" onClick={() => { removeNote(activeDept.id, note.id!); setNote(null); }}>Delete note</Button>}
                  <Button size="sm" variant="outline" onClick={() => setNote(null)}>Cancel</Button>
                  <Button size="sm" disabled={!note.text.trim()} onClick={() => { saveNote(activeDept.id, note); setNote(null); }}>Save note</Button>
                </div>
              </div>
            )}
            {activeDept.context.length === 0 && !note && (
              <span style={{ color: 'var(--grey)', lineHeight: 1.5 }}>No notes yet. Write the brand voice or house rules here once, and every agent follows them.</span>
            )}
            {activeDept.context.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '4px 16px',
                  borderTop: '1px solid var(--s3)',
                  paddingTop: 10,
                }}
              >
                {item.text ? (
                  <button type="button" onClick={() => setNote({ id: item.id, title: item.title, text: item.text! })}
                    style={{ flex: '1 1 240px', background: 'none', border: 'none', padding: '4px 0', textAlign: 'left', color: 'var(--fg)', textDecoration: 'underline', textDecorationColor: 'var(--mute)', textUnderlineOffset: 4 }}>
                    {item.title}
                  </button>
                ) : (
                  <span style={{ flex: '1 1 240px', color: 'var(--fg)' }}>{item.title}</span>
                )}
                <span style={{ color: 'var(--grey)' }}>
                  {item.author} · {formatContextDate(item.updatedAt)}
                </span>
              </div>
            ))}
          </Card>
        </section>

        {/* Right column: Agent settings */}
        <aside style={{ flex: '1 1 360px', maxWidth: 470, minWidth: 0 }}>
          <Card
            padding={22}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                letterSpacing: '0.14em',
                color: 'var(--grey)',
              }}
            >
              <Label>AGENT SETTINGS</Label>
              <Label>
                {activeDept.name} · {selectedAgent.role === 'leader' ? 'LEADER' : 'EMPLOYEE'}
              </Label>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <RobotAvatar
                size={52}
                mood={agentMood(selectedAgent.status)}
                leader={selectedAgent.role === 'leader'}
              />
              <DotTitle as="h2" size={32}>
                {selectedAgent.name}
              </DotTitle>
            </div>

            {/* Provider */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Label style={{ fontSize: 10 }}>PROVIDER</Label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {PROVIDERS.map((p) => {
                  const active = draft.provider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleProviderChange(p.id)}
                      style={{
                        minHeight: 40,
                        padding: '0 14px',
                        borderRadius: 'var(--r-pill)',
                        border: `1px solid ${active ? 'var(--fg)' : 'var(--s4)'}`,
                        background: active ? 'var(--fg)' : 'transparent',
                        color: active ? 'var(--bg)' : 'var(--fg)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 12,
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Model */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Label style={{ fontSize: 10 }}>MODEL</Label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {providerModels.map((m) => {
                  const active = draft.model === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => patchDraft({ model: m.id })}
                      style={{
                        minHeight: 40,
                        textAlign: 'left',
                        padding: '0 14px',
                        borderRadius: 'var(--r-input)',
                        border: `1px solid ${active ? 'var(--red-text)' : 'var(--s4)'}`,
                        background: active ? 'var(--s2)' : 'transparent',
                        color: 'var(--fg)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 12,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span>{m.label}</span>
                      <span style={{ color: 'var(--grey)' }}>{m.note}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Effort */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Label style={{ fontSize: 10 }}>EFFORT</Label>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                  gap: 6,
                }}
              >
                {ALL_EFFORTS.map((ef, idx) => {
                  const ok = supportedEfforts.includes(ef);
                  const active = ok && draft.effort === ef;
                  return (
                    <button
                      key={ef}
                      type="button"
                      disabled={!ok}
                      aria-pressed={active}
                      onClick={() => patchDraft({ effort: ef })}
                      style={{
                        minHeight: 52,
                        borderRadius: 'var(--r-input)',
                        border: `1px solid ${active ? 'var(--fg)' : 'var(--s4)'}`,
                        background: active ? 'var(--fg)' : 'transparent',
                        color: active ? 'var(--bg)' : 'var(--fg)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                        opacity: ok ? 1 : 0.3,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          fontFamily: 'var(--font-dot)',
                          fontWeight: 900,
                          fontSize: 13,
                          letterSpacing: 1,
                        }}
                      >
                        {EFFORT_DOTS[idx]}
                      </span>
                      {ef}
                    </button>
                  );
                })}
              </div>
              <span style={{ color: 'var(--grey)' }}>{EFFORT_NOTES[draft.provider]}</span>
            </div>

            {/* Access */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Label style={{ fontSize: 10 }}>ACCESS</Label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32 }}>
                <input
                  type="checkbox"
                  checked={draft.access.readContext}
                  onChange={(e) =>
                    patchDraft({ access: { ...draft.access, readContext: e.target.checked } })
                  }
                  style={{ width: 16, height: 16 }}
                />
                Read department shared context
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32 }}>
                <input
                  type="checkbox"
                  disabled={isLive()}
                  checked={draft.access.writeContext && !isLive()}
                  onChange={(e) =>
                    patchDraft({ access: { ...draft.access, writeContext: e.target.checked } })
                  }
                  style={{ width: 16, height: 16 }}
                />
                Write to shared context{isLive() ? ' (not available yet)' : ''}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 32 }}>
                <input
                  type="checkbox"
                  disabled={isLive()}
                  checked={draft.access.editFiles && !isLive()}
                  onChange={(e) =>
                    patchDraft({ access: { ...draft.access, editFiles: e.target.checked } })
                  }
                  style={{ width: 16, height: 16 }}
                />
                Edit files in the project folder{isLive() ? ' (not available yet)' : ''}
              </label>
            </div>

            {/* Role presets */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Label style={{ fontSize: 10, textTransform: 'none', letterSpacing: '0.12em' }}>
                WHAT DOES THIS AGENT DO? · pick one to fill the instructions
              </Label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {ROLE_PRESETS.map((preset) => {
                  const active = draft.rolePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        patchDraft({
                          rolePreset: preset.id,
                          instructions: preset.instructions,
                        })
                      }
                      style={{
                        minHeight: 36,
                        padding: '0 12px',
                        borderRadius: 'var(--r-pill)',
                        border: `1px solid ${active ? 'var(--fg)' : 'var(--s4)'}`,
                        background: active ? 'var(--fg)' : 'transparent',
                        color: active ? 'var(--bg)' : 'var(--fg)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 12,
                      }}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Role instructions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label
                htmlFor="role-instructions"
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 10,
                  letterSpacing: '0.16em',
                  color: 'var(--grey)',
                  textTransform: 'uppercase',
                }}
              >
                ROLE INSTRUCTIONS
              </label>
              <textarea
                id="role-instructions"
                rows={3}
                value={draft.instructions}
                onChange={(e) =>
                  patchDraft({
                    rolePreset: null,
                    instructions: e.target.value,
                  })
                }
                style={{
                  background: 'var(--s2)',
                  color: 'var(--fg)',
                  border: '1px solid var(--s4)',
                  borderRadius: 'var(--r-input)',
                  padding: '10px 12px',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  lineHeight: 1.5,
                  resize: 'vertical',
                }}
              />
            </div>

            {/* Actions */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                alignItems: 'center',
              }}
            >
              <span style={{ flex: '1 1 80px', color: 'var(--green)' }}>
                {saved ? 'Saved' : ''}
              </span>
              <Button variant="outline" size="md" onClick={handleReset}>
                Reset
              </Button>
              <Button variant="primary" size="md" onClick={handleSave}>
                Save agent
              </Button>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
