import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { modelLabel } from '../catalog';
import { Button, Card, DotTitle, Label, RobotAvatar } from '../components';
import {
  DISPATCHER,
  canImport,
  pickFolder,
  resolvePlanFile,
  runDispatcher,
  scanFolder,
  type DispatchPlan,
  type FolderScan,
} from '../native/import';
import { siteInfo } from '../native/work';
import { useFactory } from '../store/store';

type Phase = 'folders' | 'reading' | 'review';
type FolderRole = 'main' | 'assets';

interface FolderTarget {
  path: string;
  role: FolderRole;
}

interface ScanRow {
  path: string;
  role: FolderRole;
  status: 'pending' | 'scanning' | 'done';
  scan?: FolderScan;
}

interface EditableTask {
  title: string;
  assigneeId: string;
}

interface EditableStep {
  departmentId: string;
  reason: string;
  summary: string;
  included: boolean;
  tasks: EditableTask[];
}

interface EditableFile {
  departmentId: string;
  path: string;
  absPath: string;
  why: string;
  included: boolean;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export default function ImportProject() {
  const departments = useFactory((s) => s.departments);
  const agents = useFactory((s) => s.agents);
  const importProject = useFactory((s) => s.importProject);
  const navigate = useFactory((s) => s.navigate);

  const importAvailable = canImport();

  const [phase, setPhase] = useState<Phase>('folders');
  const [mainFolder, setMainFolder] = useState('');
  const [assetFolders, setAssetFolders] = useState<string[]>([]);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Reading phase state
  const [scanRows, setScanRows] = useState<ScanRow[]>([]);
  const [completedScans, setCompletedScans] = useState<FolderScan[]>([]);
  const [folderTargets, setFolderTargets] = useState<FolderTarget[]>([]);
  const [dispatching, setDispatching] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [readError, setReadError] = useState<string | null>(null);
  const runIdRef = useRef(0);

  // Review phase state
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [doneWhen, setDoneWhen] = useState<string[]>([]);
  const [steps, setSteps] = useState<EditableStep[]>([]);
  const [files, setFiles] = useState<EditableFile[]>([]);

  useEffect(() => {
    if (!dispatching) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [dispatching]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
    };
  }, []);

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

  function applyPlan(plan: DispatchPlan, scans: FolderScan[]) {
    setName(plan.name);
    setGoal(plan.goal);
    setDoneWhen(plan.doneWhen.length > 0 ? [...plan.doneWhen] : ['']);
    setSteps(
      plan.steps.map((step) => {
        const deptAgents = agents.filter((a) => a.departmentId === step.departmentId);
        const lead =
          deptAgents.find((a) => a.role === 'leader') ?? deptAgents[0];
        const fallbackId = lead ? lead.id : '';
        return {
          departmentId: step.departmentId,
          reason: step.reason,
          summary: step.summary,
          included: true,
          tasks: step.tasks.map((t) => {
            const valid = deptAgents.some((a) => a.id === t.assigneeId);
            return {
              title: t.title,
              assigneeId: valid ? t.assigneeId : fallbackId,
            };
          }),
        };
      }),
    );

    const resolved: EditableFile[] = [];
    for (const file of plan.files) {
      const absPath = resolvePlanFile(scans, file.path);
      if (absPath !== null) {
        resolved.push({
          departmentId: file.departmentId,
          path: file.path,
          absPath,
          why: file.why,
          included: true,
        });
      }
    }
    setFiles(resolved);
  }

