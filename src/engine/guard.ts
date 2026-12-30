// Checks that need no model: is every number and link in a text also in its source?
// Agents have invented links and figures before, so nothing they write is trusted without this.
import type { Article, ContentPart, Fact } from '../types';

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
const latin = (t: string) => t.replace(/[๐-๙]/g, (c) => String(THAI_DIGITS.indexOf(c)));
const URL_RE = /https?:\/\/[^\s)\]>"'`]+/gi;
const DOMAIN_RE = /\b(?:[a-z0-9-]+\.)+(?:com|dev|app|io|org|net|co|th|ai|gg)\b(?:\/[^\s)\]>"'`]*)?/gi;
const NUMBER_RE = /(?<![\w.])\d[\d,]*(?:\.\d+)?(?:\s?(?:%|[kKM]\b))?/g;

const trimUrl = (u: string) => u.replace(/[.,;:!?…]+$/, '').replace(/^(https?:\/\/)?(www\.)?/i, '').replace(/\/$/, '').toLowerCase();

export function linksIn(text: string): string[] {
  const urls = text.match(URL_RE) ?? [];
  const rest = text.replace(URL_RE, ' ');
  return [...new Set([...urls, ...(rest.match(DOMAIN_RE) ?? [])].map((u) => u.replace(/[.,;:!?…]+$/, '')))];
}

/** '65k' → 65000, '1,234' → 1234, '40%' → '40%'. */
function value(raw: string): string {
  const t = raw.replace(/[,\s]/g, '');
  const m = t.match(/^([\d.]+)([kKM%]?)$/);
  if (!m) return t;
  if (m[2] === '%') return `${Number(m[1])}%`;
  return String(Math.round(Number(m[1]) * (m[2] === 'M' ? 1e6 : m[2] ? 1e3 : 1) * 1e6) / 1e6);
}

export function numbersIn(text: string): { raw: string; value: string }[] {
  const plain = latin(text).replace(URL_RE, ' ').replace(DOMAIN_RE, ' ').replace(/^\s*\d+[.)]\s/gm, ' ');
  return (plain.match(NUMBER_RE) ?? []).map((raw) => ({ raw: raw.trim(), value: value(raw) }));
}

/** Single digits ("3 steps") are everyday language, not claims. */
const isClaim = (v: string) => v.endsWith('%') || v.includes('.') || Number(v) >= 10;

/** Numbers and links in `text` that `source` does not have. */
export function unsupported(text: string, source: string): string[] {
  const known = new Set(numbersIn(source).map((n) => n.value));
  const links = linksIn(source).map(trimUrl);
  const out = [
    ...numbersIn(text).filter((n) => isClaim(n.value) && !known.has(n.value) && !known.has(n.value.replace('%', ''))).map((n) => n.raw),
    ...linksIn(text).filter((u) => !links.includes(trimUrl(u))),
  ];
  return [...new Set(out)];
}

/** Checks each fact against the file it cites. `texts` has the files that exist. */
export function checkFacts(items: Fact[], texts: Record<string, string>): Fact[] {
  return items.map((f) => {
    if (f.source === 'you') return f;
    const src = texts[f.source];
    if (src === undefined) return { ...f, use: false, problem: 'the source file was not found' };
    const bad = unsupported(f.text, src);
    return bad.length ? { ...f, use: false, problem: `${bad.join(', ')} ${bad.length > 1 ? 'are' : 'is'} not in the source` } : { ...f, use: true, problem: undefined };
  });
}

const articleText = (a?: Article) => (a ? [a.title, a.description, a.tags.join(' '), a.body].join('\n') : '');
export const partText = (p: ContentPart) => (p.channel === 'website' ? `${articleText(p.en)}\n${articleText(p.th)}` : p.body);

/** What a draft claims that the approved facts do not say. {URL} is the placeholder for the project's own link. */
export const checkPart = (p: ContentPart, factsText: string) => unsupported(partText(p).replaceAll('{URL}', ' '), factsText);
export const needsLink = (p: ContentPart) => partText(p).includes('{URL}');
