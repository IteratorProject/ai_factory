import { useState } from 'react';
import {
  Button,
  Card,
  DotBar,
  DotTitle,
  Label,
  RobotAvatar,
  StatusIcon,
  StatusText,
} from '../components';
import type { RobotBadge, RobotMood } from '../components';
import {
  dataRequestsFor,
  departmentProgress,
  leadOf,
  projectHeadline,
  projectProgress,
  stepState,
} from '../store/selectors';
import { useFactory } from '../store/store';
import type { DataRequestStatus, NeedsYouAction, TaskStatus } from '../types';

const ACTION_LABEL: Record<NeedsYouAction, string> = {
  upload: 'Upload files',
  review: 'Review',
  reply: 'Answer',
};

const STEP_MOOD: Record<TaskStatus, RobotMood> = {
  done: 'done',
  working: 'working',
  needs_you: 'blocked',
  waiting: 'idle',
};

const DATA_STATUS_VIEW: Record<DataRequestStatus, { text: string; color: string }> = {
  shared: { text: '✓ shared', color: 'var(--green)' },
  waiting: { text: '… waiting for their lead', color: 'var(--fg)' },
  declined: { text: 'declined', color: 'var(--grey)' },
};

function stepBadge(status: TaskStatus): RobotBadge {
  return status === 'waiting' ? null : status;
}