  async function startReading() {
    const trimmedMain = mainFolder.trim();
    if (!trimmedMain) return;

    const targets: FolderTarget[] = [
      { path: trimmedMain, role: 'main' },
      ...assetFolders
        .map((p) => p.trim())
        .filter(Boolean)
        .map((path) => ({ path, role: 'assets' as const })),
    ];

    const myRunId = runIdRef.current + 1;
    runIdRef.current = myRunId;

    setPhase('reading');
    setReadError(null);
    setDispatching(false);
    setElapsedSec(0);
    setFolderTargets(targets);
    setCompletedScans([]);
    setScanRows(
      targets.map((t, idx) => ({
        path: t.path,
        role: t.role,
        status: idx === 0 ? 'scanning' : 'pending',
      })),
    );

    const scans: FolderScan[] = [];
    try {
      for (let i = 0; i < targets.length; i += 1) {
        const target = targets[i];
        setScanRows((prev) =>
          prev.map((row, idx) =>
            idx === i ? { ...row, status: 'scanning' } : row,
          ),
        );
        const scan = await scanFolder(target.path);
        if (runIdRef.current !== myRunId) return;
        scans.push(scan);
        setScanRows((prev) =>
          prev.map((row, idx) =>
            idx === i ? { ...row, status: 'done', scan } : row,
          ),
        );
      }

      setCompletedScans(scans);
      setDispatching(true);
      const plan = await runDispatcher(scans, departments, agents);
      if (runIdRef.current !== myRunId) return;
      setDispatching(false);
      applyPlan(plan, scans);
      setPhase('review');
    } catch (err) {
      if (runIdRef.current !== myRunId) return;
      setDispatching(false);
      setReadError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleBrowseMain() {
    const picked = await pickFolder();
    if (picked) setMainFolder(picked);
  }

  async function handleBrowseAsset(idx: number) {
    const picked = await pickFolder();
    if (picked) {
      setAssetFolders((prev) => prev.map((p, i) => (i === idx ? picked : p)));
    }
  }

  function handleAddAsset() {
    setAssetFolders((prev) => [...prev, '']);
  }

  function handleRemoveAsset(idx: number) {
    setAssetFolders((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleBackToFolders() {
    runIdRef.current += 1;
    setDispatching(false);
    setReadError(null);
    setPhase('folders');
  }

  async function handleStartProject() {
    const activeSteps = steps.filter((s) => s.included);
    const trimmedDone = doneWhen.map((d) => d.trim()).filter(Boolean);
    if (!name.trim() || trimmedDone.length === 0 || activeSteps.length === 0) {
      return;
    }

    const activeDeptIds = new Set(activeSteps.map((s) => s.departmentId));
    const mainScan = completedScans[0];
    const git =
      mainScan?.git && (mainScan.git.remote || mainScan.git.branch)
        ? {
            ...(mainScan.git.remote ? { remote: mainScan.git.remote } : {}),
            ...(mainScan.git.branch ? { branch: mainScan.git.branch } : {}),
          }
        : undefined;

    const site = mainScan ? await siteInfo(mainScan.path).then((i) => i.isSite, () => false) : false;
    const projectId = importProject({
      site,
      name: name.trim(),
      goal: goal.trim(),
      doneWhen: trimmedDone,
      steps: activeSteps.map((s) => ({
        departmentId: s.departmentId,
        summary: s.summary,
        tasks: s.tasks
          .map((t) => ({ title: t.title.trim(), assigneeId: t.assigneeId }))
          .filter((t) => t.title.length > 0),
      })),
      files: files
        .filter((f) => f.included && activeDeptIds.has(f.departmentId))
        .map((f) => ({
          departmentId: f.departmentId,
          title: f.path,
          path: f.absPath,
        })),
      source: {
        folders: completedScans.map((scan, idx) => ({
          path: scan.path,
          role: folderTargets[idx]?.role ?? (idx === 0 ? 'main' : 'assets'),
        })),
        git,
        dispatcher: {
          model: DISPATCHER.model,
          effort: DISPATCHER.effort,
        },
      },
    });
    navigate({ name: 'project', projectId });
  }

  const canRead = importAvailable && mainFolder.trim().length > 0;
  const hasDoneItem = doneWhen.some((d) => d.trim().length > 0);
  const hasTickedStep = steps.some((s) => s.included);
  const canStart = name.trim().length > 0 && hasDoneItem && hasTickedStep;

  const sideActive =
    phase === 'folders' ? 1 : phase === 'reading' ? (dispatching ? 3 : 2) : 4;

  const mainScan = completedScans[0];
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
          IMPORT A PROJECT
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
          <span style={{ color: phase === 'folders' ? 'var(--fg)' : 'var(--grey)' }}>
            1 FOLDERS
          </span>
          <span style={{ width: 32, borderTop: '2px dotted var(--mute)' }} />
          <span style={{ color: phase === 'reading' ? 'var(--fg)' : 'var(--grey)' }}>
            2 READ
          </span>
          <span style={{ width: 32, borderTop: '2px dotted var(--mute)' }} />
          <span style={{ color: phase === 'review' ? 'var(--fg)' : 'var(--grey)' }}>
            3 REVIEW
          </span>
        </div>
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
          {phase === 'folders' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              {!importAvailable && (
                <Card tone="alert" padding="16px 20px">
                  <span style={{ fontSize: 15, color: 'var(--red-text)' }}>
                    Import works in the desktop app. Start it with pnpm tauri dev.
                  </span>
                </Card>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label
                  htmlFor="main-folder"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    letterSpacing: '0.16em',
                    color: 'var(--grey)',
                  }}
                >
                  MAIN FOLDER · the code
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input
                    id="main-folder"
                    aria-label="Main folder"
                    type="text"
                    value={mainFolder}
                    onChange={(e) => setMainFolder(e.target.value)}
                    onFocus={() => setFocusedField('main')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="/path/to/project"
                    style={{ ...fieldStyle('main'), flex: '1 1 auto', minWidth: 0 }}
                  />
                  <Button
                    variant="outline"
                    size="md"
                    onClick={handleBrowseMain}
                    style={{ flex: '0 0 auto', padding: '0 18px', fontSize: 13 }}
                  >
                    Browse…
                  </Button>
                </div>
              </div>

              <div
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                role="group"
                aria-labelledby="asset-folders-lbl"
              >
                <span
                  id="asset-folders-lbl"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    letterSpacing: '0.16em',
                    color: 'var(--grey)',
                  }}
                >
                  ASSET FOLDERS · optional · images, docs
                </span>
                {assetFolders.map((folder, idx) => {
                  const key = `asset-${idx}`;
                  return (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <input
                        type="text"
                        aria-label={`Asset folder ${idx + 1}`}
                        value={folder}
                        onChange={(e) =>
                          setAssetFolders((prev) =>
                            prev.map((p, i) => (i === idx ? e.target.value : p)),
                          )
                        }
                        onFocus={() => setFocusedField(key)}
                        onBlur={() => setFocusedField(null)}
                        placeholder="/path/to/assets"
                        style={{ ...fieldStyle(key), flex: '1 1 auto', minWidth: 0 }}
                      />
                      <Button
                        variant="outline"
                        size="md"
                        onClick={() => handleBrowseAsset(idx)}
                        style={{ flex: '0 0 auto', padding: '0 18px', fontSize: 13 }}
                      >
                        Browse…
                      </Button>
                      <button
                        type="button"
                        aria-label={`Remove asset folder ${idx + 1}`}
                        onClick={() => handleRemoveAsset(idx)}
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
                  onClick={handleAddAsset}
                  style={{
                    alignSelf: 'flex-start',
                    minHeight: 40,
                    padding: '0 16px',
                    fontSize: 13,
                  }}
                >
                  + Add folder
                </Button>
              </div>

              <span style={{ fontSize: 13, color: 'var(--grey)', lineHeight: 1.5 }}>
                AI Factory only reads these folders. It skips .env files, keys, secrets folders,
                node_modules and build output.
              </span>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button
                  variant="primary"
                  size="md"
                  disabled={!canRead}
                  onClick={startReading}
                  style={{
                    minHeight: 48,
                    padding: '0 24px',
                    fontSize: 14,
                    opacity: canRead ? 1 : 0.4,
                  }}
                >
                  Read the folders →
                </Button>
              </div>
            </div>
          )}

          {phase === 'reading' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <Card padding="12px 22px" style={{ borderRadius: 'var(--r-card)' }}>
                {scanRows.map((row, idx) => {
                  const isLast = idx === scanRows.length - 1 && !dispatching;
                  const scan = row.scan;
                  const gitSuffix =
                    scan?.git && scan.git.branch ? ` · git ${scan.git.branch}` : '';
                  const secretSuffix =
                    scan && scan.skippedSecrets > 0
                      ? ` · ${scan.skippedSecrets} secret files skipped`
                      : '';
                  return (
                    <div
                      key={`${row.role}-${row.path}-${idx}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: '14px 0',
                        borderBottom: isLast ? 'none' : '1px solid var(--s3)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 13,
                        color: 'var(--fg2)',
                      }}
                    >
                      {row.status === 'done' && scan ? (
                        <>
                          <span style={{ color: 'var(--green)', flex: '0 0 auto' }}>✓</span>
                          <span style={{ wordBreak: 'break-word' }}>
                            {scan.name} · {scan.fileCount} files · {scan.docs.length} docs ·{' '}
                            {scan.images.length} images
                            {gitSuffix}
                            {secretSuffix}
                          </span>
                        </>
                      ) : (
                        <>
                          <span
                            className="live"
                            style={{ color: 'var(--grey)', flex: '0 0 auto' }}
                          >
                            ●
                          </span>
                          <span style={{ color: 'var(--grey)', wordBreak: 'break-word' }}>
                            Reading {row.path}…
                          </span>
                        </>
                      )}
                    </div>
                  );
                })}

                {dispatching && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      padding: '14px 0',
                    }}
                  >
                    <RobotAvatar size={36} mood="working" leader />
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 13,
                        color: 'var(--fg)',
                      }}
                    >
                      Dispatcher · {modelLabel(DISPATCHER.model)} · {DISPATCHER.effort} is writing
                      the brief… {elapsedSec}s
                    </span>
                  </div>
                )}
              </Card>

              {readError && (
                <>
                  <Card tone="alert" padding="16px 20px">
                    <span style={{ fontSize: 14, color: 'var(--red-text)', lineHeight: 1.5 }}>
                      {readError}
                    </span>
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
                      onClick={handleBackToFolders}
                      style={{ minHeight: 48, padding: '0 22px', fontSize: 14 }}
                    >
                      ← Folders
                    </Button>
                    <Button
                      variant="primary"
                      size="md"
                      onClick={startReading}
                      style={{ minHeight: 48, padding: '0 24px', fontSize: 14 }}
                    >
                      Try again
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}

          {phase === 'review' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label
                  htmlFor="review-name"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    letterSpacing: '0.16em',
                    color: 'var(--grey)',
                  }}
                >
                  PROJECT NAME
                </label>
                <input
                  id="review-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onFocus={() => setFocusedField('review-name')}
                  onBlur={() => setFocusedField(null)}
                  style={fieldStyle('review-name')}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label
                  htmlFor="review-goal"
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
                  id="review-goal"
                  rows={4}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  onFocus={() => setFocusedField('review-goal')}
                  onBlur={() => setFocusedField(null)}
                  style={{ ...fieldStyle('review-goal'), resize: 'vertical' }}
                />
              </div>

              <div
                style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                role="group"
                aria-labelledby="review-done-lbl"
              >
                <span
                  id="review-done-lbl"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    letterSpacing: '0.16em',
                    color: 'var(--grey)',
                  }}
                >
                  DONE WHEN · one checkable item per line
                </span>
                {doneWhen.map((item, idx) => {
                  const key = `review-done-${idx}`;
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
                        onChange={(e) =>
                          setDoneWhen((prev) =>
                            prev.map((d, i) => (i === idx ? e.target.value : d)),
                          )
                        }
                        onFocus={() => setFocusedField(key)}
                        onBlur={() => setFocusedField(null)}
                        style={{ ...fieldStyle(key), flex: '1 1 auto', minWidth: 0 }}
                      />
                      <button
                        type="button"
                        aria-label={`Remove item ${idx + 1}`}
                        onClick={() =>
                          setDoneWhen((prev) => prev.filter((_, i) => i !== idx))
                        }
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
                  onClick={() => setDoneWhen((prev) => [...prev, ''])}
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

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Label>STEPS · in the order the dispatcher suggests</Label>
                {steps.map((step, sIdx) => {
                  const dept = departments.find((d) => d.id === step.departmentId);
                  const deptName = dept ? dept.name : step.departmentId.toUpperCase();
                  const deptAgents = agents.filter((a) => a.departmentId === step.departmentId);
                  if (step.included) runningNum += 1;
                  const numLabel = step.included ? pad2(runningNum) : '--';

                  return (
                    <Card
                      key={`${step.departmentId}-${sIdx}`}
                      padding="18px 20px"
                      style={{
                        borderRadius: 'var(--r-card)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 14,
                        opacity: step.included ? 1 : 0.55,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                        <input
                          type="checkbox"
                          aria-label={`Include ${deptName}`}
                          checked={step.included}
                          onChange={() =>
                            setSteps((prev) =>
                              prev.map((s, i) =>
                                i === sIdx ? { ...s, included: !s.included } : s,
                              ),
                            )
                          }
                          style={{
                            width: 20,
                            height: 20,
                            marginTop: 4,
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
                            color: step.included ? 'var(--fg)' : 'var(--grey)',
                            lineHeight: 1.1,
                          }}
                        >
                          {numLabel}
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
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
                          <span style={{ fontSize: 13, color: 'var(--grey)' }}>
                            {step.reason}
                          </span>
                          <span style={{ fontSize: 14, color: 'var(--fg2)', lineHeight: 1.45 }}>
                            {step.summary}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {step.tasks.map((task, tIdx) => {
                          const key = `task-${sIdx}-${tIdx}`;
                          return (
                            <div
                              key={tIdx}
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 8,
                                alignItems: 'center',
                              }}
                            >
                              <input
                                type="text"
                                aria-label="Task title"
                                value={task.title}
                                onChange={(e) =>
                                  setSteps((prev) =>
                                    prev.map((s, i) =>
                                      i === sIdx
                                        ? {
                                            ...s,
                                            tasks: s.tasks.map((t, j) =>
                                              j === tIdx ? { ...t, title: e.target.value } : t,
                                            ),
                                          }
                                        : s,
                                    ),
                                  )
                                }
                                onFocus={() => setFocusedField(key)}
                                onBlur={() => setFocusedField(null)}
                                style={{
                                  ...fieldStyle(key),
                                  flex: '1 1 240px',
                                  minWidth: 0,
                                  padding: '10px 14px',
                                  fontSize: 14,
                                }}
                              />
                              <select
                                aria-label="Assignee"
                                value={task.assigneeId}
                                onChange={(e) =>
                                  setSteps((prev) =>
                                    prev.map((s, i) =>
                                      i === sIdx
                                        ? {
                                            ...s,
                                            tasks: s.tasks.map((t, j) =>
                                              j === tIdx
                                                ? { ...t, assigneeId: e.target.value }
                                                : t,
                                            ),
                                          }
                                        : s,
                                    ),
                                  )
                                }
                                style={{
                                  background: 'var(--s2)',
                                  color: 'var(--fg)',
                                  border: '1px solid var(--s4)',
                                  borderRadius: 'var(--r-input)',
                                  padding: '10px 12px',
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: 13,
                                  minHeight: 42,
                                  flex: '0 0 auto',
                                }}
                              >
                                {deptAgents.map((agent) => (
                                  <option key={agent.id} value={agent.id}>
                                    {agent.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })}
              </div>

              {files.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <Label>FILES TO SHARE</Label>
                  <Card padding="8px 20px" style={{ borderRadius: 'var(--r-card)' }}>
                    {files.map((file, idx) => {
                      const dept = departments.find((d) => d.id === file.departmentId);
                      const deptShort = dept ? dept.short : file.departmentId.toUpperCase();
                      const isLast = idx === files.length - 1;
                      return (
                        <label
                          key={`${file.departmentId}-${file.path}-${idx}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                            padding: '12px 0',
                            borderBottom: isLast ? 'none' : '1px solid var(--s3)',
                            cursor: 'pointer',
                            flexWrap: 'wrap',
                          }}
                        >
                          <input
                            type="checkbox"
                            aria-label={file.path}
                            checked={file.included}
                            onChange={() =>
                              setFiles((prev) =>
                                prev.map((f, i) =>
                                  i === idx ? { ...f, included: !f.included } : f,
                                ),
                              )
                            }
                            style={{
                              width: 18,
                              height: 18,
                              flex: '0 0 auto',
                            }}
                          />
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: 11,
                              letterSpacing: '0.1em',
                              padding: '3px 10px',
                              borderRadius: 'var(--r-pill)',
                              background: 'var(--s3)',
                              color: 'var(--fg)',
                              flex: '0 0 auto',
                            }}
                          >
                            {deptShort}
                          </span>
                          <span
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: 13,
                              color: 'var(--fg2)',
                              wordBreak: 'break-word',
                            }}
                          >
                            {file.path}
                          </span>
                          <span style={{ fontSize: 13, color: 'var(--grey)' }}>{file.why}</span>
                        </label>
                      );
                    })}
                  </Card>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Label>SOURCE</Label>
                <Card
                  padding="16px 20px"
                  style={{
                    borderRadius: 'var(--r-card)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        letterSpacing: '0.1em',
                        padding: '3px 10px',
                        borderRadius: 'var(--r-pill)',
                        background: 'var(--s3)',
                        color: 'var(--fg)',
                        border: '1px solid var(--s4)',
                      }}
                    >
                      read-only
                    </span>
                    {mainScan?.git && (
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 12,
                          color: 'var(--grey)',
                        }}
                      >
                        {[mainScan.git.remote, mainScan.git.branch]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </div>
                  {completedScans.map((scan, idx) => (
                    <div
                      key={`${scan.path}-${idx}`}
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 13,
                        color: 'var(--fg2)',
                        wordBreak: 'break-all',
                      }}
                    >
                      {scan.path}
                    </div>
                  ))}
                </Card>
              </div>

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
                  onClick={handleBackToFolders}
                  style={{ minHeight: 48, padding: '0 22px', fontSize: 14 }}
                >
                  ← Folders
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  disabled={!canStart}
                  onClick={handleStartProject}
                  style={{
                    minHeight: 48,
                    padding: '0 24px',
                    fontSize: 14,
                    opacity: canStart ? 1 : 0.4,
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
            padding="22px 24px"
            style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
          >
            <Label style={{ fontSize: 11 }}>WHAT HAPPENS</Label>
            {[
              { num: '01', step: 1, text: 'You pick the folders' },
              { num: '02', step: 2, text: 'I read them, read-only' },
              { num: '03', step: 3, text: 'The dispatcher writes the brief' },
              { num: '04', step: 4, text: 'You check it and start' },
            ].map((item) => {
              const active = sideActive === item.step;
              return (
                <div key={item.num} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-dot)',
                      fontWeight: 900,
                      fontSize: 24,
                      width: 36,
                      color: active ? 'var(--fg)' : 'var(--grey)',
                    }}
                  >
                    {item.num}
                  </span>
                  <span style={{ fontSize: 15, color: active ? 'var(--fg)' : 'var(--fg3)' }}>
                    {item.text}
                  </span>
                </div>
              );
            })}
          </Card>
        </aside>
      </div>
    </div>
  );
}
