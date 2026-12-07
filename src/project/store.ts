import type { Project, Settings } from './project';

export interface RestorePoint {
  id: string;
  position: number;
}
export type Edit =
  | { kind: 'capture'; id: string }
  | { kind: 'remove'; id: string }
  | { kind: 'restore'; frame: RestorePoint }
  | { kind: 'settings'; settings: Settings };

export function applyEdit(project: Project, edit: Edit, updated: number): Project {
  const order = [...project.order];
  switch (edit.kind) {
    case 'capture':
      if (!order.includes(edit.id)) order.push(edit.id);
      break;
    case 'remove': {
      const index = order.indexOf(edit.id);
      if (index !== -1) order.splice(index, 1);
      break;
    }
    case 'restore':
      if (!order.includes(edit.frame.id)) order.splice(edit.frame.position, 0, edit.frame.id);
      break;
    case 'settings':
      return { ...project, ...edit.settings, updated };
  }
  return { ...project, order, updated };
}

export class ProjectStore {
  #listeners = new Set<(project: Project) => void>();
  constructor(private current: Project) {}
  get snapshot(): Project {
    return this.current;
  }
  subscribe(listener: (project: Project) => void) {
    this.#listeners.add(listener);
    listener(this.current);
    return () => {
      this.#listeners.delete(listener);
    };
  }
  // The editor proposes an edit, then publishes only after storage succeeds.
  propose(edit: Edit, now: number) {
    return applyEdit(this.current, edit, now);
  }
  commit(project: Project) {
    this.current = project;
    for (const listener of this.#listeners) listener(project);
  }
}
