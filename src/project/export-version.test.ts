import { expect, it } from 'vitest';
import { exportVersion } from './export-version';
import { newProject } from './project';

it('marks edits that affect the file, not unrelated editor changes', () => {
  const project = { ...newProject('movie', 'square', 10), order: ['one', 'two'] };
  for (const kind of ['video', 'project'] as const) {
    const version = exportVersion(project, kind);
    expect(exportVersion({ ...project, updated: 11 }, kind)).toBe(version);
    expect(exportVersion({ ...project, order: ['two', 'one'] }, kind)).not.toBe(version);
    expect(exportVersion({ ...project, fps: 12 }, kind)).not.toBe(version);
  }
  const ghostEdit = { ...project, opacity: 0.3 };
  expect(exportVersion(project, 'video')).toBe(exportVersion(ghostEdit, 'video'));
  expect(exportVersion(project, 'project')).not.toBe(exportVersion(ghostEdit, 'project'));
});
