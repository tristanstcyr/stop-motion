import { crop, shapes, type Shape } from '../project/project';

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d');
  if (!context) throw new Error('Image processing is unavailable.');
  return { element, context };
}
function jpeg(element: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    element.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not save this image.'))),
      'image/jpeg',
      quality,
    );
  });
}

async function thumbnail(source: CanvasImageSource, width: number, height: number) {
  const scale = 180 / Math.max(width, height);
  const { element, context } = canvas(Math.round(width * scale), Math.round(height * scale));
  context.drawImage(source, 0, 0, element.width, element.height);
  return jpeg(element, 0.72);
}

export async function capture(video: HTMLVideoElement, shape: Shape) {
  const { width, height } = shapes[shape];
  const { element, context } = canvas(width, height);
  const area = crop(video.videoWidth, video.videoHeight, width, height);
  context.drawImage(video, area.x, area.y, area.w, area.h, 0, 0, width, height);
  const [image, thumb] = await Promise.all([
    jpeg(element, 0.87),
    thumbnail(element, width, height),
  ]);
  return { image, thumb };
}

export async function preview(image: Blob, shape: Shape) {
  const bitmap = await createImageBitmap(image);
  try {
    const { width, height } = shapes[shape];
    if (bitmap.width !== width || bitmap.height !== height)
      throw new Error('A frame does not match this movie’s shape.');
    return await thumbnail(bitmap, width, height);
  } finally {
    bitmap.close();
  }
}
