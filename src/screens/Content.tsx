import { useState } from 'react';
import { Button, Card, Label } from '../components';
import { suggestTopics } from '../engine/engine';
import type { Topic } from '../engine/prompts';
import { siteProject } from '../engine/publish';
import { isLive } from '../native/live';
import { useFactory } from '../store/store';
import { CHANNEL_NAME } from '../store/work';
import type { Channel, ContentPiece, Task } from '../types';
import { field, mono, NotFound, Problem, WorkPage } from './shared';

const CHANNELS: { id: Channel; note: string }[] = [
  { id: 'facebook', note: 'Thai' }, { id: 'linkedin', note: 'English' }, { id: 'website', note: 'Thai + English' },
];

export function pieceState(c: ContentPiece, task?: Task): { label: string; color: string } {
  if (task?.status === 'done') {
    const out = c.parts.some((p) => p.state === 'published');
    return out ? { label: 'PUBLISHED', color: 'var(--green)' } : { label: 'SKIPPED', color: 'var(--grey)' };
  }
  if (task?.status === 'needs_you') return { label: 'NEEDS YOU', color: 'var(--red-text)' };
  if (task?.status === 'working') return { label: 'WRITING', color: 'var(--fg)' };
  return { label: 'WAITING', color: 'var(--grey)' };
}

/** Answers: what should we publish? */
export default function Content() {
  const s = useFactory();
  const id = s.route.name === 'content' ? s.route.projectId : '';
  const project = s.projects.find((p) => p.id === id);
  const hasSite = !!siteProject(s.projects);
  const [topic, setTopic] = useState('');
  const [picked, setPicked] = useState<Channel[]>(['facebook']);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [error, setError] = useState('');
  if (!project) return <NotFound what="Project" />;

  const pieces = s.content.filter((c) => c.projectId === project.id);
  const busyKey = `topics:${project.id}`;
  const thinking = !!s.busy[busyKey];
  const channels = picked.filter((c) => c !== 'website' || hasSite);
  const ready = project.facts?.status === 'approved';
  const toggle = (c: Channel) => setPicked((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
  const write = () => {
    if (!topic.trim() || !channels.length) return;
    s.createContent(project.id, topic, CHANNELS.map((c) => c.id).filter((c) => channels.includes(c)));
    setTopic('');
  };
  const suggest = async () => {
    setError('');
    s.setBusy(busyKey, true);
    try { setTopics(await suggestTopics(project.id)); }
    catch (e) { setError(`No topics: ${e instanceof Error ? e.message : String(e)}`); }
    finally { s.setBusy(busyKey, false); }
  };

  return (
    <WorkPage project={project} here="CONTENT" title="What should we publish?"
      lead="Pick a topic. An agent writes it from the approved facts, the marketing lead reviews it, and you decide what goes out.">
      {!ready && (
        <Card tone="alert" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <span style={{ flex: '1 1 320px', fontSize: 16 }}>Drafts start after you approve the project facts.</span>
          <Button onClick={() => s.navigate({ name: 'facts', projectId: project.id })}>Check facts</Button>
        </Card>
      )}
      <Card style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Label>Topic</Label>
          <textarea rows={2} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="For example: how we estimate the signal at one spot" style={field} />
        </label>
        <div role="group" aria-label="Channels" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {CHANNELS.map((c) => {
            const off = c.id === 'website' && !hasSite;
            const on = channels.includes(c.id);
            return (
              <Button key={c.id} variant={on ? 'primary' : 'outline'} aria-pressed={on} disabled={off} onClick={() => toggle(c.id)}>
                {CHANNEL_NAME[c.id]} · {off ? 'import your site first' : c.note}
              </Button>
            );
          })}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
          <Button variant="outline" disabled={thinking || !isLive()} onClick={() => void suggest()}>{thinking ? 'Thinking…' : 'Suggest topics'}</Button>
          <Button disabled={!topic.trim() || !channels.length} onClick={write}>Write it</Button>
        </div>
        {error && <Problem>{error}</Problem>}
        {topics.map((t) => (
          <button key={t.title} type="button" onClick={() => { setTopic(t.title); setPicked(t.channels); }}
            style={{ textAlign: 'left', background: 'var(--s2)', border: '1px solid var(--s4)', borderRadius: 18, padding: '12px 16px', color: 'var(--fg)', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 17 }}>{t.title}</span>
            <span style={{ fontSize: 14, color: 'var(--fg3)' }}>{t.why}</span>
            <span style={mono(11)}>{t.channels.map((c) => CHANNEL_NAME[c]).join(' · ')}</span>
          </button>
        ))}
      </Card>
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Label as="h2">PIECES · {pieces.length}</Label>
        {pieces.length === 0 && <span style={{ fontSize: 16, color: 'var(--grey)' }}>Nothing written yet.</span>}
        {pieces.map((c) => {
          const st = pieceState(c, s.tasks.find((t) => t.id === c.taskId));
          return (
            <button key={c.id} type="button" onClick={() => s.navigate({ name: 'draft', projectId: project.id, contentId: c.id })}
              style={{ textAlign: 'left', background: 'var(--s1)', border: '1px solid var(--s3)', borderRadius: 20, padding: '14px 18px', color: 'var(--fg)', display: 'flex', flexWrap: 'wrap', gap: '6px 14px', alignItems: 'center' }}>
              <span style={{ flex: '1 1 320px', fontSize: 17 }}>{c.topic}</span>
              <span style={mono(11)}>{c.channels.map((x) => CHANNEL_NAME[x]).join(' · ')}</span>
              <span style={mono(12, st.color)}>{st.label}</span>
            </button>
          );
        })}
      </section>
    </WorkPage>
  );
}
