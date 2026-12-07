import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny';
import { shapes, timing, type Project } from '../project/project';

export async function encodeMovie(
  project: Project,
  images: readonly Blob[],
  progress: (done: number) => void,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { width, height } = shapes[project.shape];
  const bitrate = 3_000_000;
  if (!(await canEncodeVideo('avc', { width, height, bitrate }))) {
    throw new Error('This browser cannot encode MP4 video.');
  }
  signal.throwIfAborted();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Could not start video export.');
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate });
  output.addVideoTrack(source, { frameRate: project.fps });
  const abort = () => {
    if (output.state !== 'finalized') void output.cancel().catch(() => undefined);
  };
  signal.addEventListener('abort', abort, { once: true });
  try {
    await output.start();
    signal.throwIfAborted();
    for (const [index, image] of images.entries()) {
      const bitmap = await createImageBitmap(image);
      try {
        signal.throwIfAborted();
        context.drawImage(bitmap, 0, 0, width, height);
      } finally {
        bitmap.close();
      }
      const { start, duration } = timing(index, project.fps);
      await source.add(start, duration);
      signal.throwIfAborted();
      progress(index + 1);
    }
    source.close();
    await output.finalize();
    signal.throwIfAborted();
  } catch (error) {
    if (output.state !== 'finalized') await output.cancel().catch(() => undefined);
    throw error;
  } finally {
    signal.removeEventListener('abort', abort);
  }
  if (!target.buffer) throw new Error('No video was created.');
  return new Blob([target.buffer], { type: 'video/mp4' });
}
