import { LitElement, html, nothing } from 'lit';
import { frameAt, rates, shapes, type Project, type Rate } from '../project/project';
import { ProjectStore, type Edit, type RestorePoint } from '../project/store';
import { requestCamera, stopCamera, cameraMessage } from '../media/camera';
import { capture } from '../media/images';
import type { Frame, MovieDatabase } from '../storage/database';
import { icon } from '../ui/icons';
import { exportVersion, type ExportKind } from '../project/export-version';
import { ExportFlow, type ExportState } from './export-flow';
import { exportLabel, exportMenu, exportStatusIcon } from './export-menu';
import './filmstrip';
import '../ui/appearance';

export interface EditorSession {
  project: Project;
  frames: readonly Frame[];
  live: boolean;
  db: MovieDatabase;
}
interface FrameView extends Frame {
  url: string;
  thumbnail: string;
}
type Camera = 'off' | 'starting' | 'live';
type Panel = 'ghost' | 'export' | 'settings' | '';
function frameView(frame: Frame): FrameView {
  return {
    ...frame,
    url: URL.createObjectURL(frame.image),
    thumbnail: URL.createObjectURL(frame.thumb),
  };
}
function release(frame: FrameView | undefined) {
  if (frame) {
    URL.revokeObjectURL(frame.url);
    URL.revokeObjectURL(frame.thumbnail);
  }
}

class MotionEditor extends LitElement {
  static properties = {
    session: { attribute: false },
    project: { state: true },
    selected: { state: true },
    camera: { state: true },
    panel: { state: true },
    busy: { state: true },
    playing: { state: true },
    error: { state: true },
    status: { state: true },
    exportState: { state: true },
    exportFormats: { state: true },
    undo: { state: true },
  };
  declare session: EditorSession;
  declare private project: Project;
  declare private selected: string | undefined;
  declare private camera: Camera;
  declare private panel: Panel;
  declare private busy: boolean;
  declare private playing: boolean;
  declare private error: string;
  declare private status: string;
  declare private exportState: ExportState;
  declare private exportFormats: boolean;
  declare private undo: (RestorePoint & { frame: FrameView }) | undefined;
  private exportFlow = new ExportFlow((state) => {
    this.exportState = state;
  });
  private frames = new Map<string, FrameView>();
  private stream?: MediaStream;
  private cameraTicket = 0;
  private clock = 0;
  private persisted = false;
  private store?: ProjectStore;
  private unsubscribe?: () => void;

