import { exportVersion, type ExportKind } from '../project/export-version';
import type { Project } from '../project/project';

export interface ExportDownload {
  readonly kind: ExportKind;
  readonly version: string;
  readonly url: string;
  readonly name: string;
}
export interface ExportState {
  readonly job?: {
    readonly kind: ExportKind;
    readonly percent?: number;
    readonly cancelling?: boolean;
  };
  readonly download?: ExportDownload;
  readonly failure?: { readonly kind: ExportKind; readonly message: string };
  readonly cancelled?: boolean;
}

function filename(title: string) {
  return (
    title
      .replace(/[<>:"/\\|?*]+/gu, '-')
      .replace(/^\.+|\.+$/gu, '')
      .trim() || 'movie'
  );
}

export class ExportFlow {
  private current: ExportState = {};
  private controller?: AbortController;

  constructor(private notify: (state: ExportState) => void) {}

  private publish(state: ExportState) {
    this.current = state;
    this.notify(state);
  }

  async start(kind: ExportKind, snapshot: Project, images: readonly Blob[]) {
    if (this.controller || !images.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    const { download } = this.current;
    const version = exportVersion(snapshot, kind);
    this.controller = controller;
    this.publish({ download, job: { kind } });

    try {
      let blob: Blob;
      if (kind === 'video') {
        const { encodeMovie } = await import('../media/encode');
        signal.throwIfAborted();
        blob = await encodeMovie(
          snapshot,
          images,
          (done) => {
            const percent = Math.min(99, Math.round((100 * done) / images.length));
            if (!signal.aborted && this.current.job?.percent !== percent) {
              this.publish({ download, job: { kind, percent } });
            }
          },
          signal,
        );
      } else {
        const { pack } = await import('../storage/project-file');
        signal.throwIfAborted();
        blob = pack(snapshot, images);
      }
      signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      if (download) URL.revokeObjectURL(download.url);
      this.publish({
        download: {
          url,
          kind,
          version,
          name: filename(snapshot.title) + (kind === 'video' ? '.mp4' : '.stopmotion'),
        },
      });
    } catch (error) {
      if (this.controller !== controller) return;
      if (signal.aborted) this.publish({ download, cancelled: true });
      else
        this.publish({
          download,
          failure: {
            kind,
            message:
              kind === 'video'
                ? 'Couldn’t make a video in this browser. Save a project file and try exporting it on desktop.'
                : error instanceof Error
                  ? error.message
                  : 'Could not save the project file.',
          },
        });
    } finally {
      if (this.controller === controller) this.controller = undefined;
    }
  }

  cancel() {
    if (!this.controller || !this.current.job || this.current.job.cancelling) return;
    this.publish({ ...this.current, job: { ...this.current.job, cancelling: true } });
    this.controller.abort();
  }

  dispose() {
    this.controller?.abort();
    this.controller = undefined;
    if (this.current.download) URL.revokeObjectURL(this.current.download.url);
    this.current = {};
  }
}
