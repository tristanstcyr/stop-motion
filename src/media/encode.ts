import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny';
import { shapes, timing, type Project } from '../project/project';

export async function encodeMovie(
  project: Project,
  images: readonly Blob[],
  progress: (done: number) => void,
) {
  const { width, height } = shapes[project.shape];
  const bitrate = 3_000_000;
  if (!(await canEncodeVideo('avc', { width, height, bitrate }))) {
    throw new Error('This browser cannot encode MP4 video.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Could not start video export.');
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate });
  output.addVideoTrack(source, { frameRate: project.fps });
  await output.start();
  try {
    for (const [index, image] of images.entries()) {
      const bitmap = await createImageBitmap(image);
      try {
        context.drawImage(bitmap, 0, 0, width, height);
      } finally {
        bitmap.close();
      }
      const { start, duration } = timing(index, project.fps);
      await source.add(start, duration);
      progress(index + 1);
    }
    source.close();
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  }
  if (!target.buffer) throw new Error('No video was created.');
  return new Blob([target.buffer], { type: 'video/mp4' });
}
