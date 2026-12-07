import type { Project } from './project';

export type ExportKind = 'video' | 'project';

export function exportVersion(project: Project, kind: ExportKind): string {
  const { title, shape, fps, order, ghost, opacity } = project;
  const visualSettings = kind === 'project' ? [ghost, opacity] : [];
  return JSON.stringify([title, shape, fps, order, ...visualSettings]);
}
