import { useEffect, useState } from 'react';
import { Button, Card, Label, Thinking } from '../components';
import { copyText } from '../native/clipboard';
import { siteInfo, type SiteInfo } from '../native/work';
import { SLUG_RE } from '../engine/article';
import { checkPart, needsLink } from '../engine/guard';
import { factsText } from '../engine/prompts';
import { finalPost, publishToSite, siteProject } from '../engine/publish';
import { isLive } from '../native/live';
import { useFactory } from '../store/store';
import { CHANNEL_NAME } from '../store/work';
import type { Article, ContentPart } from '../types';
import { field, mono, NotFound, Problem, WorkPage } from './shared';

/** Answers: is this good enough to publish? */
export default function Draft() {
  const s = useFactory();
  const route = s.route.name === 'draft' ? s.route : null;
  const project = s.projects.find((p) => p.id === route?.projectId);
  const piece = s.content.find((c) => c.id === route?.contentId);
  const task = s.tasks.find((t) => t.id === piece?.taskId);
  const site = siteProject(s.projects);
  const root = site?.source?.folders[0]?.path;
  const [info, setInfo] = useState<SiteInfo | null>(null);
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState<Record<string, string>>({});
  const [working, setWorking] = useState(false);
  const commits = piece?.parts.find((p) => p.channel === 'website')?.commit;

  useEffect(() => {
    if (!root || !isLive()) return;
    let on = true;
    siteInfo(root).then((i) => { if (on) setInfo(i); }).catch(() => {});
    return () => { on = false; };
  }, [root, commits]);

  if (!project || !piece) return <NotFound what="Draft" />;

  // Only a finished draft can be changed or approved; while an agent rewrites it the text would be replaced.
  const open = task?.status === 'needs_you' && !s.needsYou.some((n) => n.taskId === task.id && n.action === 'retry');
  const failure = s.needsYou.find((n) => n.taskId === task?.id && n.action === 'retry');
  const facts = factsText(s, project);
  const wantsLink = piece.parts.some((p) => p.state === 'draft' && needsLink(p)) && !project.link;

  const act = async (key: string, fn: () => Promise<void>) => {
    setError((e) => ({ ...e, [key]: '' }));
    setWorking(true);
    try { await fn(); } catch (e) { setError((x) => ({ ...x, [key]: e instanceof Error ? e.message : String(e) })); } finally { setWorking(false); }
  };

  const article = (part: ContentPart, lang: 'en' | 'th', a: Article) => {
    const set = (patch: Partial<Article>) => s.updatePart(piece.id, 'website', { [lang]: { ...a, ...patch } });
    const name = lang === 'en' ? 'English' : 'Thai';
    return (
      <div key={lang} style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--s3)', paddingTop: 14 }}>
        <Label as="h3">{name}</Label>
        <input aria-label={`${name} title`} disabled={!open || part.state !== 'draft'} value={a.title} onChange={(e) => set({ title: e.target.value })} style={{ ...field, fontSize: 19 }} />
        <input aria-label={`${name} description`} disabled={!open || part.state !== 'draft'} value={a.description} onChange={(e) => set({ description: e.target.value })} style={field} />
        <textarea aria-label={`${name} article`} rows={14} disabled={!open || part.state !== 'draft'} value={a.body} onChange={(e) => set({ body: e.target.value })} style={{ ...field, resize: 'vertical' }} />
        <span style={mono(11)}>tags: {a.tags.join(', ')}</span>
      </div>
    );
  };

  const card = (part: ContentPart) => {
    const isSite = part.channel === 'website';
    const flagged = part.state === 'draft' ? checkPart(part, facts) : [];
    const noLink = needsLink(part) && !project.link;
    const empty = isSite ? !part.en?.body.trim() || !part.th?.body.trim() || !part.en.title.trim() || !part.th.title.trim() : !part.body.trim();
    const badSlug = isSite && !SLUG_RE.test(part.slug ?? '');
    const blocked = working || noLink || empty || badSlug;
    return (
      <Card key={part.channel} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <Label as="h2" style={{ color: 'var(--fg)' }}>{CHANNEL_NAME[part.channel]}</Label>
          {part.state === 'published' && <span style={mono(12, 'var(--green)')}>✓ {isSite ? 'committed' : 'copied'}</span>}
          {part.state === 'skipped' && <span style={mono(12)}>skipped</span>}
        </div>
        {isSite ? (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={mono(12)}>address: articles/{part.slug}</span>
              {open && part.state === 'draft' && <input aria-label="Article address" value={part.slug ?? ''} onChange={(e) => s.updatePart(piece.id, 'website', { slug: e.target.value })} style={field} />}
            </label>
            {badSlug && <Problem>The address may only have a-z, 0-9 and dashes.</Problem>}
            {part.en && article(part, 'en', part.en)}
            {part.th && article(part, 'th', part.th)}
          </>
        ) : (
          <textarea aria-label={`${CHANNEL_NAME[part.channel]} text`} rows={Math.min(18, Math.max(8, part.body.split('\n').length + 3))} disabled={!open || part.state !== 'draft'}
            value={part.state === 'published' ? finalPost(part, project.link) : part.body} onChange={(e) => s.updatePart(piece.id, part.channel, { body: e.target.value })} style={{ ...field, resize: 'vertical' }} />
        )}
        {flagged.length > 0 && <Problem>Not in the project facts: {flagged.join(', ')}. Check before you publish.</Problem>}
        {error[part.channel] && <Problem>{error[part.channel]}</Problem>}
        {open && part.state === 'draft' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <span style={{ ...mono(12), flex: '1 1 220px', lineHeight: 1.5 }}>
              {isSite
                ? info?.isSite ? `Adds 2 files and commits them to ${info.branch ?? '(no branch)'} in ${root}. Pushing is up to you.` : root ? 'Checking the site folder…' : 'Import your site folder first.'
                : 'Copies the text. You post it yourself.'}
            </span>
            <Button variant="ghost" disabled={working} onClick={() => s.updatePart(piece.id, part.channel, { state: 'skipped' })}>Skip</Button>
            <Button disabled={blocked || (isSite && !info?.isSite)} onClick={() => void act(part.channel, async () => {
              if (isSite) { await publishToSite(piece.id); return; }
              await copyText(finalPost(part, project.link));
              s.updatePart(piece.id, part.channel, { state: 'published', publishedAt: new Date().toISOString() });
            })}>
              {isSite ? 'Approve and commit' : 'Approve and copy'}
            </Button>
          </div>
        )}
        {part.state === 'published' && (isSite
          ? <span style={{ ...mono(13, 'var(--fg2)'), lineHeight: 1.6 }}>Committed {part.commit}. To put it live: git -C {root} push{info?.ahead ? ` (${info.ahead} commit${info.ahead > 1 ? 's' : ''} not pushed)` : ''}</span>
          : <div><Button variant="outline" size="sm" onClick={() => void act(part.channel, () => copyText(finalPost(part, project.link)))}>Copy again</Button></div>)}
      </Card>
    );
  };

  return (
    <WorkPage project={project} here="DRAFT" back={{ label: '← All content', route: { name: 'content', projectId: project.id } }} title={open ? 'Good to publish?' : 'Draft'} lead={piece.topic}>
      {failure && (
        <Card tone="alert" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
          <span style={{ flex: '1 1 320px', fontSize: 16 }}>{failure.text}</span>
          <Button onClick={() => s.resolveNeedsYou(failure.id)}>Try again</Button>
        </Card>
      )}
      {!open && !failure && task?.status !== 'done' && (
        <Card style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {project.activity
            ? <><Thinking>{project.activity}</Thinking><span style={mono(12)}>Writing and review take a few minutes. You can leave this page; Home tells you when the draft is ready.</span></>
            : <p style={{ margin: 0, fontSize: 17 }}>{project.facts?.status !== 'approved' ? 'Waiting for you to approve the project facts.' : project.run === 'on' ? 'In the queue.' : 'Work is stopped. Press Start work on the project page.'}</p>}
        </Card>
      )}
      {open && piece.review && <Card padding="14px 20px"><Label>MARKETING LEAD</Label><p style={{ margin: '6px 0 0', fontSize: 16, lineHeight: 1.5 }}>{piece.review}</p></Card>}
      {open && wantsLink && (
        <Card tone="alert" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 16 }}>
            The draft links to the project with {'{URL}'}. What is its public address?
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" style={field} />
          </label>
          {error.link && <Problem>{error.link}</Problem>}
          <Button style={{ alignSelf: 'flex-end' }} disabled={!link.trim()} onClick={() => { const r = s.setLink(project.id, link); setError((e) => ({ ...e, link: r.ok ? '' : r.reason })); }}>Save link</Button>
        </Card>
      )}
      {piece.parts.map(card)}
      {open && (
        <Card style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Label>Not right yet?</Label>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tell the writer what to change" style={field} />
          </label>
          <Button variant="outline" style={{ alignSelf: 'flex-end' }} disabled={!note.trim() || working} onClick={() => { s.requestChanges(piece.id, note); setNote(''); }}>Ask for changes</Button>
        </Card>
      )}
    </WorkPage>
  );
}
