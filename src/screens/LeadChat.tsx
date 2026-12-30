import { useEffect, useRef, useState } from 'react';
import { modelLabel } from '../catalog';
import {
  Button,
  Card,
  DotTitle,
  Label,
  PromptBox,
  RobotAvatar,
  StatusText,
  Thinking,
} from '../components';
import type { RobotMood } from '../components';
import {
  chatOf,
  departmentProgress,
  leadOf,
  projectLeads,
  stepState,
} from '../store/selectors';
import { useFactory } from '../store/store';
import type { TaskStatus } from '../types';

const QUICK_CHIPS = [
  'Explain what you are doing',
  'Pause this step',
  'Change the plan',
];

function moodForStep(status: TaskStatus): RobotMood {
  if (status === 'done') return 'done';
  if (status === 'working') return 'working';
  if (status === 'needs_you') return 'blocked';
  return 'idle';
}

function formatDepartmentName(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}

export default function LeadChat() {
  const state = useFactory((s) => s);
  const navigate = useFactory((s) => s.navigate);
  const sendChat = useFactory((s) => s.sendChat);

  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const route = state.route;
  const projectId = route.name === 'chat' ? route.projectId : '';
  const departmentId = route.name === 'chat' ? route.departmentId : '';

  const project = state.projects.find((p) => p.id === projectId);
  const department = state.departments.find((d) => d.id === departmentId);

  const currentChat =
    project && department ? chatOf(state, project.id, department.id) : null;
  const messageCount = currentChat?.messages.length ?? 0;

  useEffect(() => {
    setDraft('');
  }, [projectId, departmentId]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messageCount, projectId, departmentId]);

  if (!project || !department) {
    return (
      <div
        style={{
          maxWidth: 1080,
          margin: '0 auto',
          padding: '48px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 16,
        }}
      >
        <DotTitle size={36} as="h1">
          Chat not found
        </DotTitle>
        <Button
          variant="primary"
          size="md"
          onClick={() => navigate({ name: 'home' })}
        >
          Go home
        </Button>
      </div>
    );
  }

  let currentLead;
  try {
    currentLead = leadOf(state, department.id);
  } catch {
    return (
      <div
        style={{
          maxWidth: 1080,
          margin: '0 auto',
          padding: '48px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 16,
        }}
      >
        <DotTitle size={36} as="h1">
          Chat not found
        </DotTitle>
        <Button
          variant="primary"
          size="md"
          onClick={() => navigate({ name: 'home' })}
        >
          Go home
        </Button>
      </div>
    );
  }

  const leads = projectLeads(state, project.id);
  const currentStepState = stepState(state, project.id, department.id);
  const currentProgress = departmentProgress(state, project.id, department.id);
  const chat = chatOf(state, project.id, department.id);

  const metaParts = [modelLabel(currentLead.model)];
  if (currentLead.effort !== null) {
    metaParts.push(currentLead.effort);
  }
  metaParts.push(formatDepartmentName(department.name));
  const metaLine = metaParts.join(' · ');

  const allDone =
    currentProgress.total > 0 && currentProgress.done === currentProgress.total;

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    sendChat(project.id, department.id, trimmed);
    setDraft('');
  };

  const handleKeyDown = (ev: React.KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === 'Enter' && !ev.nativeEvent.isComposing) {
      ev.preventDefault();
      handleSend();
    }
  };

  const breadcrumbButtonStyle = {
    background: 'transparent',
    border: 'none',
    padding: 0,
    color: 'var(--grey)',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    letterSpacing: 'inherit',
    textTransform: 'uppercase' as const,
  };

  return (
    <div
      style={{
        maxWidth: 1120,
        margin: '0 auto',
        padding: '20px 16px 8px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
        minHeight: '100%',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <Label>
          <button
            type="button"
            onClick={() => navigate({ name: 'home' })}
            style={breadcrumbButtonStyle}
          >
            HOME
          </button>
          {' / '}
          <button
            type="button"
            onClick={() =>
              navigate({ name: 'project', projectId: project.id })
            }
            style={breadcrumbButtonStyle}
          >
            {project.name}
          </button>
          {' / CHAT'}
        </Label>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate({ name: 'project', projectId: project.id })}
        >
          ← Back to project
        </Button>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 16,
          alignItems: 'stretch',
          flex: '1 1 auto',
        }}
      >
        <aside
          style={{
            flex: '1 1 260px',
            maxWidth: 320,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <Label as="h2" style={{ margin: '0 0 6px' }}>
            LEADS ON THIS PROJECT
          </Label>
          {leads.map((lead) => {
            const isSelected = lead.departmentId === department.id;
            const st = stepState(state, project.id, lead.departmentId);
            const leadChat = chatOf(state, project.id, lead.departmentId);
            const lastMsg = [...leadChat.messages]
              .reverse()
              .find((m) => m.from !== 'event');

            return (
              <button
                key={lead.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  navigate({
                    name: 'chat',
                    projectId: project.id,
                    departmentId: lead.departmentId,
                  })
                }
                style={{
                  textAlign: 'left',
                  background: isSelected ? 'var(--s2)' : 'var(--s1)',
                  border: isSelected
                    ? '1px solid var(--fg)'
                    : '1px solid var(--s3)',
                  borderRadius: 20,
                  padding: 14,
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                  color: 'var(--fg)',
                  fontFamily: 'var(--font-ui)',
                  minHeight: 44,
                }}
              >
                <RobotAvatar size={40} mood={moodForStep(st)} leader />
                <span
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                    minWidth: 0,
                  }}
                >
                  <span
                    style={{
                      display: 'flex',
                      gap: 8,
                      alignItems: 'baseline',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 14,
                      }}
                    >
                      {lead.name}
                    </span>
                    <StatusText status={st} />
                  </span>
                  <span
                    style={{
                      fontSize: 13,
                      color: 'var(--grey)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {lastMsg?.text ?? ''}
                  </span>
                </span>
              </button>
            );
          })}
        </aside>

        <Card
          padding="22px 24px"
          style={{
            flex: '999 1 520px',
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 16,
              borderBottom: '1px solid var(--s3)',
              paddingBottom: 16,
            }}
          >
            <RobotAvatar
              size={56}
              mood={moodForStep(currentStepState)}
              leader
            />
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                flex: '1 1 240px',
                minWidth: 0,
              }}
            >
              <DotTitle size={36} as="h1">
                {currentLead.name}
              </DotTitle>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: 'var(--grey)',
                }}
              >
                {metaLine}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: 4,
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
              }}
            >
              <StatusText status={currentStepState} />
              <span
                style={{ color: allDone ? 'var(--green)' : 'var(--grey)' }}
              >
                {currentProgress.done} of {currentProgress.total} tasks done
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              flex: '1 1 auto',
              minHeight: 320,
              overflowY: 'auto',
            }}
          >
            {chat.messages.map((msg) => {
              if (msg.from === 'event') {
                const isShared = msg.eventStatus === 'shared';
                return (
                  <div
                    key={msg.id}
                    style={{
                      alignSelf: 'center',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      border: '1px dashed var(--mute)',
                      borderRadius: 'var(--r-pill)',
                      padding: '6px 14px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 12,
                      color: 'var(--fg3)',
                    }}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
                    </svg>
                    <span>{msg.eventStatus ? `${msg.text} ·` : msg.text}</span>
                    {msg.eventStatus && <span
                      style={{
                        color: isShared ? 'var(--green)' : 'var(--fg)',
                      }}
                    >
                      {isShared
                        ? '✓ shared, read-only'
                        : '… waiting for their lead'}
                    </span>}
                  </div>
                );
              }

              const isYou = msg.from === 'you';
              return (
                <div
                  key={msg.id}
                  style={{
                    display: 'flex',
                    justifyContent: isYou ? 'flex-end' : 'flex-start',
                  }}
                >
                  <div
                    style={{
                      maxWidth: '72%',
                      background: isYou ? 'var(--fg)' : 'var(--s3)',
                      color: isYou ? 'var(--bg)' : 'var(--fg)',
                      borderRadius: 18,
                      padding: '12px 16px',
                      fontSize: 16,
                      lineHeight: 1.5,
                      whiteSpace: 'pre-wrap',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10,
                        letterSpacing: '0.12em',
                        color: isYou ? 'var(--mute)' : 'var(--grey)',
                        marginBottom: 4,
                      }}
                    >
                      {isYou ? 'YOU' : currentLead.name.toUpperCase()}
                    </span>
                    {msg.text}
                  </div>
                </div>
              );
            })}
            {state.busy?.[`chat:${project.id}:${department.id}`] && <Thinking>{`${currentLead.name} is thinking…`}</Thinking>}
            <div ref={endRef} />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {QUICK_CHIPS.map((chip) => (
              <Button
                key={chip}
                variant="dashed"
                size="sm"
                style={{ color: 'var(--fg3)' }}
                onClick={() => {
                  setDraft(`${chip}: `);
                  inputRef.current?.focus();
                }}
              >
                {chip}
              </Button>
            ))}
          </div>

          <PromptBox footer="changes apply to this project only · the lead reviews work before it goes to another department">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <input
                ref={inputRef}
                type="text"
                aria-label={`Message to ${currentLead.name}`}
                placeholder={`Tell ${currentLead.name} what to change…`}
                value={draft}
                onChange={(ev) => setDraft(ev.target.value)}
                onKeyDown={handleKeyDown}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--fg)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 15,
                  flex: '1 1 auto',
                  minWidth: 0,
                  minHeight: 44,
                }}
              />
              <Button variant="primary" size="md" onClick={handleSend}>
                Send ⏎
              </Button>
            </div>
          </PromptBox>
        </Card>
      </div>
    </div>
  );
}
