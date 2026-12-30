import type { CSSProperties } from 'react';
import { Button, Card, DotBar, DotTitle, KeyHint, Label, StatusIcon } from '../components';
import {
  openProposal,
  projectHeadline,
  projectProgress,
  projectState,
  stepState,
} from '../store/selectors';
import { useFactory } from '../store/store';
import type { NeedsYouAction, ProjectState, TaskStatus } from '../types';
import { ACTION_LABEL, needsYouRoute } from './shared';

const STATE_ORDER: Record<ProjectState, number> = {
  needs_you: 0,
  working: 1,
  planning: 2,
  review: 3,
  done: 4,
};

const STATE_META: Record<ProjectState, { label: string; color: string }> = {
  needs_you: { label: 'NEEDS YOU', color: 'var(--red-text)' },
  working: { label: 'WORKING', color: 'var(--fg)' },
  planning: { label: 'PLANNING', color: 'var(--grey)' },
  review: { label: 'REVIEW', color: 'var(--fg)' },
  done: { label: 'DONE', color: 'var(--green)' },
};

const STEP_COLOR: Record<TaskStatus, string> = {
  done: 'var(--green)',
  working: 'var(--fg)',
  needs_you: 'var(--red-text)',
  waiting: 'var(--grey)',
};

/** On Home the button opens the project, so it does not promise to act right away. */
const HOME_LABEL: Partial<Record<NeedsYouAction, string>> = { upload: 'Upload', retry: 'Look' };

function getGreeting(hour: number): string {
  if (hour < 12) return 'GOOD MORNING,';
  if (hour < 18) return 'GOOD AFTERNOON,';
  return 'GOOD EVENING,';
}

function formatDateLabel(now: Date): string {
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
  const day = now.getDate();
  const month = now.toLocaleDateString('en-US', { month: 'long' }).toUpperCase();
  return `${weekday} · ${day} ${month}`;
}

function formatAge(createdAt: string, now: Date): string {
  const created = new Date(createdAt);
  const startToday = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const startCreated = Date.UTC(created.getUTCFullYear(), created.getUTCMonth(), created.getUTCDate());
  const diffDays = Math.floor((startToday - startCreated) / 86_400_000);
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return '1 day';
  return `${diffDays} days`;
}

function formatDeptName(name: string): string {
  if (!name) return '';
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}

const cardButtonStyle: CSSProperties = {
  display: 'block',
  width: '100%',
  height: '100%',
  padding: 0,
  margin: 0,
  border: 'none',
  background: 'none',
  color: 'inherit',
  textAlign: 'left',
  borderRadius: 'var(--r-card-lg)',
};

