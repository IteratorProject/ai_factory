// Small pieces the work screens share: page frame with breadcrumbs, text fields, not-found page.
import type { CSSProperties, ReactNode } from 'react';
import { Button, DotTitle, Label } from '../components';
import { useFactory } from '../store/store';
import type { NeedsYou, NeedsYouAction, Project, Route } from '../types';

export const ACTION_LABEL: Record<NeedsYouAction, string> = {
  upload: 'Upload files', review: 'Review', reply: 'Answer', retry: 'Try again', facts: 'Check facts', content: 'Read draft',
};

/** The page where a needs-you item is handled, or null when its button acts right away. */
export function needsYouRoute(n: NeedsYou): Route | null {
  const projectId = n.projectId;
  switch (n.action) {
    case 'facts': return { name: 'facts', projectId };
    case 'content': return n.contentId ? { name: 'draft', projectId, contentId: n.contentId } : { name: 'content', projectId };
    case 'review': return n.taskId ? { name: 'task', projectId, taskId: n.taskId } : null;
    case 'reply': return n.taskId ? { name: 'chat', projectId, departmentId: n.departmentId } : null;
    default: return null;
  }
}

export const mono = (size = 12, color = 'var(--grey)'): CSSProperties => ({ fontFamily: 'var(--font-mono)', fontSize: size, color });

export const field: CSSProperties = {
  background: 'var(--s2)', color: 'var(--fg)', border: '1px solid var(--s4)', borderRadius: 'var(--r-input)', padding: '10px 12px',
  fontFamily: 'var(--font-ui)', fontSize: 16, lineHeight: 1.5, width: '100%', minHeight: 44,
};

export const crumb: CSSProperties = {
  background: 'transparent', border: 'none', padding: 0, minHeight: 36, color: 'var(--grey)', fontFamily: 'inherit', fontSize: 'inherit',
  letterSpacing: 'inherit', textTransform: 'uppercase',
};

export function WorkPage({ project, here, back, title, lead, children }: {
  project: Project; here: string; back?: { label: string; route: Route }; title: string; lead?: ReactNode; children: ReactNode;
}) {
  const navigate = useFactory((s) => s.navigate);
  const to = back ?? { label: '← Back to project', route: { name: 'project', projectId: project.id } as Route };
  return (
    <div style={{ width: '100%', maxWidth: 880, margin: '0 auto', padding: '20px 16px 32px', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <Label>
          <button type="button" style={crumb} onClick={() => navigate({ name: 'home' })}>HOME</button>{' / '}
          <button type="button" style={crumb} onClick={() => navigate({ name: 'project', projectId: project.id })}>{project.name}</button>{` / ${here}`}
        </Label>
        <Button variant="outline" size="sm" onClick={() => navigate(to.route)}>{to.label}</Button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <DotTitle size={40} as="h1">{title}</DotTitle>
        {lead && <p style={{ margin: 0, fontSize: 17, lineHeight: 1.5, color: 'var(--fg2)' }}>{lead}</p>}
      </div>
      {children}
    </div>
  );
}

export function NotFound({ what }: { what: string }) {
  const navigate = useFactory((s) => s.navigate);
  return (
    <div style={{ maxWidth: 880, margin: '0 auto', padding: '48px 16px', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 16 }}>
      <DotTitle size={36} as="h1">{what} not found</DotTitle>
      <Button onClick={() => navigate({ name: 'home' })}>Go home</Button>
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return <p role="alert" style={{ margin: 0, fontSize: 15, lineHeight: 1.45, color: 'var(--red-text)' }}>{children}</p>;
}