  constructor() {
    super();
    this.camera = 'off';
    this.panel = '';
    this.exportState = {};
    this.exportFormats = false;
    this.busy = false;
    this.playing = false;
    this.error = '';
    this.status = '';
  }
  protected createRenderRoot() {
    return this;
  }
  protected willUpdate() {
    if (this.store || !this.session) return;
    this.frames = new Map(this.session.frames.map((frame) => [frame.id, frameView(frame)]));
    this.store = new ProjectStore(this.session.project);
    this.persisted = !this.session.live;
    this.unsubscribe = this.store.subscribe((project) => {
      this.project = project;
    });
    this.selected = this.session.project.order.at(-1);
  }
  protected firstUpdated() {
    this.querySelector('h1')?.focus();
    if (this.session.live) void this.beginCamera();
  }
  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointerdown', this.onPointerDown);
    document.addEventListener('visibilitychange', this.onVisibility);
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onPointerDown);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.endCamera();
    this.stopPlayback();
    this.unsubscribe?.();
    for (const frame of this.frames.values()) release(frame);
    release(this.undo?.frame);
    this.exportFlow.dispose();
  }
  private onPointerDown = (event: PointerEvent) => {
    if (
      this.panel === 'export' &&
      event.target instanceof Node &&
      !this.querySelector('.export-control')?.contains(event.target)
    ) {
      this.panel = '';
    }
  };
  private onVisibility = () => {
    if (document.hidden) {
      this.endCamera();
      this.stopPlayback();
    }
  };
  private onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && this.panel) {
      this.closePanel();
      return;
    }
    const target = event.target;
    if (
      event.code !== 'Space' ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      this.camera !== 'live' ||
      this.panel ||
      this.busy ||
      this.playing ||
      (target instanceof HTMLElement &&
        target.closest('input,select,textarea,button,a,[contenteditable]') &&
        target !== this.querySelector('.shutter'))
    )
      return;
    event.preventDefault();
    void this.takeFrame();
  };
  private async beginCamera() {
    if (this.camera !== 'off' || this.busy) return;
    this.stopPlayback();
    this.error = '';
    this.status = '';
    this.camera = 'starting';
    const ticket = ++this.cameraTicket;
    try {
      const stream = await requestCamera();
      if (!this.isConnected || ticket !== this.cameraTicket) {
        stopCamera(stream);
        return;
      }
      this.stream = stream;
      const video = this.querySelector('video');
      if (!video) throw new Error('Camera view is unavailable.');
      video.srcObject = stream;
      await video.play();
      if (!this.isConnected || ticket !== this.cameraTicket) return;
      for (const track of stream.getVideoTracks())
        track.addEventListener(
          'ended',
          () => {
            if (ticket === this.cameraTicket) this.endCamera();
          },
          { once: true },
        );
      this.selected = this.project.order.at(-1);
      this.camera = 'live';
    } catch (error) {
      if (ticket !== this.cameraTicket || !this.isConnected) return;
      this.endCamera();
      this.error = cameraMessage(error);
    }
  }
  private endCamera() {
    this.cameraTicket++;
    stopCamera(this.stream);
    this.stream = undefined;
    const video = this.querySelector('video');
    if (video) video.srcObject = null;
    this.camera = 'off';
  }
  private async commit(edit: Edit, frame?: FrameView) {
    if (!this.store) return;
    const next = this.store.propose(edit, Date.now());
    const last = next.order.at(-1);
    const thumb =
      last === frame?.id ? frame?.thumb : last ? this.frames.get(last)?.thumb : undefined;
    if (this.persisted || next.order.length) {
      await this.session.db.save(
        next,
        thumb,
        frame ? [frame] : [],
        edit.kind === 'remove' ? edit.id : undefined,
      );
      this.persisted = true;
    }
    if (frame) this.frames.set(frame.id, frame);
    this.store.commit(next);
  }
  private async saveWork(work: () => Promise<void>, success = 'Saved on this device') {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.status = 'Saving…';
    try {
      await work();
      this.status = success;
    } catch {
      this.error =
        'Could not save the change. Your previously saved frames are safe. Try freeing some storage.';
      this.status = '';
    } finally {
      this.busy = false;
    }
  }
  private async takeFrame() {
    const video = this.querySelector('video');
    if (this.camera !== 'live' || this.busy || !video?.videoWidth) return;
    await this.saveWork(async () => {
      const id = crypto.randomUUID();
      const frame = frameView({ id, ...(await capture(video, this.project.shape)) });
      try {
        await this.commit({ kind: 'capture', id }, frame);
      } catch (error) {
        release(frame);
        throw error;
      }
      this.selected = id;
    });
  }
  private selectFrame(event: CustomEvent<string>) {
    if (this.busy || this.playing) return;
    this.endCamera();
    this.selected = event.detail;
  }
  private async deleteFrame() {
    if (!this.selected || this.playing) return;
    const id = this.selected;
    const frame = this.frames.get(id);
    if (!frame) return;
    const position = this.project.order.indexOf(id);
    if (position < 0) return;
    await this.saveWork(async () => {
      await this.commit({ kind: 'remove', id });
      this.frames.delete(id);
      release(this.undo?.frame);
      this.undo = { id, position, frame };
      this.selected = this.project.order[Math.min(position, this.project.order.length - 1)];
    }, 'Frame deleted');
  }
  private async undoDelete() {
    const undo = this.undo;
    if (!undo) return;
    await this.saveWork(async () => {
      await this.commit({ kind: 'restore', frame: undo }, undo.frame);
      this.selected = undo.id;
      this.undo = undefined;
    }, 'Frame restored');
  }
  private stopPlayback() {
    cancelAnimationFrame(this.clock);
    this.playing = false;
    const image = this.querySelector<HTMLImageElement>('.playback');
    image?.removeAttribute('src');
  }
  private async play() {
    if (this.playing) {
      this.stopPlayback();
      return;
    }
    if (!this.project.order.length || this.busy) return;
    this.endCamera();
    this.panel = '';
    const { order, fps } = this.project;
    this.playing = true;
    await this.updateComplete;
    const preview = this.querySelector<HTMLImageElement>('.playback');
    if (!preview || !this.isConnected || !this.playing) return;
    let start: number | undefined,
      last = -1;
    const tick = (time: number) => {
      start ??= time;
      if (time - start >= (order.length * 1000) / fps) {
        this.stopPlayback();
        return;
      }
      const index = frameAt(time - start, fps, order.length);
      if (index !== last) {
        const frame = this.frames.get(order[index]);
        if (frame) preview.src = frame.url;
        last = index;
      }
      this.clock = requestAnimationFrame(tick);
    };
    this.clock = requestAnimationFrame(tick);
  }
  private togglePanel(panel: Panel) {
    if (panel === 'export') this.exportFormats = false;
    this.panel = this.panel === panel ? '' : panel;
  }
  private closePanel() {
    const previous = this.panel;
    this.panel = '';
    this.querySelector<HTMLElement>('[data-panel="' + previous + '"]')?.focus();
  }
  private async saveSettings(event: SubmitEvent) {
    event.preventDefault();
    const form = new FormData(event.currentTarget as HTMLFormElement);
    const name = form.get('title');
    const title = (typeof name === 'string' && name.trim()) || 'Untitled Movie';
    const fps = Number(form.get('fps')) as Rate;
    if (!rates.includes(fps)) return;
    this.closePanel();
    await this.saveWork(() => this.commit({ kind: 'settings', settings: { title, fps } }));
  }
  private async changeGhost(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const settings =
      input.type === 'checkbox' ? { ghost: input.checked } : { opacity: input.valueAsNumber / 100 };
    await this.saveWork(() => this.commit({ kind: 'settings', settings }));
  }
  private async focusExportHeading() {
    await this.updateComplete;
    if (this.panel === 'export') this.querySelector<HTMLElement>('#export-heading')?.focus();
  }

  private startExport(kind: ExportKind) {
    if (!this.project.order.length || this.exportState.job) return;
    const snapshot = this.project;
    const frames = snapshot.order.flatMap((id) => {
      const frame = this.frames.get(id);
      return frame ? [frame.image] : [];
    });
    if (frames.length !== snapshot.order.length) return;
    this.exportFormats = false;
    void this.exportFlow.start(kind, snapshot, frames);
    void this.focusExportHeading();
  }

  private renderPanel() {
    if (!this.panel) return nothing;
    if (this.panel === 'ghost')
      return html`<section
        class="options ghost-options"
        id="ghost-options"
        aria-label="Ghost options"
      >
        <label
          ><input
            type="checkbox"
            .checked=${this.project.ghost}
            ?disabled=${this.busy}
            @change=${(event: Event) => this.changeGhost(event)}
          />
          Show previous frame</label
        >
        <label
          >Opacity <span>${Math.round(this.project.opacity * 100)}%</span>
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            .value=${String(Math.round(this.project.opacity * 100))}
            ?disabled=${this.busy || !this.project.ghost}
            @change=${(event: Event) => this.changeGhost(event)}
        /></label>
        <button @click=${() => this.closePanel()}>Done</button>
      </section>`;
    if (this.panel === 'settings')
      return html`<section
        class="options header-options"
        id="settings-options"
        aria-label="Project settings"
      >
        <form @submit=${(event: SubmitEvent) => this.saveSettings(event)}>
          <h2>Project settings</h2>
          <label
            >Movie name <input name="title" maxlength="80" .value=${this.project.title}
          /></label>
          <label
            >Frames per second
            <select name="fps" .value=${String(this.project.fps)}>
              ${rates.map((rate) => html`<option value=${rate} ?selected=${rate === this.project.fps}>${rate} fps</option>`)}
            </select>
          </label>
          <button class="primary" type="submit" ?disabled=${this.busy}>Save settings</button>
          <button type="button" @click=${() => this.closePanel()}>Cancel</button>
        </form>
        <motion-appearance class="editor-appearance"></motion-appearance>
      </section>`;
    return nothing;
  }
  render() {
    const project = this.project;
    if (!project) return nothing;
    const live = this.camera === 'live',
      ready = this.camera !== 'starting';
    const exported = this.exportState.download;
    const previousExport = !!exported && exportVersion(project, exported.kind) !== exported.version;
    const hasExport = !!(
      exported ||
      this.exportState.job ||
      this.exportState.failure ||
      this.exportState.cancelled
    );
    const last = project.order.at(-1);
    const ghost = last && this.frames.get(last);
    const still = this.selected && this.frames.get(this.selected);
    const strip = project.order.flatMap((id) => {
      const frame = this.frames.get(id);
      return frame ? [{ id, url: frame.thumbnail }] : [];
    });
    return html` <header class="topbar editor-top">
        <button
          class="back"
          ?disabled=${this.busy}
          @click=${() => this.dispatchEvent(new CustomEvent('movies-back', { bubbles: true, composed: true }))}
        >
          ${icon('back')} My Movies
        </button>
        <div class="top-actions">
          <div class="export-control">
            <button
              data-panel="export"
              aria-expanded=${this.panel === 'export'}
              aria-controls=${this.panel === 'export' ? 'export-options' : nothing}
              ?disabled=${!last && !hasExport}
              @click=${() => this.togglePanel('export')}
            >
              ${exportStatusIcon(this.exportState, previousExport)}
              ${hasExport ? 'Exports' : 'Export'}
            </button>
            <span class="visually-hidden" role="status"
              >${exportLabel(this.exportState, previousExport)}</span
            >
            ${
              this.panel === 'export'
                ? exportMenu({
                    state: this.exportState,
                    previous: previousExport,
                    formats: this.exportFormats,
                    hasFrames: !!last,
                    start: (kind) => this.startExport(kind),
                    showFormats: (show) => {
                      this.exportFormats = show;
                      void this.focusExportHeading();
                    },
                    cancel: () => {
                      this.exportFlow.cancel();
                      void this.focusExportHeading();
                    },
                  })
                : nothing
            }
          </div>
          <button
            data-panel="settings"
            class="gear"
            aria-label="Project settings"
            aria-expanded=${this.panel === 'settings'}
            aria-controls="settings-options"
            ?disabled=${this.busy}
            @click=${() => this.togglePanel('settings')}
          >
            ${icon('gear')}
          </button>
        </div>
      </header>
      <main class="editor">
        <h1 tabindex="-1">${project.title}</h1>
        ${this.panel === 'settings' ? this.renderPanel() : nothing}
        ${this.error ? html`<p class="notice error" role="alert">${this.error}</p>` : nothing}
        <div
          class="stage"
          style=${'--ratio:' + shapes[project.shape].width / shapes[project.shape].height}
          aria-label="Movie preview"
        >
          <video muted playsinline ?hidden=${!live} aria-label="Live camera"></video>
          ${live && project.ghost && ghost ? html`<img class="ghost" src=${ghost.url} style=${'opacity:' + project.opacity} alt="" />` : nothing}
          ${live ? html`<span class="live">● LIVE</span>` : nothing}
          ${!live && !this.playing && still ? html`<img src=${still.url} alt="Selected frame" />` : nothing}
          ${!live && !this.playing && !still ? html`<span class="stage-note">${ready ? 'Camera off' : 'Starting camera…'}</span>` : nothing}
          <img class="playback" alt="Movie playback" ?hidden=${!this.playing} />
        </div>
        <div class="editor-actions">
          ${
            live
              ? html`<button
                  class="capture shutter"
                  aria-keyshortcuts="Space"
                  ?disabled=${this.busy}
                  @click=${() => this.takeFrame()}
                >
                  ${icon('camera')} Capture
                </button>`
              : html`<button
                  class="capture"
                  ?disabled=${!ready || this.busy || this.playing}
                  @click=${() => this.beginCamera()}
                >
                  ${icon('camera')} ${last ? 'Resume Camera' : 'Start Camera'}
                </button>`
          }
          <button ?disabled=${!last || this.busy} @click=${() => this.play()}>
            ${this.playing ? html`Stop` : html`${icon('play')} Play`}
          </button>
          <button
            data-panel="ghost"
            aria-expanded=${this.panel === 'ghost'}
            aria-controls="ghost-options"
            ?disabled=${this.playing || this.busy}
            @click=${() => this.togglePanel('ghost')}
          >
            Ghost <span aria-hidden="true">⌄</span>
          </button>
          ${live ? html`<small class="shortcut"><kbd>Space</kbd> to capture</small>` : nothing}
        </div>
        ${this.panel === 'ghost' ? this.renderPanel() : nothing}
        <motion-filmstrip
          .frames=${strip}
          .selected=${this.selected}
          .disabled=${this.busy || this.playing}
          @frame-select=${(event: CustomEvent<string>) => this.selectFrame(event)}
        ></motion-filmstrip>
        <div class="edit-footer">
          <button
            class="quiet"
            ?disabled=${!this.selected || this.busy || this.playing}
            @click=${() => this.deleteFrame()}
          >
            Delete Frame
          </button>
          ${this.undo ? html`<button class="quiet" ?disabled=${this.busy || this.playing} @click=${() => this.undoDelete()}>Undo</button>` : nothing}
          <span class="save-status" role="status"
            >${this.status || (this.persisted ? 'Saved on this device' : '')}</span
          >
        </div>
      </main>`;
  }
}
customElements.define('motion-editor', MotionEditor);
