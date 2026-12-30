// The parts of the Project page that exist only for real projects: start/stop, the ways in, and the settings.
import { useState } from 'react';
import { Button, Card, Label } from '../components';
import { useFactory } from '../store/store';
import type { Project } from '../types';
import { field, mono, Problem } from './shared';

export function WorkActions({ project }: { project: Project }) {
  const s = useFactory();
  const left = s.tasks.some((t) => t.projectId === project.id && t.status !== 'done') || project.needsPlan || (!!project.source && !project.facts?.updatedAt);
  const on = project.run === 'on';
  const facts = project.facts?.status === 'approved' ? 'Facts ✓' : 'Facts';
  return (
    <>
      {(on || left) && (
        <Button size="sm" variant={on ? 'outline' : 'primary'} onClick={() => (on ? s.stopWork(project.id) : s.startWork(project.id))}>
          {on ? 'Stop work' : 'Start work'}
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={() => s.navigate({ name: 'content', projectId: project.id })}>Content</Button>
      <Button size="sm" variant="outline" onClick={() => s.navigate({ name: 'facts', projectId: project.id })}>{facts}</Button>
    </>
  );
}

export function ProjectSettings({ project }: { project: Project }) {
  const s = useFactory();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState(project.link ?? '');
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const others = s.projects.filter((p) => p.id !== project.id && p.run !== undefined);
  const save = () => { const r = s.setLink(project.id, link); setError(r.ok ? '' : r.reason); };
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div><Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide project settings' : 'Project settings'}</Button></div>
      {open && (
        <Card style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Label as="h2">Public link</Label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <input aria-label="Public link" value={link} placeholder="https://… (empty until it is live)" onChange={(e) => setLink(e.target.value)} style={{ ...field, flex: '1 1 280px', width: 'auto' }} />
              <Button variant="outline" disabled={link.trim() === (project.link ?? '')} onClick={save}>Save</Button>
            </div>
            {error && <Problem>{error}</Problem>}
          </div>
          {others.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <Label as="h2">Data from other projects</Label>
              {others.map((p) => (
                <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 36, fontSize: 16 }}>
                  <input type="checkbox" checked={project.linkedProjectIds.includes(p.id)} onChange={(e) => s.linkProject(project.id, p.id, e.target.checked)} style={{ width: 18, height: 18 }} />
                  {p.name}
                </label>
              ))}
              <span style={mono(11)}>Agents here may read the approved facts of the ticked projects. They can never change them.</span>
            </div>
          )}
          <span style={mono(12)}>Claude use so far: about ${(project.spentUsd ?? 0).toFixed(2)} at list price. Gemini and OpenCode do not report a cost.</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {sure ? (
              <>
                <span style={{ flex: '1 1 240px', fontSize: 15 }}>Remove {project.name}? Its tasks, chats and drafts are deleted. The folder on your computer stays as it is.</span>
                <Button variant="outline" onClick={() => setSure(false)}>Keep it</Button>
                <Button variant="outline" style={{ borderColor: 'var(--red)', color: 'var(--red-text)' }} onClick={() => s.removeProject(project.id)}>Remove project</Button>
              </>
            ) : <Button variant="ghost" size="sm" onClick={() => setSure(true)}>Remove from the factory…</Button>}
          </div>
        </Card>
      )}
    </section>
  );
}
