import type { Project } from '../project/project';

export interface Frame {
  readonly id: string;
  readonly image: Blob;
  readonly thumb: Blob;
}
interface StoredFrame extends Frame {
  projectId: string;
}
export interface ShelfEntry {
  project: Project;
  thumb?: Blob;
}

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('Storage request failed'));
  });
}

function committed(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Changes were not saved'));
  });
}

export async function openDatabase() {
  const r = indexedDB.open('stop-motion', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('movies', { keyPath: 'project.id' });
    const frames = r.result.createObjectStore('frames', { keyPath: ['projectId', 'id'] });
    frames.createIndex('project', 'projectId');
  };
  const db = await request(r);
  db.onversionchange = () => db.close();
  return new MovieDatabase(db);
}

export class MovieDatabase {
  constructor(private db: IDBDatabase) {}

  async list() {
    const rows = await request(
      this.db.transaction('movies').objectStore('movies').getAll() as IDBRequest<ShelfEntry[]>,
    );
    return rows.sort((a, b) => b.project.updated - a.project.updated);
  }

  async open(project: Project): Promise<Frame[]> {
    const table = this.db.transaction('frames').objectStore('frames');
    return Promise.all(
      project.order.map(async (id) => {
        const f = await request(table.get([project.id, id]) as IDBRequest<StoredFrame | undefined>);
        if (!f) throw new Error('A saved frame could not be opened.');
        return f;
      }),
    );
  }

  async save(project: Project, thumb?: Blob, put: readonly Frame[] = [], remove?: string) {
    const tx = this.db.transaction(['movies', 'frames'], 'readwrite');
    const done = committed(tx);
    const frames = tx.objectStore('frames');
    try {
      for (const frame of put)
        frames.put({ ...frame, projectId: project.id } satisfies StoredFrame);
      if (remove) frames.delete([project.id, remove]);
      tx.objectStore('movies').put({ project, thumb } satisfies ShelfEntry);
    } catch (error) {
      tx.abort();
      await done.catch(() => undefined);
      throw error;
    }
    await done;
  }
}
