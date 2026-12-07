import { LitElement, html } from 'lit';
import { newProject, type Shape, type Project } from './project/project';
import { openDatabase, type Frame } from './storage/database';
import { setup, shelf, type ShelfCard } from './library/shelf';
import { icon } from './ui/icons';
import type { EditorSession } from './editor/editor';
import './style.css';
import './ui/appearance';

class MotionApp extends LitElement {
  static properties = {
    view: { state: true },
    cards: { state: true },
    shape: { state: true },
    session: { state: true },
    busy: { state: true },
    status: { state: true },
    error: { state: true },
  };
  declare private view: 'shelf' | 'setup' | 'editor';
  declare private cards: ShelfCard[];
  declare private shape: Shape;
  declare private session: EditorSession | undefined;
  declare private busy: boolean;
  declare private status: string;
  declare private error: string;
  private database = openDatabase();
  protected createRenderRoot() {
    return this;
  }
  constructor() {
    super();
    this.view = 'shelf';
    this.cards = [];
    this.shape = 'landscape';
    this.busy = true;
    this.status = '';
    this.error = '';
    void this.loadShelf();
  }
  private async loadShelf() {
    this.busy = true;
    try {
      const records = await (await this.database).list();
      for (const card of this.cards) if (card.url) URL.revokeObjectURL(card.url);
      this.cards = records.map((card) => ({
        ...card,
        url: card.thumb ? URL.createObjectURL(card.thumb) : undefined,
      }));
      this.error = '';
    } catch {
      this.error =
        'Movies could not be loaded. Check whether this browser allows local storage, then reload.';
    } finally {
      this.busy = false;
    }
  }
  private async focusTitle() {
    await this.updateComplete;
    this.querySelector<HTMLElement>('h1')?.focus();
  }
  private async home() {
    this.view = 'shelf';
    this.session = undefined;
    this.error = '';
    await this.loadShelf();
    await this.focusTitle();
  }
  private async open(project: Project, live: boolean, frames?: Frame[]) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    try {
      const db = await this.database;
      const [allFrames] = await Promise.all([
        frames ?? db.open(project),
        import('./editor/editor'),
      ]);
      this.session = { project, frames: allFrames, live, db };
      this.view = 'editor';
    } catch {
      this.error = 'Could not open this movie. Try again.';
    } finally {
      this.busy = false;
    }
  }
  private async importFile(file: File) {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.status = 'Opening project file…';
    try {
      const [{ unpack }, { preview }, db] = await Promise.all([
        import('./storage/project-file'),
        import('./media/images'),
        this.database,
      ]);
      const { project, frames } = await unpack(
        file,
        crypto.randomUUID(),
        () => crypto.randomUUID(),
        Date.now(),
      );
      const ready: Frame[] = [];
      for (const frame of frames)
        ready.push({ ...frame, thumb: await preview(frame.image, project.shape) });
      await db.save(project, ready.at(-1)?.thumb, ready);
      this.busy = false;
      await this.open(project, false, ready);
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Could not open this project file.';
    } finally {
      this.busy = false;
      this.status = '';
    }
  }
  render() {
    if (this.view === 'editor' && this.session)
      return html`<motion-editor
        .session=${this.session}
        @movies-back=${() => this.home()}
      ></motion-editor>`;
    return html` <header class="topbar">
        ${this.view === 'setup' ? html`<button class="back" @click=${() => this.home()}>${icon('back')} My Movies</button>` : html`<span class="brand">${icon('movie')} WiggleFrame</span>`}
        <details class="appearance-control">
          <summary aria-label="App settings">${icon('gear')}</summary>
          <section class="options appearance-options" aria-label="App settings">
            <motion-appearance></motion-appearance>
          </section>
        </details>
      </header>
      <main>
        ${this.error ? html`<p class="notice error" role="alert">${this.error}</p>` : ''}
        ${this.status ? html`<p class="notice" role="status">${this.status}</p>` : ''}
        ${
          this.view === 'shelf'
            ? shelf(
                this.cards,
                () => {
                  this.shape = 'landscape';
                  this.view = 'setup';
                  void this.focusTitle();
                },
                (card) => this.open(card.project, false),
                (file) => this.importFile(file),
                this.busy,
              )
            : setup(
                this.shape,
                (shape) => {
                  this.shape = shape;
                },
                () => this.open(newProject(crypto.randomUUID(), this.shape, Date.now()), true, []),
              )
        }
      </main>`;
  }
}
customElements.define('motion-app', MotionApp);
