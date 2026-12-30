import { useState } from 'react';
import { modelLabel } from '../catalog';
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
  openProposal,
  projectHeadline,
  projectProgress,
  stepState,
} from '../store/selectors';
import { useFactory } from '../store/store';
import type { ContextItem, DataRequestStatus, TaskStatus } from '../types';
import { ProjectSettings, WorkActions } from './ProjectWork';
import { ACTION_LABEL, needsYouRoute } from './shared';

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

function formatImportDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function Project() {
  const state = useFactory((s) => s);
  const { route, navigate, resolveNeedsYou } = state;
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [expandedFiles, setExpandedFiles] = useState<Record<string, boolean>>({});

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

  const real = project.run !== undefined; // mock projects have no run state
  const progress = projectProgress(state, project.id);
  const headline = projectHeadline(state, project.id);
  const needsYouItems = state.needsYou.filter((n) => n.projectId === project.id);
  const dataRequests = dataRequestsFor(state, project.id);
  const proposal = openProposal(state, project.id);

  const agentName = (id: string) => state.agents.find((a) => a.id === id)?.name ?? id;
  const deptName = (id: string) =>
    state.departments.find((d) => d.id === id)?.name ?? id.toUpperCase();
  const projectName = (id: string) => state.projects.find((p) => p.id === id)?.name ?? id;

  const toggleStep = (departmentId: string) => {
    setExpanded((prev) => ({ ...prev, [departmentId]: !prev[departmentId] }));
  };

  const toggleFilesGroup = (groupKey: string) => {
    setExpandedFiles((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const source = project.source;
  const showFolderCard = Boolean(source);
  const gitLine = source?.git
    ? [source.git.remote, source.git.branch].filter(Boolean).join(' · ')
    : '';

  const contextGroups: { key: string; label: string; items: ContextItem[] }[] = [];
  if (project.context.length > 0) {
    const byDept = new Map<string, ContextItem[]>();
    const projectItems: ContextItem[] = [];
    for (const item of project.context) {
      if (item.departmentId) {
        const list = byDept.get(item.departmentId);
        if (list) list.push(item);
        else byDept.set(item.departmentId, [item]);
      } else {
        projectItems.push(item);
      }
    }
    const seen = new Set<string>();
    for (const step of project.steps) {
      const items = byDept.get(step.departmentId);
      if (items && items.length > 0) {
        contextGroups.push({ key: step.departmentId, label: deptName(step.departmentId), items });
        seen.add(step.departmentId);
      }
    }
    for (const [deptId, items] of byDept) {
      if (!seen.has(deptId) && items.length > 0) {
        contextGroups.push({ key: deptId, label: deptName(deptId), items });
      }
    }
    if (projectItems.length > 0) {
      contextGroups.push({ key: '__project__', label: 'PROJECT', items: projectItems });
    }
  }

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
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {real && <WorkActions project={project} />}
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate({ name: 'room', projectId: project.id })}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            Project room
          </Button>
          {proposal && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                border: '1px solid var(--red-line)',
                borderRadius: 'var(--r-pill)',
                padding: '4px 10px',
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                color: 'var(--red-text)',
              }}
            >
              {`Direction v${proposal.version} waits for you`}
            </span>
          )}
        </div>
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
              {real ? (
                <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 28 }}>
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => state.toggleDoneWhen(project.id, item.id)}
                    style={{ width: 18, height: 18, marginTop: 3, flex: '0 0 18px', ['--check' as string]: 'var(--green)' }}
                  />
                  {item.text}
                </label>
              ) : (
                <>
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
                </>
              )}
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
          <Button variant="primary" size="md" onClick={() => {
            const to = needsYouRoute(item);
            if (to) navigate(to);
            else resolveNeedsYou(item.id);
          }}>
            {ACTION_LABEL[item.action]}
          </Button>
          {item.action === 'retry' && item.taskId && (
            <Button
              variant="outline"
              size="md"
              onClick={() => navigate({ name: 'task', projectId: project.id, taskId: item.taskId! })}
            >
              Open task
            </Button>
          )}
          {!item.taskId && !['retry', 'facts', 'content'].includes(item.action) && (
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
          )}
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

      {/* 4b. Project folder (imported projects / project context) */}
      {showFolderCard && (
        <Card
          padding="18px 22px"
          style={{
            borderRadius: 'var(--r-card)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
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
            <Label as="h2">PROJECT FOLDER</Label>
            {source && (
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  color: 'var(--grey)',
                  border: '1px solid var(--s4)',
                  borderRadius: 'var(--r-pill)',
                  padding: '3px 10px',
                }}
              >
                {project.site ? 'takes articles' : 'read-only'}
              </span>
            )}
          </div>

          {source && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {source.folders.map((folder, index) => (
                <div
                  key={`${folder.path}-${index}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    fontFamily: 'var(--font-mono)',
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
                    strokeLinejoin="round"
                    aria-hidden="true"
                    style={{ flex: '0 0 16px' }}
                  >
                    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                  </svg>
                  <span style={{ fontSize: 14, color: 'var(--fg)', wordBreak: 'break-all' }}>
                    {folder.path}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--grey)' }}>{folder.role}</span>
                </div>
              ))}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: 'var(--grey)',
                }}
              >
                {gitLine && <span>git {gitLine}</span>}
                <span>
                  plan by {modelLabel(source.dispatcher.model)} · {source.dispatcher.effort} ·
                  imported {formatImportDate(source.importedAt)}
                </span>
              </div>
            </div>
          )}

          {contextGroups.length > 0 && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                borderTop: source ? '1px solid var(--s3)' : undefined,
                paddingTop: source ? 12 : 0,
              }}
            >
              <Label as="h3" style={{ fontSize: 11 }}>
                FILES SHARED WITH EACH DEPARTMENT
              </Label>
              {contextGroups.map((group) => {
                const isAll = !!expandedFiles[group.key];
                const visible = isAll ? group.items : group.items.slice(0, 6);
                const hasMore = group.items.length > 6;
                return (
                  <div
                    key={group.key}
                    style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
                  >
                    <Label style={{ fontSize: 11 }}>{group.label}</Label>
                    {visible.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          fontFamily: 'var(--font-mono)',
                          fontSize: 13,
                        }}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="var(--grey)"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          style={{ flex: '0 0 14px' }}
                        >
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <path d="M14 2v6h6" />
                        </svg>
                        <span style={{ color: 'var(--fg)', wordBreak: 'break-all' }}>
                          {item.title}
                        </span>
                        <span style={{ fontSize: 12, color: 'var(--grey)' }}>{item.author}</span>
                      </div>
                    ))}
                    {hasMore && (
                      <div style={{ alignSelf: 'flex-start' }}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleFilesGroup(group.key)}
                        >
                          {isAll ? 'Show less' : `Show all ${group.items.length}`}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {source && (
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                color: 'var(--grey)',
              }}
            >
              {project.site
                ? 'Agents only read this folder. When you approve an article, the app adds it to articles/ and commits it. It never pushes.'
                : 'Agents only read this folder. Nothing here is changed.'}
            </span>
          )}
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
                        {real ? (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                task.contentId
                                  ? { name: 'draft', projectId: project.id, contentId: task.contentId }
                                  : { name: 'task', projectId: project.id, taskId: task.id },
                              )
                            }
                            style={{ background: 'none', border: 'none', padding: '4px 0', color: 'inherit', textAlign: 'left', textDecoration: 'underline', textDecorationColor: 'var(--mute)', textUnderlineOffset: 4 }}
                          >
                            {task.title}
                          </button>
                        ) : (
                          task.title
                        )}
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
      {real && <ProjectSettings key={project.id} project={project} />}
    </div>
  );
}
