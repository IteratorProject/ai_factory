// What happens when the user approves a part of a draft.
import { publishArticle, siteInfo } from '../native/work';
import { cleanLink, useFactory } from '../store/store';
import type { ContentPart, Project } from '../types';
import { formatArticle, today } from './article';
import { needsLink } from './guard';

export const siteProject = (projects: Project[]) => projects.find((p) => p.site && p.source);

const fill = (text: string, link?: string) => (link ? text.replaceAll('{URL}', link) : text);

/** The exact text that goes out, with the project's own link filled in. */
export const finalPost = (part: ContentPart, link?: string) => fill(part.body, link).trim();

export async function publishToSite(contentId: string): Promise<void> {
  const s = useFactory.getState();
  const piece = s.content.find((c) => c.id === contentId);
  const part = piece?.parts.find((p) => p.channel === 'website');
  const project = s.projects.find((p) => p.id === piece?.projectId);
  const site = siteProject(s.projects);
  if (!piece || !part || !project || part.state !== 'draft' || s.tasks.find((t) => t.id === piece.taskId)?.status !== 'needs_you') throw new Error('This draft is no longer open.');
  if (!site) throw new Error('No website project. Import your site folder first.');
  if (needsLink(part) && !cleanLink(project.link ?? '')) throw new Error("Add the project's public link first.");
  const root = site.source!.folders[0].path;
  const info = await siteInfo(root);
  const files = (['en', 'th'] as const).flatMap((lang) => {
    const a = part[lang];
    if (!a) return [];
    const filled = { ...a, title: fill(a.title, project.link), description: fill(a.description, project.link), body: fill(a.body, project.link) };
    return [{ lang, text: formatArticle(filled, today(), info.image ?? 'iterator_icon.png') }];
  });
  const r = await publishArticle(root, part.slug ?? '', files, `Add article: ${part.en?.title ?? piece.topic}`);
  s.updatePart(contentId, 'website', { state: 'published', publishedAt: new Date().toISOString(), commit: `${r.commit} on ${r.branch}`, files: r.files });
}
