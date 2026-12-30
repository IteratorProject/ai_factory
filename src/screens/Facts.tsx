import { useState } from 'react';
import { Button, Card, Label } from '../components';
import { SECTIONS } from '../engine/prompts';
import { useFactory } from '../store/store';
import type { Fact } from '../types';
import { field, mono, NotFound, WorkPage } from './shared';

/** Answers: what is true about this project? */
export default function Facts() {
  const s = useFactory();
  const id = s.route.name === 'facts' ? s.route.projectId : '';
  const project = s.projects.find((p) => p.id === id);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [mine, setMine] = useState('');
  if (!project) return <NotFound what="Project" />;

  const facts = project.facts;
  const items = facts?.items ?? [];
  const reading = !!project.source && !facts?.updatedAt;
  const used = items.filter((f) => f.use).length;
  const add = () => { s.addFact(project.id, mine); setMine(''); };
  const save = (f: Fact) => { s.updateFact(project.id, f.id, { text }); setEditing(null); };

  const row = (f: Fact) => (
    <div key={f.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', borderTop: '1px solid var(--s3)', padding: '10px 0' }}>
      <input type="checkbox" checked={f.use} aria-label={`Use this fact: ${f.text}`} onChange={(e) => s.updateFact(project.id, f.id, { use: e.target.checked })}
        style={{ width: 18, height: 18, marginTop: 3, flex: '0 0 18px' }} />
      {editing === f.id ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <textarea aria-label="Fact" rows={2} value={text} onChange={(e) => setText(e.target.value)} style={field} />
          <div style={{ display: 'flex', gap: 8 }}>
            <Button size="sm" onClick={() => save(f)}>Save</Button>
            <Button size="sm" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span style={{ fontSize: 16, lineHeight: 1.45, color: f.use ? 'var(--fg)' : 'var(--grey)' }}>{f.text}</span>
          <span style={{ ...mono(11), wordBreak: 'break-all' }}>{f.source === 'you' ? 'from you' : f.source}</span>
          {f.problem && <span style={mono(12, 'var(--red-text)')}>! {f.problem}</span>}
        </div>
      )}
      {editing !== f.id && <Button size="sm" variant="ghost" aria-label={`Edit: ${f.text}`} onClick={() => { setEditing(f.id); setText(f.text); }}>Edit</Button>}
    </div>
  );

  return (
    <WorkPage project={project} here="FACTS" title="What is true?"
      lead="Posts and articles may only use the ticked facts. Every fact was checked against the file it came from; the ones that failed are not ticked.">
      {reading ? (
        <Card><p style={{ margin: 0, fontSize: 17 }}>{project.run === 'on' ? 'An agent is reading the project folder. This takes a few minutes.' : 'The folder has not been read yet. Press Start work on the project page.'}</p></Card>
      ) : (
        <>
          {SECTIONS.map((sec) => {
            const rows = items.filter((f) => f.section === sec.id);
            return rows.length > 0 && (
              <Card key={sec.id} padding="16px 20px"><Label as="h2" style={{ margin: '0 0 8px' }}>{sec.label}</Label>{rows.map(row)}</Card>
            );
          })}
          <Card padding="16px 20px" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <Label as="h2">Add your own</Label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <input aria-label="Your fact" value={mine} placeholder="Something the files do not say" onChange={(e) => setMine(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) add(); }} style={{ ...field, flex: '1 1 320px', width: 'auto' }} />
              <Button variant="outline" disabled={!mine.trim()} onClick={add}>Add</Button>
            </div>
          </Card>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <span style={{ ...mono(13), flex: '1 1 160px' }}>{used} of {items.length} facts used</span>
            {project.source && <Button variant="outline" disabled={project.run === 'on' && !!project.activity} onClick={() => s.refreshFacts(project.id)}>Read the folder again</Button>}
            {facts?.status === 'approved'
              ? <span style={mono(13, 'var(--green)')}>✓ approved</span>
              : <Button disabled={!used} onClick={() => { s.approveFacts(project.id); s.navigate({ name: 'project', projectId: project.id }); }}>Approve facts</Button>}
          </div>
        </>
      )}
    </WorkPage>
  );
}