export default function Home() {
  const d = useFactory((s) => s);
  const navigate = useFactory((s) => s.navigate);

  const now = new Date();
  const greeting = getGreeting(now.getHours());
  const dateLabel = formatDateLabel(now);

  const sortedProjects = [...d.projects].sort((a, b) => {
    const orderA = STATE_ORDER[projectState(d, a.id)];
    const orderB = STATE_ORDER[projectState(d, b.id)];
    return orderA - orderB;
  });

  const projectNameById = new Map(d.projects.map((p) => [p.id, p.name]));
  const deptById = new Map(d.departments.map((dept) => [dept.id, dept]));

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 1120,
        margin: '0 auto',
        padding: '28px 32px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 40,
      }}
    >
      <header
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 24,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Label style={{ letterSpacing: '0.18em' }}>{dateLabel}</Label>
          <DotTitle size={56}>
            {greeting}
            <br />
            <span style={{ color: 'var(--grey)' }}>PYAMWONG.</span>
          </DotTitle>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => navigate({ name: 'new' })}
          style={{
            minHeight: 48,
            padding: '0 24px',
            fontSize: 14,
            letterSpacing: '0.06em',
          }}
        >
          + NEW PROJECT
        </Button>
      </header>

      {d.needsYou.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Label
            as="h2"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 13,
              letterSpacing: '0.18em',
              color: 'var(--fg)',
            }}
          >
            <span
              className="live"
              aria-hidden="true"
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: 'var(--red)',
              }}
            />
            {`NEEDS YOU · ${d.needsYou.length}`}
          </Label>

          <Card
            padding="8px 20px"
            style={{
              border: '1px solid var(--red-line)',
              borderRadius: 'var(--r-card)',
            }}
          >
            {d.needsYou.map((item, idx) => {
              const projectName = projectNameById.get(item.projectId) ?? item.projectId;
              const isLast = idx === d.needsYou.length - 1;
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: '12px 18px',
                    padding: '14px 0',
                    borderBottom: isLast ? undefined : '1px solid var(--s3)',
                  }}
                >
                  <span style={{ flex: '1 1 420px', fontSize: 17, lineHeight: 1.4 }}>
                    <span style={{ color: 'var(--grey)' }}>{projectName} ·</span> {item.text}
                  </span>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => navigate(needsYouRoute(item) ?? { name: 'project', projectId: item.projectId })}
                    style={{ fontWeight: 400 }}
                  >
                    {HOME_LABEL[item.action] ?? ACTION_LABEL[item.action]}
                  </Button>
                </div>
              );
            })}
          </Card>
        </section>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <Label
          as="h2"
          style={{
            fontSize: 13,
            letterSpacing: '0.18em',
          }}
        >
          {`PROJECTS · ${sortedProjects.length}`}
        </Label>

        {sortedProjects.length === 0 && (
          <Card style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
            <span style={{ flex: '1 1 320px', fontSize: 18, lineHeight: 1.5 }}>
              No projects yet. Import a folder and an agent reads it, or start from a brief.
            </span>
            <Button variant="outline" onClick={() => navigate({ name: 'import' })}>Import a folder</Button>
          </Card>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 16,
          }}
        >
          {sortedProjects.map((project) => {
            const pState = projectState(d, project.id);
            const meta = STATE_META[pState];
            const progress = projectProgress(d, project.id);
            const headline = projectHeadline(d, project.id);
            const age = formatAge(project.createdAt, now);
            const proposal = openProposal(d, project.id);

            const stepStatuses = project.steps.map((step) => ({
              departmentId: step.departmentId,
              name: formatDeptName(deptById.get(step.departmentId)?.name ?? step.departmentId),
              status: stepState(d, project.id, step.departmentId),
            }));

            const firstNotDoneIdx = stepStatuses.findIndex((s) => s.status !== 'done');
            const stepText =
              firstNotDoneIdx === -1
                ? 'All steps done'
                : `Step ${firstNotDoneIdx + 1} of ${stepStatuses.length}`;

            return (
              <button
                key={project.id}
                type="button"
                onClick={() => navigate({ name: 'project', projectId: project.id })}
                style={cardButtonStyle}
              >
                <Card
                  style={{
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 18,
                  }}
                >
                  <span
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      letterSpacing: '0.16em',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        color: meta.color,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: meta.color,
                        }}
                      />
                      {meta.label}
                    </span>
                    <span style={{ color: 'var(--grey)' }}>{age}</span>
                  </span>

                  <span style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ fontSize: 24, lineHeight: 1.2, color: 'var(--fg)' }}>
                      {project.name}
                    </span>
                    <span style={{ fontSize: 15, lineHeight: 1.45, color: 'var(--fg2)' }}>
                      {headline}
                    </span>
                    {proposal && (
                      <span
                        style={{
                          alignSelf: 'flex-start',
                          display: 'inline-flex',
                          alignItems: 'center',
                          border: '1px solid var(--red-line)',
                          borderRadius: 'var(--r-pill)',
                          padding: '3px 10px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 11,
                          color: 'var(--red-text)',
                        }}
                      >
                        {`Direction v${proposal.version} to review`}
                      </span>
                    )}
                  </span>

                  <span
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 8,
                      fontFamily: 'var(--font-mono)',
                      fontSize: 12,
                    }}
                  >
                    {stepStatuses.map((step, i) => (
                      <span
                        key={step.departmentId}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                      >
                        {i > 0 && (
                          <span
                            aria-hidden="true"
                            style={{
                              width: 14,
                              borderTop: '2px dotted var(--mute)',
                            }}
                          />
                        )}
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            color: STEP_COLOR[step.status],
                          }}
                        >
                          <StatusIcon status={step.status} />
                          {step.name}
                        </span>
                      </span>
                    ))}
                  </span>

                  <span
                    style={{
                      marginTop: 'auto',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      borderTop: '1px solid var(--s3)',
                      paddingTop: 14,
                    }}
                  >
                    <span
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                        fontFamily: 'var(--font-mono)',
                        fontSize: 12,
                        color: 'var(--grey)',
                      }}
                    >
                      <span>{stepText}</span>
                      <span style={{ color: 'var(--green)' }}>
                        {`${progress.done} of ${progress.total} tasks done`}
                      </span>
                    </span>
                    <DotBar progress={progress} dots={30} />
                  </span>
                </Card>
              </button>
            );
          })}
        </div>
      </section>

      <footer
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'flex-end',
          gap: 18,
        }}
      >
        <KeyHint keys="n" label="new project" />
        <KeyHint keys="ctrl+p" label="commands" />
      </footer>
    </div>
  );
}
