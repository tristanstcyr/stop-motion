import { rates, shapes, newProject, type Project, type Shape, type Rate } from '../project/project';

const mime = 'image/jpeg';
const version = 1;
const maxHeader = 1024 * 1024;
const maxFile = 512 * 1024 * 1024;
const encoder = new TextEncoder();

export function pack(project: Project, frames: readonly Blob[]) {
  if (
    frames.length !== project.order.length ||
    frames.some((frame) => frame.type !== mime || !frame.size)
  )
    throw new Error('The movie has missing frames.');
  const { title, shape, fps, ghost, opacity } = project;
  const header = encoder.encode(
    JSON.stringify({
      format: 'stop-motion',
      version,
      title,
      shape,
      fps,
      ghost,
      opacity,
      sizes: frames.map((f) => f.size),
    }),
  );
  const length = new ArrayBuffer(4);
  new DataView(length).setUint32(0, header.byteLength);
  if (
    header.byteLength > maxHeader ||
    frames.reduce((size, frame) => size + frame.size, 4 + header.byteLength) > maxFile
  )
    throw new Error('This project is too large to save as one file.');
  return new Blob([length, header, ...frames], { type: 'application/octet-stream' });
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
const validSize = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 2;
const invalid = () => new Error('This is not a valid Stop Motion project file.');

export async function unpack(file: Blob, id: string, frameId: () => string, now: number) {
  if (file.size < 4 || file.size > maxFile) throw invalid();
  const length = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0);
  if (!length || length > maxHeader || length + 4 > file.size) throw invalid();
  const decoded = await file.slice(4, length + 4).text();
  let header: unknown;
  try {
    header = JSON.parse(decoded);
  } catch {
    throw invalid();
  }
  if (!record(header) || header.format !== 'stop-motion') throw invalid();
  if (header.version !== version)
    throw new Error('This project needs a different version of Stop Motion.');
  const { title, shape, fps, ghost, opacity, sizes } = header;
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 80 ||
    typeof shape !== 'string' ||
    !Object.hasOwn(shapes, shape) ||
    typeof fps !== 'number' ||
    !(rates as readonly number[]).includes(fps) ||
    typeof ghost !== 'boolean' ||
    typeof opacity !== 'number' ||
    opacity < 0 ||
    opacity > 1 ||
    !Array.isArray(sizes) ||
    !sizes.length ||
    !sizes.every(validSize) ||
    sizes.reduce((total: number, size: number) => total + size, 4 + length) !== file.size
  )
    throw invalid();
  let offset = 4 + length;
  const frames = sizes.map((size) => {
    const image = file.slice(offset, offset + size, mime);
    offset += size;
    return { id: frameId(), image };
  });
  const project: Project = {
    ...newProject(id, shape as Shape, now),
    title,
    fps: fps as Rate,
    ghost,
    opacity,
    order: frames.map((frame) => frame.id),
  };
  return { project, frames };
}
