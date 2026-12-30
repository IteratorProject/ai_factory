import { describe, expect, it } from 'vitest';
import type { Fact } from '../types';
import { formatArticle, parseArticle, SLUG_RE, toSlug } from './article';
import { checkFacts, unsupported } from './guard';

const facts = 'About 65,000 carrier sites and 317k hexagons. Speed data covers 42.5% of them. https://example.com/map and data from opencellid.org';

describe('unsupported', () => {
  it('accepts numbers and links the facts have, in other spellings', () => {
    expect(unsupported('65k sites, 317,000 hexagons, 42.5 %. See www.example.com/map/ or https://opencellid.org.', facts)).toEqual([]);
    expect(unsupported('ข้อมูลกว่า ๖๕,๐๐๐ จุด', facts)).toEqual([]);
  });
  it('finds invented numbers and links', () => {
    expect(unsupported('99% of 70,000 sites, see https://example.com/pricing and ais.th', facts)).toEqual(['99%', '70,000', 'https://example.com/pricing', 'ais.th']);
  });
  it('finds a number glued to Thai text', () => {
    expect(unsupported('มีเสา70000ต้น ใน77จังหวัด', facts)).toEqual(['70000', '77']);
  });
  it('leaves everyday small numbers and list numbering alone', () => {
    expect(unsupported('1. Pick a spot\n12. Compare 4 carriers in 3 steps', facts)).toEqual([]);
  });
});

describe('checkFacts', () => {
  const f = (text: string, source: string): Fact => ({ id: text, section: 'what', text, source, use: true });
  it('unticks facts whose source is missing or says something else', () => {
    const r = checkFacts([f('65,000 sites', 'p/a.md'), f('70,000 sites', 'p/a.md'), f('x', 'p/none.md'), f('99 users', 'you')], { 'p/a.md': facts });
    expect(r.map((x) => x.use)).toEqual([true, false, false, true]);
    expect(r[1].problem).toBe('70,000 is not in the source');
  });
});

describe('articles', () => {
  it('reads and writes the site format', () => {
    const p = parseArticle('---\ntitle: "Signal: how it works"\ndescription: One.\ntags: [Data, "Open Source"]\nslug: signal\n---\n\n## Hi\ntext');
    expect(p.problem).toBeUndefined();
    expect(p.article).toMatchObject({ title: 'Signal: how it works', tags: ['Data', 'Open Source'], body: '## Hi\ntext' });
    expect(formatArticle(p.article, '2026-12-22', 'a.png')).toBe('---\ntitle: Signal: how it works\ndescription: One.\ndate: 2026-12-22\ntags: [Data, Open Source]\nimage: a.png\n---\n\n## Hi\ntext\n');
  });
  it('a line break in a title cannot add frontmatter fields', () => {
    expect(formatArticle({ title: 'A\nimage: evil.png', description: 'd', tags: ['a]', 'b,c'], body: 'x' }, 'd', 'a.png')).toContain('title: A image: evil.png\n');
  });
  it('says what is missing', () => {
    expect(parseArticle('hello').problem).toMatch(/frontmatter/);
    expect(parseArticle('---\ntitle: A\n---\nx').problem).toBe('is missing: description, tags');
  });
  it('makes safe addresses', () => {
    expect(toSlug('How we Estimate: Signal!')).toBe('how-we-estimate-signal');
    expect(toSlug('ภาษาไทย')).toBe('');
    for (const bad of ['-a-', 'A', '../x', '']) expect(SLUG_RE.test(bad)).toBe(false);
  });
});
