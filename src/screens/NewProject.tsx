import { useState, type CSSProperties } from 'react';
import { Button, Card, DotTitle, Label, RobotAvatar } from '../components';
import type { DepartmentSuggestion } from '../store/api';
import { useFactory } from '../store/store';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export default function NewProject() {
  const projects = useFactory((s) => s.projects);
  const departments = useFactory((s) => s.departments);
  const suggestDepartments = useFactory((s) => s.suggestDepartments);
  const createProject = useFactory((s) => s.createProject);
  const navigate = useFactory((s) => s.navigate);

  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [doneItems, setDoneItems] = useState<string[]>(['']);
  const [linkedIds, setLinkedIds] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<DepartmentSuggestion[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const fieldStyle = (fieldKey: string): CSSProperties => ({
    background: 'var(--s2)',
    color: 'var(--fg)',
    border: 'none',
    borderLeft: `3px solid ${focusedField === fieldKey ? 'var(--red)' : 'var(--s4)'}`,
    padding: '14px 18px',
    fontFamily: 'var(--font-mono)',
    fontSize: 15,
    lineHeight: 1.6,
    width: '100%',
    boxSizing: 'border-box',
    outline: 'none',
  });

  const canNext =
    name.trim().length > 0 &&
    doneItems.length >= 1 &&
    doneItems.every((item) => item.trim().length > 0);

  const selectedCount = suggestions.filter((s) => selected[s.departmentId]).length;

  const linkedProjects = linkedIds
    .map((id) => projects.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const linkableProjects = projects.filter((p) => !linkedIds.includes(p.id));

  function handleAddDoneItem() {
    setDoneItems((prev) => [...prev, '']);
  }

  function handleChangeDoneItem(index: number, value: string) {
    setDoneItems((prev) => prev.map((item, i) => (i === index ? value : item)));
  }

  function handleRemoveDoneItem(index: number) {
    setDoneItems((prev) => prev.filter((_, i) => i !== index));
  }

  function handleNext() {
    if (!canNext) return;
    const trimmedDone = doneItems.map((item) => item.trim());
    const result = suggestDepartments({
      name: name.trim(),
      goal: goal.trim(),
      doneWhen: trimmedDone,
    });
    const nextSelected: Record<string, boolean> = {};
    for (const s of result) {
      nextSelected[s.departmentId] = true;
    }
    setSuggestions(result);
    setSelected(nextSelected);
    setStep(2);
  }

  function handleToggleDept(departmentId: string) {
    setSelected((prev) => ({ ...prev, [departmentId]: !prev[departmentId] }));
  }

  function handleStart() {
    const departmentIds = suggestions
      .map((s) => s.departmentId)
      .filter((id) => selected[id]);
    if (departmentIds.length === 0) return;

    const projectId = createProject({
      name: name.trim(),
      goal: goal.trim(),
      doneWhen: doneItems.map((item) => item.trim()).filter(Boolean),
      departmentIds,
      linkedProjectIds: linkedIds,
      attachments: [],
    });
    navigate({ name: 'project', projectId });
  }

  let runningNum = 0;

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 1120,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 28,
        padding: '24px 0',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
          textAlign: 'center',
        }}
      >
        <DotTitle size={64} as="h1">
          NEW PROJECT
        </DotTitle>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            letterSpacing: '0.14em',
          }}
        >
          <span style={{ color: step === 1 ? 'var(--fg)' : 'var(--grey)' }}>1 BRIEF</span>
          <span style={{ width: 32, borderTop: '2px dotted var(--mute)' }} />
          <span style={{ color: step === 2 ? 'var(--fg)' : 'var(--grey)' }}>
            2 DEPARTMENTS
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ name: 'import' })}
          style={{ fontSize: 13, color: 'var(--grey)' }}
        >
          or import a project folder →
        </Button>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 28,
          alignItems: 'flex-start',
        }}
      >
        <div style={{ flex: '1 1 560px', minWidth: 0 }}>
          {step === 1 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label
                  htmlFor="what"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    letterSpacing: '0.16em',
                    color: 'var(--grey)',
                  }}
                >
                  WHAT IS THE WORK?
                </label>
                <input
                  id="what"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onFocus={() => setFocusedField('what')}
                  onBlur={() => setFocusedField(null)}
                  style={fieldStyle('what')}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label
                  htmlFor="goal"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    letterSpacing: '0.16em',
                    color: 'var(--grey)',
                  }}
                >
                  WHY? THE GOAL
                </label>
                <textarea
                  id="goal"
                  rows={2}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  onFocus={() => setFocusedField('goal')}
                  onBlur={() => setFocusedField(null)}
                  style={{ ...fieldStyle('goal'), resize: 'vertical' }}
                />
              </div>

              <div
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                role="group"
                aria-labelledby="donelbl"
              >
                <span
                  id="donelbl"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    letterSpacing: '0.16em',
                    color: 'var(--grey)',
                  }}
                >
                  DONE WHEN · one checkable item per line
                </span>
                {doneItems.map((item, idx) => {
                  const key = `done-${idx}`;
                  return (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span
                        style={{
                          fontFamily: 'var(--font-dot)',
                          fontWeight: 900,
                          fontSize: 20,
                          width: 32,
                          flex: '0 0 32px',
                          color: 'var(--grey)',
                        }}
                      >
                        {pad2(idx + 1)}
                      </span>
                      <input
                        type="text"
                        aria-label={`Done-when item ${idx + 1}`}
                        value={item}
                        onChange={(e) => handleChangeDoneItem(idx, e.target.value)}
                        onFocus={() => setFocusedField(key)}
                        onBlur={() => setFocusedField(null)}
                        placeholder="e.g. Landing page is live at /v2"
                        style={{ ...fieldStyle(key), flex: '1 1 auto', minWidth: 0 }}
                      />
                      <button
                        type="button"
                        aria-label={`Remove item ${idx + 1}`}
                        onClick={() => handleRemoveDoneItem(idx)}
                        style={{
                          width: 44,
                          height: 44,
                          flex: '0 0 44px',
                          borderRadius: '50%',
                          border: '1px solid var(--s4)',
                          background: 'transparent',
                          color: 'var(--grey)',
                          fontSize: 18,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
                <Button
                  variant="dashed"
                  size="sm"
                  onClick={handleAddDoneItem}
                  style={{
                    alignSelf: 'flex-start',
                    marginLeft: 42,
                    minHeight: 40,
                    padding: '0 16px',
                    fontSize: 13,
                  }}
                >
                  + Add item
                </Button>
              </div>

              <div
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                role="group"
                aria-labelledby="linkslbl"
              >
                <span
                  id="linkslbl"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    letterSpacing: '0.16em',
                    color: 'var(--grey)',
                  }}
                >
                  USE DATA FROM OTHER PROJECTS · optional
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  {linkedProjects.map((proj) => (
                    <span
                      key={proj.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        minHeight: 40,
                        padding: '0 6px 0 14px',
                        borderRadius: 'var(--r-pill)',
                        background: 'var(--s2)',
                        border: '1px solid var(--s4)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 13,
                      }}
                    >
                      <svg
                        width={14}
                        height={14}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="var(--grey)"
                        strokeWidth={2}
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                        <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
                      </svg>
                      {proj.name}
                      <button
                        type="button"
                        aria-label={`Remove ${proj.name}`}
                        onClick={() =>
                          setLinkedIds((prev) => prev.filter((id) => id !== proj.id))
                        }
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: '50%',
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--grey)',
                          fontSize: 16,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {linkableProjects.map((proj) => (
                    <Button
                      key={proj.id}
                      variant="dashed"
                      size="sm"
                      onClick={() => setLinkedIds((prev) => [...prev, proj.id])}
                      style={{
                        minHeight: 40,
                        padding: '0 14px',
                        fontSize: 13,
                        color: 'var(--fg3)',
                      }}
                    >
                      + {proj.name}
                    </Button>
                  ))}
                </div>
                <span style={{ fontSize: 13, color: 'var(--grey)' }}>
                  Agents can also ask other projects for data while they work. You will see it on
                  the project page.
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 14,
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 13,
                    color: 'var(--grey)',
                  }}
                >
                  <span style={{ color: 'var(--fg)' }}>@</span> attach files · coming in a later phase
                </span>
                <Button
                  variant="primary"
                  size="md"
                  disabled={!canNext}
                  onClick={handleNext}
                  style={{
                    minHeight: 48,
                    padding: '0 24px',
                    fontSize: 14,
                    opacity: canNext ? 1 : 0.4,
                  }}
                >
                  Next: departments →
                </Button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <p
                style={{
                  margin: 0,
                  fontSize: 18,
                  lineHeight: 1.5,
                  color: 'var(--fg2)',
                  textAlign: 'center',
                }}
              >
                The dispatcher read your brief and suggests this order. Untick a department to
                leave it out.
              </p>

              <Card padding="8px 20px" style={{ borderRadius: 'var(--r-card)' }}>
                {suggestions.map((s, idx) => {
                  const dept = departments.find((d) => d.id === s.departmentId);
                  const deptName = dept ? dept.name : s.departmentId.toUpperCase();
                  const isChecked = Boolean(selected[s.departmentId]);
                  if (isChecked) runningNum += 1;
                  const numLabel = isChecked ? pad2(runningNum) : '--';
                  const isLast = idx === suggestions.length - 1;

                  return (
                    <label
                      key={s.departmentId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 16,
                        padding: '16px 0',
                        borderBottom: isLast ? 'none' : '1px solid var(--s3)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleDept(s.departmentId)}
                        style={{
                          width: 20,
                          height: 20,
                          accentColor: 'var(--red)',
                          flex: '0 0 auto',
                        }}
                      />
                      <span
                        style={{
                          fontFamily: 'var(--font-dot)',
                          fontWeight: 900,
                          fontSize: 26,
                          width: 40,
                          flex: '0 0 40px',
                          color: isChecked ? 'var(--fg)' : 'var(--grey)',
                        }}
                      >
                        {numLabel}
                      </span>
                      <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 14,
                            letterSpacing: '0.16em',
                            color: 'var(--fg)',
                          }}
                        >
                          {deptName}
                        </span>
                        <span style={{ fontSize: 15, color: 'var(--fg3)' }}>{s.reason}</span>
                      </span>
                    </label>
                  );
                })}
              </Card>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <Button
                  variant="outline"
                  size="md"
                  onClick={() => setStep(1)}
                  style={{ minHeight: 48, padding: '0 22px', fontSize: 14 }}
                >
                  ← Brief
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  disabled={selectedCount === 0}
                  onClick={handleStart}
                  style={{
                    minHeight: 48,
                    padding: '0 24px',
                    fontSize: 14,
                    opacity: selectedCount > 0 ? 1 : 0.4,
                  }}
                >
                  Start project ⏎
                </Button>
              </div>
            </div>
          )}
        </div>

        <aside
          style={{
            flex: '1 1 320px',
            maxWidth: 400,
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
              gap: 14,
              textAlign: 'center',
            }}
          >
            <div
              style={{
                position: 'relative',
                width: 150,
                height: 150,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg
                width={150}
                height={150}
                viewBox="0 0 160 160"
                aria-hidden="true"
                style={{ position: 'absolute', inset: 0 }}
              >
                <circle
                  cx={80}
                  cy={80}
                  r={74}
                  fill="none"
                  stroke="var(--mute)"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeDasharray="0 9"
                />
                <circle
                  cx={80}
                  cy={80}
                  r={62}
                  fill="none"
                  stroke="var(--s4)"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeDasharray="0 6"
                />
              </svg>
              <RobotAvatar size={80} mood="working" leader />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 13,
                  letterSpacing: '0.18em',
                  color: 'var(--fg)',
                }}
              >
                DISPATCHER
              </span>
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  color: 'var(--grey)',
                }}
              >
                Claude Sonnet 5.5 · medium
              </span>
            </div>
            <p
              style={{
                margin: 0,
                background: 'var(--s2)',
                borderRadius: 16,
                padding: '14px 16px',
                fontSize: 15,
                lineHeight: 1.5,
                color: 'var(--fg2)',
                textAlign: 'left',
              }}
            >
              Tell me what you want and how we will know it is done. I will pick the departments
              for you.
            </p>
          </Card>

          <Card
            padding="22px 24px"
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <Label style={{ fontSize: 11 }}>WHAT HAPPENS NEXT</Label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span
                style={{
                  fontFamily: 'var(--font-dot)',
                  fontWeight: 900,
                  fontSize: 24,
                  width: 36,
                  color: step === 1 ? 'var(--fg)' : 'var(--grey)',
                }}
              >
                01
              </span>
              <span style={{ fontSize: 15, color: step === 1 ? 'var(--fg)' : 'var(--fg3)' }}>
                You write the brief
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span
                style={{
                  fontFamily: 'var(--font-dot)',
                  fontWeight: 900,
                  fontSize: 24,
                  width: 36,
                  color: step === 2 ? 'var(--fg)' : 'var(--grey)',
                }}
              >
                02
              </span>
              <span style={{ fontSize: 15, color: step === 2 ? 'var(--fg)' : 'var(--fg3)' }}>
                I suggest the departments
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span
                style={{
                  fontFamily: 'var(--font-dot)',
                  fontWeight: 900,
                  fontSize: 24,
                  width: 36,
                  color: 'var(--grey)',
                }}
              >
                03
              </span>
              <span style={{ fontSize: 15, color: 'var(--fg3)' }}>
                Each lead plans the tasks
              </span>
            </div>
          </Card>

          <Card
            padding="22px 24px"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              fontSize: 14,
              lineHeight: 1.45,
            }}
          >
            <Label style={{ fontSize: 11 }}>A GOOD DONE-WHEN ITEM</Label>
            <div style={{ display: 'flex', gap: 10 }}>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--green)' }}>✓</span>
              <span>Landing page is live at /v2 with a working form</span>
            </div>
            <div style={{ display: 'flex', gap: 10, color: 'var(--fg3)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--red-text)' }}>✕</span>
              <span>Make a nice landing page</span>
            </div>
            <span style={{ fontSize: 13, color: 'var(--grey)' }}>
              Each item can be checked with a yes or no.
            </span>
          </Card>
        </aside>
      </div>
    </div>
  );
}
