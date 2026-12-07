export const shapes = {
  landscape: { label: 'Landscape', ratio: '16:9', width: 1280, height: 720 },
  portrait: { label: 'Portrait', ratio: '9:16', width: 720, height: 1280 },
  square: { label: 'Square', ratio: '1:1', width: 720, height: 720 },
} as const;

export type Shape = keyof typeof shapes;
export const rates = [4, 6, 8, 10, 12, 15, 24] as const;
export type Rate = (typeof rates)[number];
export const defaultRate: Rate = 8;
export interface Project {
  readonly id: string;
  readonly title: string;
  readonly shape: Shape;
  readonly fps: Rate;
  readonly order: readonly string[];
  readonly ghost: boolean;
  readonly opacity: number;
  readonly updated: number;
}
export type Settings = Partial<Pick<Project, 'title' | 'fps' | 'ghost' | 'opacity'>>;

export function newProject(id: string, shape: Shape, updated: number): Project {
  return {
    id,
    title: 'Untitled Movie',
    shape,
    fps: defaultRate,
    order: [],
    ghost: true,
    opacity: 0.5,
    updated,
  };
}

export function crop(width: number, height: number, targetWidth: number, targetHeight: number) {
  const scale = Math.max(targetWidth / width, targetHeight / height);
  const w = targetWidth / scale,
    h = targetHeight / scale;
  return { x: (width - w) / 2, y: (height - h) / 2, w, h };
}

export function frameAt(elapsedMs: number, fps: Rate, count: number) {
  return Math.min(count - 1, Math.floor((elapsedMs * fps) / 1000));
}

export function timing(index: number, fps: Rate) {
  return { start: index / fps, duration: 1 / fps };
}
