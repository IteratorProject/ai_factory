// The shared context as files: what every project is, where it stands and what was published.
// Written to <data folder>/context so other agents (Claude Code, agy, OpenCode) can read what the factory knows.
import { writeContext } from '../native/work';
import { projectProgress, projectState } from '../store/selectors';
import { useFactory } from '../store/store';
import { CHANNEL_NAME } from '../store/work';
import type { FactoryData } from '../store/api';
import type { Project } from '../types';
import { toSlug } from './article';
import { factLines } from './prompts';

const fileOf = (p: Project) => `${toSlug(p.name) || 'project'}-${p.id.split('-').slice(-2).join('')}.md`;

export function contextFiles(d: FactoryData): [string, string][] {
  const files: [string, string][] = d.projects.map((p) => {
    const prog = projectProgress(d, p.id);
    const out = d.content.filter((c) => c.projectId === p.id).flatMap((c) => c.parts.filter((x) => x.state === 'published').map((x) => `- ${x.publishedAt?.slice(0, 10)} ${CHANNEL_NAME[x.channel]}: ${c.topic}`));
    const facts = p.facts?.status === 'approved' ? factLines(p.facts.items) : 'Not approved yet. Do not use them in public text.';
    return [fileOf(p), `# ${p.name}\n\n${p.goal}\n\n- State: ${projectState(d, p.id)}, ${prog.done} of ${prog.total} tasks done\n- Public link: ${p.link ?? 'none yet'}\n${(p.source?.folders ?? []).map((f) => `- Folder (${f.role}): ${f.path}\n`).join('')}\n## Done when\n${p.doneWhen.map((x) => `- [${x.done ? 'x' : ' '}] ${x.text}`).join('\n')}\n\n## Approved facts\n${facts}\n\n## Published\n${out.join('\n') || '- nothing yet'}\n`];
  });
  const index = `# AI Factory: all projects\n\nWritten by AI Factory. Do not edit: changes are overwritten.\n\n${d.projects.map((p) => `- [${p.name}](${fileOf(p)}): ${p.goal}`).join('\n') || 'No projects yet.'}\n`;
  return [['INDEX.md', index], ...files];
}

export function keepContextFiles(): () => void {
  let last = '';
  let timer: ReturnType<typeof setTimeout> | null = null;
  const write = () => {
    timer = null;
    const files = contextFiles(useFactory.getState());
    const key = JSON.stringify(files);
    if (key === last) return;
    last = key;
    writeContext(files).catch(() => { last = ''; }); // tried again on the next change
  };
  const later = () => { if (!timer) timer = setTimeout(write, 2000); };
  later();
  return useFactory.subscribe(later);
}
