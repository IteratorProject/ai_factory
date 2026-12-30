import { Button, Card, Label, StatusText } from '../components';
import { modelLabel } from '../catalog';
import { copyText } from '../native/clipboard';
import { useFactory } from '../store/store';
import { mono, NotFound, WorkPage } from './shared';

/** Answers: what did the agent deliver? */
export default function TaskResult() {
  const s = useFactory();
  const route = s.route.name === 'task' ? s.route : null;
  const project = s.projects.find((p) => p.id === route?.projectId);
  const task = s.tasks.find((t) => t.id === route?.taskId);
  if (!project || !task) return <NotFound what="Task" />;
  const agent = s.agents.find((a) => a.id === task.assigneeId)?.name ?? task.assigneeId;
  const r = task.result;
  const need = s.needsYou.find((n) => n.taskId === task.id);
  return (
    <WorkPage project={project} here="TASK" title={task.title} lead={r?.summary}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
        <StatusText status={task.status} />
        <span style={mono(12)}>{agent}{r ? ` · ${modelLabel(r.model)} · ${Math.max(1, Math.round(r.seconds / 60))} min` : ''}</span>
      </div>
      {need && (
        <Card tone="alert" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span style={{ fontSize: 16, lineHeight: 1.5 }}>{need.text}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {need.action === 'reply'
              ? <Button onClick={() => s.navigate({ name: 'chat', projectId: project.id, departmentId: task.departmentId })}>Answer</Button>
              : <Button onClick={() => s.retryTask(task.id)}>Try again</Button>}
            <Button variant="outline" onClick={() => s.acceptTask(task.id)}>{r ? 'Accept it as it is' : 'Skip this task'}</Button>
          </div>
        </Card>
      )}
      {r ? (
        <Card style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label as="h2">RESULT</Label>
            <Button size="sm" variant="outline" onClick={() => void copyText(r.text).catch(() => {})}>Copy</Button>
          </div>
          <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 16, lineHeight: 1.6 }}>{r.text}</div>
        </Card>
      ) : !need && <Card><p style={{ margin: 0, fontSize: 17 }}>{task.status === 'working' ? project.activity ?? 'An agent is working on it.' : 'Nothing delivered yet.'}</p></Card>}
    </WorkPage>
  );
}
