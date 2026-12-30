import { useEffect, useRef, useState } from 'react';
import {
  Button,
  Card,
  DotTitle,
  Label,
  PromptBox,
  RobotAvatar,
  Thinking,
} from '../components';
import type { RobotMood } from '../components';
import { openProposal, roomLeads, roomOf, stepState } from '../store/selectors';
import { useFactory } from '../store/store';
import type { DirectionProposal, TaskStatus } from '../types';

function moodForStep(status: TaskStatus): RobotMood {
  if (status === 'done') return 'done';
  if (status === 'working') return 'working';
  if (status === 'needs_you') return 'blocked';
  return 'idle';
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function proposalPillMeta(status: DirectionProposal['status']): {
  label: string;
  color: string;
  border: string;
} {
  if (status === 'open') {
    return { label: 'open', color: 'var(--red-text)', border: 'var(--red-line)' };
  }
  if (status === 'applied') {
    return { label: 'applied', color: 'var(--green)', border: 'var(--s4)' };
  }
  return { label: 'kept', color: 'var(--grey)', border: 'var(--s4)' };
}

export default function ProjectRoom() {
  const state = useFactory((s) => s);
  const navigate = useFactory((s) => s.navigate);
  const sendRoom = useFactory((s) => s.sendRoom);
  const applyProposal = useFactory((s) => s.applyProposal);
  const keepDirection = useFactory((s) => s.keepDirection);

  const [draft, setDraft] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const route = state.route;
  const projectId = route.name === 'room' ? route.projectId : '';
  const project = state.projects.find((p) => p.id === projectId);

  const room = project ? roomOf(state, project.id) : null;
  const messageCount = room?.messages.length ?? 0;

  useEffect(() => {
    setDraft('');
    setShowHistory(false);
  }, [projectId]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messageCount, projectId]);

  if (!project || !room) {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: 880,
          margin: '0 auto',
          padding: '48px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 16,
        }}
      >
        <DotTitle size={36} as="h1">
          Room not found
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

  const leads = roomLeads(state, project.id);
  const proposal = openProposal(state, project.id);
  const currentVersion = room.history[room.history.length - 1];
  const currentNum = currentVersion?.version ?? 1;
  const reversedHistory = [...room.history].reverse();

  const deptById = new Map(state.departments.map((d) => [d.id, d]));
  const agentById = new Map(state.agents.map((a) => [a.id, a]));
  const taskById = new Map(state.tasks.map((t) => [t.id, t]));
  const proposalById = new Map(room.proposals.map((p) => [p.id, p]));

  const handleSend = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    sendRoom(project.id, trimmed);
    setDraft('');
  };

  const handleAskProposal = () => {
    const text = draft.trim() || 'Please propose a new direction from what we discussed.';
    sendRoom(project.id, text, { askProposal: true });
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
        width: '100%',
        maxWidth: 880,
        margin: '0 auto',
        padding: '20px 16px 12px',
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      {/* 1. Top row */}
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
            onClick={() => navigate({ name: 'project', projectId: project.id })}
            style={breadcrumbButtonStyle}
          >
            {project.name}
          </button>
          {' / ROOM'}
        </Label>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate({ name: 'project', projectId: project.id })}
        >
          ← Back to project
        </Button>
      </div>

      {/* 2. Direction card */}
      <Card
        padding="20px 22px"
        style={{
          borderRadius: 'var(--r-card)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 }}>
            <Label as="h2">{`DIRECTION · v${currentNum}`}</Label>
            {currentVersion && (
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: 'var(--grey)',
                }}
              >
                {`set ${formatShortDate(currentVersion.at)}`}
              </span>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={showHistory}
            onClick={() => setShowHistory((v) => !v)}
          >
            {showHistory ? 'Hide history' : 'History'}
          </Button>
        </div>

        <p style={{ margin: 0, fontSize: 17, lineHeight: 1.5, color: 'var(--fg2)' }}>
          {currentVersion?.goal ?? project.goal}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Label as="h3" style={{ fontSize: 11 }}>
            DONE WHEN
          </Label>
          {project.doneWhen.map((item) => (
            <div
              key={item.id}
              style={{
                display: 'flex',
                gap: 10,
                fontSize: 15,
                lineHeight: 1.4,
                color: item.done ? 'var(--fg)' : 'var(--fg3)',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  fontFamily: 'var(--font-mono)',
                  color: item.done ? 'var(--green)' : 'var(--grey)',
                }}
              >
                {item.done ? '✓' : '○'}
              </span>
              <span>{item.text}</span>
            </div>
          ))}
        </div>

        {showHistory && (
          <div
            style={{
              borderTop: '1px solid var(--s3)',
              paddingTop: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {reversedHistory.map((ver) => (
              <div
                key={ver.version}
                style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: 'var(--grey)',
                  }}
                >
                  {`v${ver.version} · ${formatShortDate(ver.at)} · ${ver.note}`}
                </span>
                <span style={{ fontSize: 14, lineHeight: 1.45, color: 'var(--fg2)' }}>
                  {ver.goal}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 3. In this room */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Label as="h2">IN THIS ROOM</Label>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '10px 20px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              aria-hidden="true"
              style={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                background: 'var(--fg)',
                display: 'inline-block',
              }}
            />
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 13,
                color: 'var(--fg)',
              }}
            >
              You
            </span>
          </div>

          {leads.map((lead) => {
            const dept = deptById.get(lead.departmentId);
            const st = stepState(state, project.id, lead.departmentId);
            return (
              <div
                key={lead.id}
                style={{ display: 'flex', alignItems: 'center', gap: 8 }}
              >
                <RobotAvatar size={32} mood={moodForStep(st)} leader />
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'baseline',
                    gap: 6,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 13,
                  }}
                >
                  <span style={{ color: 'var(--fg)' }}>{lead.name}</span>
                  <span style={{ color: 'var(--grey)', fontSize: 11 }}>
                    {dept?.short ?? lead.departmentId.toUpperCase()}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Messages */}
      <Card
        padding="20px 22px"
        style={{
          borderRadius: 'var(--r-card)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          minHeight: 200,
        }}
      >
        {room.messages.length === 0 ? (
          <p
            style={{
              margin: 'auto 0',
              textAlign: 'center',
              fontSize: 15,
              lineHeight: 1.5,
              color: 'var(--grey)',
              padding: '24px 0',
            }}
          >
            Talk about where this project should go. The leads answer when it touches their
            department.
          </p>
        ) : (
          room.messages.map((msg) => {
            const linkedProp = msg.proposalId
              ? proposalById.get(msg.proposalId)
              : undefined;
            const pillMeta = linkedProp ? proposalPillMeta(linkedProp.status) : null;

            const proposalPill =
              linkedProp && pillMeta ? (
                <span
                  style={{
                    display: 'inline-block',
                    marginLeft: 8,
                    padding: '2px 8px',
                    borderRadius: 'var(--r-pill)',
                    border: `1px solid ${pillMeta.border}`,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    color: pillMeta.color,
                    verticalAlign: 'middle',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {`proposal v${linkedProp.version} · ${pillMeta.label}`}
                </span>
              ) : null;

            if (msg.from === 'system') {
              return (
                <div
                  key={msg.id}
                  style={{
                    alignSelf: 'center',
                    display: 'inline-flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    justifyContent: 'center',
                    gap: 4,
                    border: '1px dashed var(--mute)',
                    borderRadius: 'var(--r-pill)',
                    padding: '6px 14px',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: 'var(--grey)',
                  }}
                >
                  <span>{msg.text}</span>
                  {proposalPill}
                </div>
              );
            }

            const isYou = msg.from === 'you';
            if (isYou) {
              return (
                <div
                  key={msg.id}
                  style={{ display: 'flex', justifyContent: 'flex-end' }}
                >
                  <div
                    style={{
                      maxWidth: '76%',
                      background: 'var(--fg)',
                      color: 'var(--bg)',
                      borderRadius: 18,
                      padding: '12px 16px',
                      fontSize: 16,
                      lineHeight: 1.5,
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10,
                        letterSpacing: '0.12em',
                        color: 'var(--mute)',
                        marginBottom: 4,
                      }}
                    >
                      YOU
                    </span>
                    {msg.text}
                    {proposalPill}
                  </div>
                </div>
              );
            }

            const lead = agentById.get(msg.from);
            const dept = lead ? deptById.get(lead.departmentId) : undefined;
            const st = lead ? stepState(state, project.id, lead.departmentId) : 'waiting';
            const senderLabel = lead
              ? `${lead.name.toUpperCase()} · ${dept?.short ?? lead.departmentId.toUpperCase()}`
              : msg.from.toUpperCase();

            return (
              <div
                key={msg.id}
                style={{
                  display: 'flex',
                  justifyContent: 'flex-start',
                  alignItems: 'flex-end',
                  gap: 8,
                }}
              >
                <RobotAvatar size={24} mood={moodForStep(st)} leader />
                <div
                  style={{
                    maxWidth: '76%',
                    background: 'var(--s3)',
                    color: 'var(--fg)',
                    borderRadius: 18,
                    padding: '12px 16px',
                    fontSize: 16,
                    lineHeight: 1.5,
                  }}
                >
                  <span
                    style={{
                      display: 'block',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 10,
                      letterSpacing: '0.12em',
                      color: 'var(--grey)',
                      marginBottom: 4,
                    }}
                  >
                    {senderLabel}
                  </span>
                  {msg.text}
                  {proposalPill}
                </div>
              </div>
            );
          })
        )}
        {state.busy?.[`room:${project.id}`] && <Thinking>The leads are thinking…</Thinking>}
        <div ref={endRef} />
      </Card>

      {/* 5. Open Proposal card */}
      {proposal && (
        <Card
          padding="20px 22px"
          style={{
            borderRadius: 'var(--r-card)',
            border: '1px solid var(--red-line)',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <Label as="h2" style={{ color: 'var(--red-text)' }}>
            {`PROPOSED DIRECTION · v${proposal.version}`}
          </Label>

          <p style={{ margin: 0, fontSize: 17, lineHeight: 1.5, color: 'var(--fg)' }}>
            {proposal.goal}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Label as="h3" style={{ fontSize: 11 }}>
              DONE WHEN
            </Label>
            {proposal.doneWhen.map((item, idx) => {
              if (item.change === 'add') {
                return (
                  <div
                    key={`${idx}-${item.text}`}
                    style={{ display: 'flex', gap: 10, fontSize: 15, color: 'var(--fg)' }}
                  >
                    <span
                      aria-hidden="true"
                      style={{ fontFamily: 'var(--font-mono)', color: 'var(--green)' }}
                    >
                      +
                    </span>
                    <span>{item.text}</span>
                  </div>
                );
              }
              if (item.change === 'remove') {
                return (
                  <div
                    key={`${idx}-${item.text}`}
                    style={{
                      display: 'flex',
                      gap: 10,
                      fontSize: 15,
                      color: 'var(--grey)',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{ fontFamily: 'var(--font-mono)', color: 'var(--red-text)' }}
                    >
                      −
                    </span>
                    <span style={{ textDecoration: 'line-through' }}>{item.text}</span>
                  </div>
                );
              }
              const alreadyDone = project.doneWhen.some((d) => d.text === item.text && d.done);
              return (
                <div
                  key={`${idx}-${item.text}`}
                  style={{ display: 'flex', gap: 10, fontSize: 15, color: alreadyDone ? 'var(--fg)' : 'var(--fg3)' }}
                >
                  <span
                    aria-hidden="true"
                    style={{ fontFamily: 'var(--font-mono)', color: alreadyDone ? 'var(--green)' : 'var(--grey)' }}
                  >
                    {alreadyDone ? '✓' : '○'}
                  </span>
                  <span>{item.text}</span>
                </div>
              );
            })}
          </div>

          {proposal.impacts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Label as="h3" style={{ fontSize: 11 }}>
                WHAT CHANGES
              </Label>
              {proposal.impacts.map((impact) => {
                const dept = deptById.get(impact.departmentId);
                const droppedTitles = impact.dropTaskIds
                  .map((id) => taskById.get(id)?.title ?? id)
                  .filter(Boolean);
                return (
                  <div
                    key={impact.departmentId}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      paddingTop: 8,
                      borderTop: '1px solid var(--s3)',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 12,
                        letterSpacing: '0.14em',
                        color: 'var(--fg)',
                        textTransform: 'uppercase',
                      }}
                    >
                      {dept?.name ?? impact.departmentId.toUpperCase()}
                    </span>
                    <span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--fg2)' }}>
                      {impact.text}
                    </span>
                    {impact.addTasks.length > 0 && (
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12,
                          color: 'var(--grey)',
                        }}
                      >
                        {`+ ${impact.addTasks.join(', ')}`}
                      </span>
                    )}
                    {droppedTitles.length > 0 && (
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12,
                          color: 'var(--red-text)',
                        }}
                      >
                        {`− ${droppedTitles.join(', ')}`}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              gap: 10,
              paddingTop: 4,
            }}
          >
            <Button
              variant="outline"
              size="md"
              onClick={() => keepDirection(project.id, proposal.id)}
            >
              {`Keep v${currentNum}`}
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={() => applyProposal(project.id, proposal.id)}
            >
              {`Apply v${proposal.version} ⏎`}
            </Button>
          </div>
        </Card>
      )}

      {/* 6. Composer */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {leads.map((lead) => (
            <Button
              key={lead.id}
              variant="dashed"
              size="sm"
              style={{ color: 'var(--fg3)' }}
              onClick={() => {
                setDraft((prev) => `${prev}@${lead.name} `);
                inputRef.current?.focus();
              }}
            >
              {`@${lead.name}`}
            </Button>
          ))}
          <Button
            variant="dashed"
            size="sm"
            style={{ color: 'var(--fg3)' }}
            onClick={handleAskProposal}
          >
            Ask for a new direction
          </Button>
        </div>

        <PromptBox footer="only the leads your message touches will answer · nothing changes until you apply a proposal">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              ref={inputRef}
              type="text"
              aria-label="Message to all leads"
              placeholder="Tell all leads what you want… use @name to ask one lead"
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
      </div>
    </div>
  );
}
