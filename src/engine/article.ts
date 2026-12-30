// The site's article format: frontmatter (title, description, date, tags, image) + markdown. See lib/articles.ts there.
import type { Article } from '../types';

const line = (t: string) => t.replace(/\s+/g, ' ').trim();
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,78})[a-z0-9]$/;

export function parseArticle(raw: string): { article: Article; slug?: string; problem?: string } {
  const text = raw.replace(/\r\n/g, '\n').replace(/^\s*```(?:markdown|md)?\n([\s\S]*?)\n```\s*$/, '$1').trim();
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const empty: Article = { title: '', description: '', tags: [], body: text };
  if (!m) return { article: empty, problem: 'has no frontmatter block' };
  const fm: Record<string, string> = {};
  for (const l of m[1].split('\n')) {
    const i = l.indexOf(':');
    if (i > 0) fm[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  const article: Article = {
    title: line(fm.title ?? ''),
    description: line(fm.description ?? ''),
    tags: (fm.tags ?? '').replace(/^\[|\]$/g, '').split(',').map((t) => line(t).replace(/^['"]|['"]$/g, '')).filter(Boolean).slice(0, 5),
    body: m[2].trim(),
  };
  const missing = [!article.title && 'title', !article.description && 'description', !article.tags.length && 'tags', !article.body && 'text'].filter(Boolean);
  return { article, slug: fm.slug, problem: missing.length ? `is missing: ${missing.join(', ')}` : undefined };
}

export const toSlug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');

export function formatArticle(a: Article, date: string, image: string): string {
  const tags = a.tags.map((t) => line(t).replace(/[[\],]/g, ' ').trim()).filter(Boolean).join(', ');
  return `---\ntitle: ${line(a.title)}\ndescription: ${line(a.description)}\ndate: ${date}\ntags: [${tags}]\nimage: ${image}\n---\n\n${a.body.trim()}\n`;
}

/** Local date as YYYY-MM-DD. */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