export default function Project() {
  const state = useFactory((s) => s);
  const { route, navigate, resolveNeedsYou } = state;
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const projectId = route.name === 'project' ? route.projectId : '';
  const project = state.projects.find((p) => p.id === projectId);

  if (!project) {
    return (
      <div
        style={{
          width: '100%',
          maxWidth: 880,
          margin: '0 auto',
          padding: '64px 24px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
          textAlign: 'center',
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: 'var(--font-mono)',
            fontSize: 15,
            color: 'var(--grey)',
          }}
        >
          Project not found
        </p>
        <Button variant="outline" size="md" onClick={() => navigate({ name: 'home' })}>
          Go home
        </Button>
      </div>
    );
  }

  const progress = projectProgress(state, project.id);
  const headline = projectHeadline(state, project.id);
  const needsYouItems = state.needsYou.filter((n) => n.projectId === project.id);
  const dataRequests = dataRequestsFor(state, project.id);

  const agentName = (id: string) => state.agents.find((a) => a.id === id)?.name ?? id;
  const deptName = (id: string) =>
    state.departments.find((d) => d.id === id)?.name ?? id.toUpperCase();
  const projectName = (id: string) => state.projects.find((p) => p.id === id)?.name ?? id;

  const toggleStep = (departmentId: string) => {
    setExpanded((prev) => ({ ...prev, [departmentId]: !prev[departmentId] }));
  };

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 880,
        margin: '0 auto',
        padding: '24px 24px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 28,
      }}
    >
      {/* 1. Header */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Label>
          <button
            type="button"
            onClick={() => navigate({ name: 'home' })}
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              minHeight: 36,
              display: 'inline-flex',
              alignItems: 'center',
              color: 'var(--grey)',
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
            }}
          >
            HOME
          </button>
          {' / PROJECT'}
        </Label>
        <DotTitle size={52} as="h1">
          {project.name}
        </DotTitle>
        <p style={{ margin: 0, fontSize: 20, lineHeight: 1.45, color: 'var(--fg2)' }}>
          {headline}
        </p>
      </div>

      {/* 2. Progress & Done when */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <Card
          padding="20px 22px"
          style={{
            flex: '1 1 300px',
            borderRadius: 'var(--r-card)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <Label as="h2" style={{ fontSize: 11 }}>
            PROJECT PROGRESS
          </Label>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <span
              style={{
                fontFamily: 'var(--font-dot)',
                fontWeight: 900,
                fontSize: 56,
                lineHeight: 1,
                color: 'var(--green)',
              }}
            >
              {progress.pct}
              <span style={{ fontSize: 28, color: 'var(--grey)' }}>%</span>
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--grey)' }}>
              {progress.done} of {progress.total} tasks done
            </span>
          </div>
          <DotBar progress={progress} dots={40} size={7} />
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6px 14px',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: 'var(--grey)',
            }}
          >
            <span>
              <span style={{ color: 'var(--green)' }}>●</span> done {progress.done}
            </span>
            <span>
              <span style={{ color: 'var(--fg)' }}>●</span> working {progress.working}
            </span>
            <span>
              <span style={{ color: 'var(--red-text)' }}>●</span> needs you {progress.needsYou}
            </span>
            <span>○ waiting {progress.waiting}</span>
          </div>
        </Card>

        <Card
          padding="20px 22px"
          style={{
            flex: '1 1 300px',
            borderRadius: 'var(--r-card)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            fontSize: 16,
          }}
        >
          <Label as="h2" style={{ fontSize: 11 }}>
            DONE WHEN
          </Label>
          {project.doneWhen.map((item) => (
            <div
              key={item.id}
              style={{
                display: 'flex',
                gap: 10,
                color: item.done ? 'var(--fg)' : 'var(--fg3)',
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  fontFamily: 'var(--font-mono)',
                  color: item.done ? 'var(--green)' : undefined,
                }}
              >
                {item.done ? '✓' : '○'}
              </span>
              <span>{item.text}</span>
            </div>
          ))}
        </Card>
      </div>

      {/* 3. Needs you alerts */}
      {needsYouItems.map((item) => (
        <Card
          key={item.id}
          tone="alert"
          padding="18px 20px"
          style={{
            borderRadius: 'var(--r-card)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <RobotAvatar size={44} mood="blocked" />
          <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <Label style={{ fontSize: 11, color: 'var(--red-text)' }}>
              NEEDS YOU · {deptName(item.departmentId)} / {agentName(item.agentId)}
            </Label>
            <span style={{ fontSize: 17, lineHeight: 1.4, color: 'var(--fg)' }}>{item.text}</span>
          </div>
          <Button variant="primary" size="md" onClick={() => resolveNeedsYou(item.id)}>
            {ACTION_LABEL[item.action]}
          </Button>
          <Button
            variant="outline"
            size="md"
            style={{ borderColor: 'var(--mute)' }}
            onClick={() =>
              navigate({
                name: 'chat',
                projectId: project.id,
                departmentId: item.departmentId,
              })
            }
          >
            Reply in chat
          </Button>
        </Card>
      ))}

      {/* 4. Data from other projects */}
      {dataRequests.length > 0 && (
        <Card
          padding="18px 22px"
          style={{
            borderRadius: 'var(--r-card)',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              marginBottom: 8,
            }}
          >
            <Label as="h2">DATA FROM OTHER PROJECTS</Label>
            <Button variant="dashed" size="sm" onClick={() => {}}>
              + Link a project
            </Button>
          </div>
          {dataRequests.map((req) => {
            const view = DATA_STATUS_VIEW[req.status];
            return (
              <div
                key={req.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: '6px 14px',
                  padding: '10px 0',
                  borderTop: '1px solid var(--s3)',
                }}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="var(--grey)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                  <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
                </svg>
                <span style={{ flex: '1 1 360px', fontSize: 15, lineHeight: 1.4 }}>
                  <span style={{ color: 'var(--grey)' }}>{agentName(req.requestedBy)} asked</span>{' '}
                  {projectName(req.toProjectId)} <span style={{ color: 'var(--grey)' }}>for</span>{' '}
                  {req.what}
                </span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: view.color,
                  }}
                >
                  {view.text}
                </span>
              </div>
            );
          })}
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: 'var(--grey)',
              marginTop: 6,
            }}
          >
            The other project&apos;s lead decides what to share. Shared data is read-only.
          </span>
        </Card>
      )}

      {/* 5. Steps */}
      <section style={{ display: 'flex', flexDirection: 'column' }}>
        <Label as="h2" style={{ marginBottom: 14 }}>
          STEPS
        </Label>
        {project.steps.map((step) => {
          const st = stepState(state, project.id, step.departmentId);
          const prog = departmentProgress(state, project.id, step.departmentId);
          const lead = leadOf(state, step.departmentId);
          const stepTasks = state.tasks.filter(
            (t) => t.projectId === project.id && t.departmentId === step.departmentId,
          );
          const isOpen = !!expanded[step.departmentId];
          const allDone = prog.total > 0 && prog.done === prog.total;

          return (
            <Card
              key={step.departmentId}
              padding="16px 20px"
              style={{
                borderRadius: 22,
                border:
                  st === 'needs_you' ? '1px solid var(--red-line)' : '1px solid var(--s1)',
                marginBottom: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <RobotAvatar
                  size={44}
                  mood={STEP_MOOD[st]}
                  leader
                  badge={stepBadge(st)}
                />
                <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 15,
                      letterSpacing: '0.16em',
                    }}
                  >
                    {deptName(step.departmentId)}
                  </span>
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      color: 'var(--grey)',
                    }}
                  >
                    lead · {lead.name}
                  </span>
                </span>
                <StatusText status={st} />
                <span style={{ flexGrow: 1 }} />
                <Button
                  variant="outline"
                  size="sm"
                  style={{ borderColor: 'var(--mute)' }}
                  onClick={() =>
                    navigate({
                      name: 'chat',
                      projectId: project.id,
                      departmentId: step.departmentId,
                    })
                  }
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
                  </svg>
                  Chat with {lead.name}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  aria-expanded={isOpen}
                  onClick={() => toggleStep(step.departmentId)}
                >
                  {isOpen ? 'Hide tasks' : 'Show tasks'}
                </Button>
              </div>

              <span style={{ fontSize: 16, lineHeight: 1.45, color: 'var(--fg2)' }}>
                {step.summary}
              </span>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: 'var(--grey)',
                }}
              >
                <span style={{ whiteSpace: 'nowrap', color: allDone ? 'var(--green)' : 'var(--grey)' }}>
                  {prog.done} of {prog.total} tasks done
                </span>
                <span style={{ flex: '0 1 200px', minWidth: 0, display: 'flex' }}>
                  <DotBar progress={prog} dots={20} size={6} />
                </span>
              </div>

              {isOpen && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    borderTop: '1px solid var(--s3)',
                    paddingTop: 12,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 13,
                  }}
                >
                  {stepTasks.map((task) => (
                    <div key={task.id} style={{ display: 'flex', gap: 10 }}>
                      <span style={{ width: 14, flex: '0 0 14px' }}>
                        <StatusIcon status={task.status} />
                      </span>
                      <span
                        style={{
                          flex: '1 1 auto',
                          color: task.status === 'done' ? 'var(--grey)' : 'var(--fg)',
                        }}
                      >
                        {task.title}
                      </span>
                      <span style={{ color: 'var(--grey)' }}>{agentName(task.assigneeId)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </section>
    </div>
  );
}
