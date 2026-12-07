import { expect, it } from 'vitest';
import { newProject } from '../project/project';
import { pack, unpack } from './project-file';
const project = {
  ...newProject('old', 'portrait', 1),
  title: 'Moon Mission',
  fps: 12 as const,
  order: ['b', 'a'],
};
const jpeg = (text: string) => new Blob([text], { type: 'image/jpeg' });
it('preserves metadata and frame bytes in sequence with fresh IDs on import', async () => {
  const file = pack(project, [jpeg('frame B'), jpeg('frame A')]);
  let index = 0;
  const result = await unpack(file, 'new', () => 'frame-' + ++index, 2);
  expect(result.project).toMatchObject({
    id: 'new',
    title: project.title,
    shape: 'portrait',
    fps: 12,
    order: ['frame-1', 'frame-2'],
    updated: 2,
  });
  expect(await Promise.all(result.frames.map((frame) => frame.image.text()))).toEqual([
    'frame B',
    'frame A',
  ]);
});
it('rejects a truncated or unrelated file', async () => {
  const packed = pack(project, [jpeg('frame B'), jpeg('frame A')]);
  for (const file of [new Blob(['other']), packed.slice(0, -1)]) {
    await expect(unpack(file, 'new', () => 'f', 0)).rejects.toThrow('not a valid');
  }
});
